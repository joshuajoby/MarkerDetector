/**
 * markerDetector.ts
 * Core marker detection logic for Marker 1:
 *   - 140x140 mm square with thick black border
 *   - Small 20x20 mm solid black square in top-left interior corner
 *
 * Designed to run inside a VisionCamera frame processor worklet.
 * Input: grayscale Uint8Array + dimensions
 * Output: DetectionResult
 */

import { Point2D, perspectiveWarpGray } from './perspectiveTransform';
import {
  toGrayscale,
  otsuThreshold,
  applyThreshold,
  downscale,
  rotateN90CW,
  ImageBuffer,
} from './imageUtils';

export interface DetectionResult {
  found: boolean;
  corners?: [Point2D, Point2D, Point2D, Point2D]; // TL, TR, BR, BL in original coords
  croppedGray?: Uint8Array; // 300x300 oriented marker
  orientation?: 0 | 90 | 180 | 270;
}

// ─── Tunable parameters ───────────────────────────────────────────────────────
const OUT_SIZE = 300;
const DOWNSCALE_FACTOR = 4;
// Border band width as fraction of marker size (Marker 1 has ~15% border)
const BORDER_FRAC = 0.12;
const BORDER_FRAC_MAX = 0.25;
// Corner dot: 20/140 ≈ 14.3% from edge, size ≈ 20/140 ≈ 14.3% of total
const DOT_OFFSET_FRAC = 0.10; // offset of dot center from inner border as fraction
const DOT_SIZE_FRAC = 0.14;   // dot occupies ~14% of interior
const DOT_FILL_THRESH = 0.55; // >55% dark pixels in dot region = detected
const BORDER_FILLED_THRESH = 0.70; // >70% dark pixels in border band
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Find runs of connected dark pixels along each row to detect thick black segments.
 * Returns a list of [x_start, x_end, y] for segments longer than minLen.
 */
function findDarkRuns(
  bin: Uint8Array,
  w: number,
  h: number,
  minLen: number,
): Array<[number, number, number]> {
  'worklet';
  const runs: Array<[number, number, number]> = [];
  for (let y = 0; y < h; y++) {
    let start = -1;
    for (let x = 0; x <= w; x++) {
      const isDark = x < w && bin[y * w + x] === 0;
      if (isDark && start === -1) {
        start = x;
      } else if (!isDark && start !== -1) {
        if (x - start >= minLen) runs.push([start, x - 1, y]);
        start = -1;
      }
    }
  }
  return runs;
}

/**
 * Simple connected component labeling for detecting large dark rectangles.
 * Returns bounding boxes of dark blobs with area > minArea.
 */
function findDarkBlobs(
  bin: Uint8Array,
  w: number,
  h: number,
  minArea: number,
  maxArea: number,
): Array<{ x: number; y: number; w: number; h: number; area: number }> {
  'worklet';
  const label = new Int32Array(bin.length).fill(-1);
  let nextLabel = 0;
  const bboxes: Array<{ minX: number; maxX: number; minY: number; maxY: number; area: number }> = [];

  // Simple 4-connected flood fill
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (bin[idx] !== 0 || label[idx] !== -1) continue;
      // BFS
      const queue: number[] = [idx];
      label[idx] = nextLabel;
      let head = 0;
      let minX = x, maxX = x, minY = y, maxY = y, area = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        area++;
        const cx = cur % w, cy = Math.floor(cur / w);
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        const neighbors = [cur - 1, cur + 1, cur - w, cur + w];
        for (const nb of neighbors) {
          if (nb < 0 || nb >= bin.length) continue;
          const nx = nb % w, ny = Math.floor(nb / w);
          if (Math.abs(nx - cx) + Math.abs(ny - cy) !== 1) continue; // strict 4-conn
          if (bin[nb] === 0 && label[nb] === -1) {
            label[nb] = nextLabel;
            queue.push(nb);
          }
        }
      }
      if (area >= minArea && area <= maxArea) {
        bboxes.push({ minX, maxX, minY, maxY, area });
      }
      nextLabel++;
    }
  }

  return bboxes.map(b => ({
    x: b.minX,
    y: b.minY,
    w: b.maxX - b.minX + 1,
    h: b.maxY - b.minY + 1,
    area: b.area,
  }));
}

