/**
 * imageUtils.ts
 * Pure-JS image processing utilities for marker detection.
 * Operates on Uint8Array pixel buffers (RGBA, row-major).
 */

export interface ImageBuffer {
  data: Uint8Array;
  width: number;
  height: number;
}

/** Convert RGBA buffer to grayscale (returns single-channel Uint8Array) */
export function toGrayscale(buf: ImageBuffer): Uint8Array {
  'worklet';
  const gray = new Uint8Array(buf.width * buf.height);
  for (let i = 0; i < gray.length; i++) {
    const r = buf.data[i * 4];
    const g = buf.data[i * 4 + 1];
    const b = buf.data[i * 4 + 2];
    // BT.601 luma
    gray[i] = (r * 77 + g * 150 + b * 29) >> 8;
  }
  return gray;
}

/** Otsu threshold: returns optimal global threshold value */
export function otsuThreshold(gray: Uint8Array): number {
  'worklet';
  const hist = new Array(256).fill(0);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, max = 0, thresh = 0;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > max) { max = between; thresh = t; }
  }
  return thresh;
}

/** Apply threshold: pixels <= thresh → 0 (black), > thresh → 255 (white) */
export function applyThreshold(gray: Uint8Array, thresh: number): Uint8Array {
  'worklet';
  const bin = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) bin[i] = gray[i] <= thresh ? 0 : 255;
  return bin;
}

/** Sample pixel from grayscale at (x,y), clamped to bounds */
export function sampleGray(gray: Uint8Array, w: number, h: number, x: number, y: number): number {
  'worklet';
  const cx = Math.max(0, Math.min(w - 1, Math.round(x)));
  const cy = Math.max(0, Math.min(h - 1, Math.round(y)));
  return gray[cy * w + cx];
}

/** Bilinear interpolation from grayscale buffer */
export function bilinearSample(gray: Uint8Array, w: number, h: number, x: number, y: number): number {
  'worklet';
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, w - 1), y1 = Math.min(y0 + 1, h - 1);
  const fx = x - x0, fy = y - y0;
  const p00 = gray[y0 * w + Math.min(x0, w - 1)];
  const p10 = gray[y0 * w + x1];
  const p01 = gray[y1 * w + Math.min(x0, w - 1)];
  const p11 = gray[y1 * w + x1];
  return p00 * (1 - fx) * (1 - fy) + p10 * fx * (1 - fy) + p01 * (1 - fx) * fy + p11 * fx * fy;
}

/** Downscale a grayscale image by integer factor using area averaging */
export function downscale(gray: Uint8Array, w: number, h: number, factor: number): { data: Uint8Array; w: number; h: number } {
  'worklet';
  const nw = Math.floor(w / factor);
  const nh = Math.floor(h / factor);
  const out = new Uint8Array(nw * nh);
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      let sum = 0;
      for (let dy = 0; dy < factor; dy++) {
        for (let dx = 0; dx < factor; dx++) {
          sum += gray[(y * factor + dy) * w + (x * factor + dx)];
        }
      }
      out[y * nw + x] = sum / (factor * factor);
    }
  }
  return { data: out, w: nw, h: nh };
}

/** Rotate a square grayscale image 90° clockwise */
export function rotate90CW(gray: Uint8Array, size: number): Uint8Array {
  'worklet';
  const out = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      out[x * size + (size - 1 - y)] = gray[y * size + x];
    }
  }
  return out;
}

/** Rotate a square grayscale image N * 90° clockwise */
export function rotateN90CW(gray: Uint8Array, size: number, n: number): Uint8Array {
  'worklet';
  let result = gray;
  for (let i = 0; i < (n % 4); i++) result = rotate90CW(result, size);
  return result;
}

/** Convert grayscale buffer to RGBA Uint8Array (for display) */
export function grayToRGBA(gray: Uint8Array): Uint8Array {
  'worklet';
  const rgba = new Uint8Array(gray.length * 4);
  for (let i = 0; i < gray.length; i++) {
    rgba[i * 4] = gray[i];
    rgba[i * 4 + 1] = gray[i];
    rgba[i * 4 + 2] = gray[i];
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}
