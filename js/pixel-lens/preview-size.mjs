/**
 * Bound the live preview's backing store by both the visible device-pixel area
 * and a fixed work budget. The source and captured result are never resized.
 */
export const LIVE_PREVIEW_MAX_EDGE = 768;
export const LIVE_PREVIEW_MAX_PIXELS = 512 * 768;

export function livePreviewSize(sourceWidth, sourceHeight, {
  viewportWidth = sourceWidth,
  viewportHeight = sourceHeight,
  devicePixelRatio = 1,
  maxEdge = LIVE_PREVIEW_MAX_EDGE,
  maxPixels = LIVE_PREVIEW_MAX_PIXELS,
} = {}) {
  if (![sourceWidth, sourceHeight, maxEdge, maxPixels].every(Number.isSafeInteger)
    || sourceWidth < 1 || sourceHeight < 1 || maxEdge < 1 || maxPixels < 1) {
    throw new RangeError('Live preview dimensions must be positive integers.');
  }
  const cssWidth = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : sourceWidth;
  const cssHeight = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : sourceHeight;
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const targetWidth = cssWidth * dpr;
  const targetHeight = cssHeight * dpr;
  const scale = Math.min(
    1,
    targetWidth / sourceWidth,
    targetHeight / sourceHeight,
    maxEdge / Math.max(sourceWidth, sourceHeight),
    Math.sqrt(maxPixels / (sourceWidth * sourceHeight)),
  );
  if (scale >= 1) return { width: sourceWidth, height: sourceHeight };
  return {
    width: Math.max(1, Math.floor(sourceWidth * scale)),
    height: Math.max(1, Math.floor(sourceHeight * scale)),
  };
}