/**
 * For a candidate square bounding box in the binary image,
 * check that the OUTER BORDER is filled solid (rejects dashed Marker 2).
 * Samples the border band and requires BORDER_FILLED_THRESH proportion dark.
 */
function validateSolidBorder(
  bin: Uint8Array,
  w: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  'worklet';
  const bandW = Math.max(2, Math.floor(Math.min(bw, bh) * BORDER_FRAC));
  let dark = 0, total = 0;
  // Top band
  for (let y = by; y < by + bandW && y < by + bh; y++) {
    for (let x = bx; x < bx + bw; x++) {
      total++; if (bin[y * w + x] === 0) dark++;
    }
  }
  // Bottom band
  for (let y = by + bh - bandW; y < by + bh; y++) {
    for (let x = bx; x < bx + bw; x++) {
      total++; if (bin[y * w + x] === 0) dark++;
    }
  }
  // Left band
  for (let y = by + bandW; y < by + bh - bandW; y++) {
    for (let x = bx; x < bx + bandW; x++) {
      total++; if (bin[y * w + x] === 0) dark++;
    }
  }
  // Right band
  for (let y = by + bandW; y < by + bh - bandW; y++) {
    for (let x = bx + bw - bandW; x < bx + bw; x++) {
      total++; if (bin[y * w + x] === 0) dark++;
    }
  }
  return total > 0 && dark / total >= BORDER_FILLED_THRESH;
}

/**
 * Check if the interior area is mostly white (>60% empty) — matches the spec.
 */
function validateEmptyInterior(
  bin: Uint8Array,
  w: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  'worklet';
  const bandW = Math.floor(Math.min(bw, bh) * BORDER_FRAC_MAX);
  const ix = bx + bandW, iy = by + bandW;
  const iw = bw - 2 * bandW, ih = bh - 2 * bandW;
  if (iw <= 0 || ih <= 0) return false;
  let white = 0, total = 0;
  for (let y = iy; y < iy + ih; y++) {
    for (let x = ix; x < ix + iw; x++) {
      total++; if (bin[y * w + x] === 255) white++;
    }
  }
  return total > 0 && white / total >= 0.55;
}

/**
 * Given a warped 300×300 grayscale marker, detect which quadrant
 * contains the orientation dot and return rotation needed to
 * place it in top-left (canonical form).
 *
 * Quadrant mapping:
 *   TL(0,0) → 0° (already canonical)
 *   TR(1,0) → 90° CW
 *   BR(1,1) → 180°
 *   BL(0,1) → 270° CW
 */
function detectDotOrientation(gray: Uint8Array, size: number): { rotation: 0 | 90 | 180 | 270; found: boolean } {
  'worklet';
  const borderFrac = 0.18; // skip the thick border
  const dotFrac = DOT_SIZE_FRAC;
  const offFrac = DOT_OFFSET_FRAC;

  const innerStart = Math.floor(size * borderFrac);
  const innerEnd = Math.floor(size * (1 - borderFrac));
  const innerSize = innerEnd - innerStart;

  const dotSize = Math.floor(innerSize * dotFrac);
  const dotOff = Math.floor(innerSize * offFrac);

  // Dot regions (cx, cy = top-left corner of dot in full image coords)
  const regions: Array<{ x: number; y: number; label: 0 | 90 | 180 | 270 }> = [
    { x: innerStart + dotOff, y: innerStart + dotOff, label: 0 },       // TL
    { x: innerEnd - dotOff - dotSize, y: innerStart + dotOff, label: 90 }, // TR
    { x: innerEnd - dotOff - dotSize, y: innerEnd - dotOff - dotSize, label: 180 }, // BR
    { x: innerStart + dotOff, y: innerEnd - dotOff - dotSize, label: 270 }, // BL
  ];

  let bestFill = 0;
  let bestLabel: 0 | 90 | 180 | 270 = 0;

  for (const region of regions) {
    let dark = 0, total = 0;
    for (let dy = 0; dy < dotSize; dy++) {
      for (let dx = 0; dx < dotSize; dx++) {
        const px = region.x + dx, py = region.y + dy;
        if (px < 0 || py < 0 || px >= size || py >= size) continue;
        total++;
        if (gray[py * size + px] < 128) dark++;
      }
    }
    const fill = total > 0 ? dark / total : 0;
    if (fill > bestFill) { bestFill = fill; bestLabel = region.label; }
  }

  // Dot should be clearly dark
  if (bestFill < DOT_FILL_THRESH) return { rotation: 0, found: false };

  // The dot is in quadrant `bestLabel`, meaning we need to rotate so it goes to TL
  // If dot is at TL (0°): no rotation needed
  // If dot is at TR (90°): rotate 270° CW (= 90° CCW) → 3 * 90° CW
  // If dot is at BR (180°): rotate 180°
  // If dot is at BL (270°): rotate 90° CW
  const rotNeeded: Record<0 | 90 | 180 | 270, 0 | 90 | 180 | 270> = {
    0: 0,
    90: 270,
    180: 180,
    270: 90,
  };

  return { rotation: rotNeeded[bestLabel], found: true };
}

