/**
 * perspectiveTransform.ts
 * 4-point perspective warp using bilinear inverse mapping.
 * Maps an arbitrary quadrilateral in the source image to a
 * canonical square output of (outSize x outSize) pixels.
 */

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Solve 3x3 homography matrix H from 4 src→dst point pairs.
 * Uses direct linear transform (DLT) with 8x9 system.
 */
export function computeHomography(
  src: [Point2D, Point2D, Point2D, Point2D],
  dst: [Point2D, Point2D, Point2D, Point2D],
): number[] {
  'worklet';
  // Build 8x9 matrix A
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x: sx, y: sy } = src[i];
    const { x: dx, y: dy } = dst[i];
    A.push([-sx, -sy, -1, 0, 0, 0, dx * sx, dx * sy, dx]);
    A.push([0, 0, 0, -sx, -sy, -1, dy * sx, dy * sy, dy]);
  }
  // Gaussian elimination to solve Ah = 0 (h is last column of null space)
  // We use SVD-free approach: substitute h[8]=1 and solve 8x8 system
  const M: number[][] = [];
  const B: number[] = [];
  for (let i = 0; i < 8; i++) {
    M.push(A[i].slice(0, 8));
    B.push(-A[i][8]);
  }
  const h = gaussianElimination(M, B);
  return [...h, 1];
}

function gaussianElimination(M: number[][], B: number[]): number[] {
  'worklet';
  const n = 8;
  const aug: number[][] = M.map((row, i) => [...row, B[i]]);
  for (let col = 0; col < n; col++) {
    // Partial pivot
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(aug[row][col]) > Math.abs(aug[maxRow][col])) maxRow = row;
    }
    [aug[col], aug[maxRow]] = [aug[maxRow], aug[col]];
    const pivot = aug[col][col];
    if (Math.abs(pivot) < 1e-10) continue;
    for (let row = col + 1; row < n; row++) {
      const factor = aug[row][col] / pivot;
      for (let c = col; c <= n; c++) aug[row][c] -= factor * aug[col][c];
    }
  }
  const x = new Array(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    x[row] = aug[row][n];
    for (let col = row + 1; col < n; col++) x[row] -= aug[row][col] * x[col];
    x[row] /= aug[row][row];
  }
  return x;
}

/**
 * Apply inverse perspective warp: for each output pixel, find source coordinate.
 * Returns grayscale Uint8Array of size (outSize x outSize).
 */
export function perspectiveWarpGray(
  srcGray: Uint8Array,
  srcW: number,
  srcH: number,
  corners: [Point2D, Point2D, Point2D, Point2D], // TL, TR, BR, BL in source
  outSize: number,
): Uint8Array {
  'worklet';
  const s = outSize - 1;
  const dst: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: s, y: 0 },
    { x: s, y: s },
    { x: 0, y: s },
  ];
  // H maps dst → src (inverse warp)
  const H = computeHomography(dst, corners);
  const out = new Uint8Array(outSize * outSize);
  for (let dy = 0; dy < outSize; dy++) {
    for (let dx = 0; dx < outSize; dx++) {
      const w = H[6] * dx + H[7] * dy + H[8];
      const sx = (H[0] * dx + H[1] * dy + H[2]) / w;
      const sy = (H[3] * dx + H[4] * dy + H[5]) / w;
      if (sx < 0 || sy < 0 || sx >= srcW || sy >= srcH) {
        out[dy * outSize + dx] = 255;
        continue;
      }
      // Bilinear interpolation
      const x0 = Math.floor(sx), y0 = Math.floor(sy);
      const x1 = Math.min(x0 + 1, srcW - 1), y1 = Math.min(y0 + 1, srcH - 1);
      const fx = sx - x0, fy = sy - y0;
      const p00 = srcGray[y0 * srcW + x0];
      const p10 = srcGray[y0 * srcW + x1];
      const p01 = srcGray[y1 * srcW + x0];
      const p11 = srcGray[y1 * srcW + x1];
      out[dy * outSize + dx] = Math.round(
        p00 * (1 - fx) * (1 - fy) + p10 * fx * (1 - fy) + p01 * (1 - fx) * fy + p11 * fx * fy,
      );
    }
  }
  return out;
}
