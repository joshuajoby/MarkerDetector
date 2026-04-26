/**
 * useMarkerDetection.ts
 * Custom hook that manages captured marker images.
 *
 * - Holds up to MAX_CAPTURES (20) base64-encoded 300x300 images
 * - Deduplicates via a simple pixel-hash comparison
 * - Triggers haptic feedback on each successful capture
 * - Exposes `isDone` flag when all captures are collected
 */

import { useState, useCallback, useRef } from 'react';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import { grayToRGBA } from './detection/imageUtils';

export const MAX_CAPTURES = 20;

export interface CapturedMarker {
  id: string;
  uri: string; // data:image/png;base64,...  OR raw base64 for Image src
  capturedAt: number;
}

/** Simple hash of the first 256 bytes of a grayscale buffer */
function quickHash(gray: Uint8Array): number {
  let h = 0x811c9dc5;
  const len = Math.min(256, gray.length);
  for (let i = 0; i < len; i++) {
    h ^= gray[i];
    h = (h * 0x01000193) >>> 0;
  }
  return h;
}

/** Convert grayscale Uint8Array (300x300) → PNG base64 string using raw pixel data URI */
function grayToPngDataUri(gray: Uint8Array, size: number): string {
  // Build a BMP-like raw data URI using a minimal PNG
  // We'll encode as a simple 1-channel image via a canvas-free approach:
  // Use raw RGBA ImageData in a minimal way → encode as base64 PNG header trick.
  // For React Native Image, we use 'data:image/png;base64,...'
  // Since we can't use canvas in RN, we write a minimal PNG manually.
  return buildPngBase64(gray, size);
}

/**
 * Builds a minimal grayscale PNG in base64.
 * PNG spec: signature + IHDR + IDAT (deflate raw) + IEND
 */
function buildPngBase64(gray: Uint8Array, size: number): string {
  const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];

  function u32(n: number): number[] {
    return [(n >> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
  }

  function crc32(data: number[]): number[] {
    const table = makeCrcTable();
    let c = 0xffffffff;
    for (const b of data) c = (table[(c ^ b) & 0xff] ^ (c >>> 8)) >>> 0;
    c = (c ^ 0xffffffff) >>> 0;
    return u32(c);
  }

  function makeCrcTable(): number[] {
    const t: number[] = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  }

  function chunk(type: string, data: number[]): number[] {
    const typeBytes = type.split('').map(c => c.charCodeAt(0));
    const lenBytes = u32(data.length);
    const crcBytes = crc32([...typeBytes, ...data]);
    return [...lenBytes, ...typeBytes, ...data, ...crcBytes];
  }

  // IHDR: width, height, bitDepth=8, colorType=0 (grayscale), compression=0, filter=0, interlace=0
  const ihdr = chunk('IHDR', [...u32(size), ...u32(size), 8, 0, 0, 0, 0]);

  // Raw scanlines with filter byte 0 prepended
  const scanlines: number[] = [];
  for (let y = 0; y < size; y++) {
    scanlines.push(0); // filter type None
    for (let x = 0; x < size; x++) {
      scanlines.push(gray[y * size + x]);
    }
  }

  // Zlib / deflate (uncompressed store)
  function zlibStore(data: number[]): number[] {
    const result: number[] = [0x78, 0x01]; // zlib header (deflate, no compression)
    let pos = 0;
    while (pos < data.length) {
      const blockLen = Math.min(0xffff, data.length - pos);
      const isLast = pos + blockLen >= data.length ? 1 : 0;
      result.push(isLast);
      result.push(blockLen & 0xff);
      result.push((blockLen >> 8) & 0xff);
      result.push(~blockLen & 0xff);
      result.push((~blockLen >> 8) & 0xff);
      for (let i = 0; i < blockLen; i++) result.push(data[pos + i]);
      pos += blockLen;
    }
    // Adler32 checksum
    let s1 = 1, s2 = 0;
    for (const b of data) { s1 = (s1 + b) % 65521; s2 = (s2 + s1) % 65521; }
    result.push(...u32((s2 << 16) | s1));
    return result;
  }

  const idat = chunk('IDAT', zlibStore(scanlines));
  const iend = chunk('IEND', []);

  const bytes = [...PNG_SIG, ...ihdr, ...idat, ...iend];
  const binary = String.fromCharCode(...bytes);
  const b64 = btoa(binary);
  return `data:image/png;base64,${b64}`;
}

export function useMarkerDetection() {
  const [captures, setCaptures] = useState<CapturedMarker[]>([]);
  const [isDone, setIsDone] = useState(false);
  const lastHashes = useRef<Set<number>>(new Set());
  const captureCount = useRef(0);

  const addCapture = useCallback((croppedGray: Uint8Array) => {
    if (captureCount.current >= MAX_CAPTURES) return;

    const hash = quickHash(croppedGray);
    // Deduplication: skip if very similar to a recent capture
    if (lastHashes.current.has(hash)) return;
    lastHashes.current.add(hash);
    // Keep only last 10 hashes to allow re-scanning after movement
    if (lastHashes.current.size > 10) {
      const first = lastHashes.current.values().next().value;
      if (first !== undefined) lastHashes.current.delete(first);
    }

    const uri = grayToPngDataUri(croppedGray, 300);

    const newCapture: CapturedMarker = {
      id: `${Date.now()}-${captureCount.current}`,
      uri,
      capturedAt: Date.now(),
    };

    captureCount.current += 1;

    ReactNativeHapticFeedback.trigger('impactLight', {
      enableVibrateFallback: true,
      ignoreAndroidSystemSettings: false,
    });

    setCaptures(prev => {
      const next = [...prev, newCapture];
      if (next.length >= MAX_CAPTURES) setIsDone(true);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    setCaptures([]);
    setIsDone(false);
    captureCount.current = 0;
    lastHashes.current.clear();
  }, []);

  return { captures, isDone, addCapture, reset, count: captures.length };
}