// ─── Main detection function ──────────────────────────────────────────────────

export function detectMarker(buf: ImageBuffer): DetectionResult {
  'worklet';
  const t0 = Date.now();

  // 1. Grayscale
  const grayFull = toGrayscale(buf);

  // 2. Downscale 4x for fast processing
  const { data: grayDS, w: dsW, h: dsH } = downscale(grayFull, buf.width, buf.height, DOWNSCALE_FACTOR);

  // 3. Threshold
  const thresh = otsuThreshold(grayDS);
  const bin = applyThreshold(grayDS, thresh);

  // 4. Find dark blobs (candidate border regions)
  const shortSide = Math.min(dsW, dsH);
  const minArea = Math.floor((shortSide * 0.05) ** 2);
  const maxArea = Math.floor((shortSide * 0.95) ** 2);
  const blobs = findDarkBlobs(bin, dsW, dsH, minArea, maxArea);

  for (const blob of blobs) {
    // 5. Square-ness check
    const aspect = blob.w / blob.h;
    if (aspect < 0.75 || aspect > 1.33) continue;

    // Blob should be a border ring, not a solid square
    // Area should be much less than bounding box area (it's a hollow border)
    const bboxArea = blob.w * blob.h;
    const fillRatio = blob.area / bboxArea;
    if (fillRatio > 0.7) continue; // Too solid — not a ring
    if (fillRatio < 0.08) continue; // Too sparse

    // 6. Validate solid border (reject Marker 2 dashed border)
    if (!validateSolidBorder(bin, dsW, blob.x, blob.y, blob.w, blob.h)) continue;

    // 7. Validate empty interior
    if (!validateEmptyInterior(bin, dsW, blob.x, blob.y, blob.w, blob.h)) continue;

    // 8. Scale corners back to full resolution
    const scale = DOWNSCALE_FACTOR;
    const fx = blob.x * scale, fy = blob.y * scale;
    const fw = blob.w * scale, fh = blob.h * scale;

    const corners: [Point2D, Point2D, Point2D, Point2D] = [
      { x: fx, y: fy },
      { x: fx + fw, y: fy },
      { x: fx + fw, y: fy + fh },
      { x: fx, y: fy + fh },
    ];

    // 9. Perspective warp to 300×300
    const warped = perspectiveWarpGray(grayFull, buf.width, buf.height, corners, OUT_SIZE);

    // 10. Detect orientation from corner dot
    const { rotation, found } = detectDotOrientation(warped, OUT_SIZE);
    if (!found) continue;

    // 11. Apply rotation correction
    const rotN = Math.floor(rotation / 90);
    const oriented = rotN > 0 ? rotateN90CW(warped, OUT_SIZE, rotN) : warped;

    return {
      found: true,
      corners,
      croppedGray: oriented,
      orientation: rotation,
    };
  }

  return { found: false };
}
