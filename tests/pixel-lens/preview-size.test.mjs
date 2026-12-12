import test from 'node:test';
import assert from 'node:assert/strict';
import { LIVE_PREVIEW_MAX_EDGE, LIVE_PREVIEW_MAX_PIXELS, livePreviewSize } from '../../js/pixel-lens/preview-size.mjs';

test('live preview uses the visible device-pixel size without upscaling small sources', () => {
  assert.deepEqual(livePreviewSize(320, 180, {
    viewportWidth: 320, viewportHeight: 180, devicePixelRatio: 3,
  }), { width: 320, height: 180 });
});

test('high-density displays receive a sharper bounded preview', () => {
  const size = livePreviewSize(1028, 1028, {
    viewportWidth: 360, viewportHeight: 360, devicePixelRatio: 3,
  });
  assert.ok(size.width > 512 && size.height > 512);
  assert.ok(size.width <= LIVE_PREVIEW_MAX_EDGE && size.height <= LIVE_PREVIEW_MAX_EDGE);
  assert.ok(size.width * size.height <= LIVE_PREVIEW_MAX_PIXELS);
});

test('the source aspect ratio and landscape display bounds are respected', () => {
  const size = livePreviewSize(1028, 578, {
    viewportWidth: 360, viewportHeight: 220, devicePixelRatio: 2,
  });
  assert.ok(size.width <= 720 && size.height <= 440);
  assert.ok(size.width <= LIVE_PREVIEW_MAX_EDGE && size.height <= LIVE_PREVIEW_MAX_EDGE);
  assert.ok(Math.abs(size.width / size.height - 1028 / 578) < 0.01);
});

test('invalid source dimensions are rejected', () => {
  assert.throws(() => livePreviewSize(0, 100), RangeError);
  assert.throws(() => livePreviewSize(100, 100, { maxPixels: 0 }), RangeError);
});
