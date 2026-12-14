import test from 'node:test';
import assert from 'node:assert/strict';
import { boundedPreviewDimensions, createBoundedRasterPreview, fitOutputFrames, importOutputFiles, resolveRasterPreviewDimensions } from '../../js/creation/output-import.mjs';

function localFile(name, bytes) {
  const blob = new Blob([bytes]);
  Object.defineProperties(blob, { name: { value: name }, size: { value: blob.size, configurable: true } });
  return blob;
}

function canvasDocument() {
  return {
    createElement() {
      const canvas = { width: 0, height: 0 };
      const context = {
        imageSmoothingEnabled: true,
        drawImage() {},
        getImageData(_x, _y, width, height) { return { data: new Uint8ClampedArray(width * height * 4).fill(128) }; }
      };
      canvas.getContext = () => context;
      return canvas;
    }
  };
}

test('bounded preview dimensions keep extreme portrait and landscape images inside edge and pixel caps', () => {
  for (const [width, height] of [[8192, 1024], [1024, 8192], [4096, 4096]]) {
    const result = boundedPreviewDimensions(width, height, { maxEdge: 1024, maxPixels: 500_000 });
    assert.ok(result.width <= 1024 && result.height <= 1024);
    assert.ok(result.width * result.height <= 500_000);
    assert.ok(Math.abs(result.width / result.height - width / height) <= 1 / Math.max(result.width, result.height));
  }
});

test('preview dimensions fall back through item, current, and record metadata when item metadata is empty', () => {
  assert.deepEqual(resolveRasterPreviewDimensions({
    itemMetadata: {}, currentMetadata: {}, recordMetadata: { width: 4000, height: 3000, previewOnly: true }
  }), { width: 4000, height: 3000 });
  assert.deepEqual(resolveRasterPreviewDimensions({
    itemMetadata: {}, currentMetadata: { outputWidth: 1000, outputHeight: 750 }, recordMetadata: { width: 4000, height: 3000 }
  }), { width: 1000, height: 750 });
  assert.deepEqual(resolveRasterPreviewDimensions({
    itemMetadata: { width: 8, height: 8 }, currentMetadata: { width: 16, height: 16 }, recordMetadata: { width: 4000, height: 3000 }, sourceMatches: false
  }), { width: 16, height: 16 });
});

test('downsample preview requests decoder resize and allocates only a bounded canvas', async () => {
  const calls = []; let bitmapClosed = false; let canvas;
  const sourceBlob = new Blob(['original source bytes'], { type: 'image/png' });
  const preview = await createBoundedRasterPreview(sourceBlob, {
    width: 4096, height: 2048, maxEdge: 1024, maxPixels: 500_000,
    createImageBitmapImpl: async (blob, options) => {
      assert.equal(blob, sourceBlob);
      calls.push(options);
      return { width: options.resizeWidth, height: options.resizeHeight, close() { bitmapClosed = true; } };
    },
    documentRef: { createElement() {
      canvas = { width: 0, height: 0, getContext() { return { drawImage(bitmap, x, y, width, height) { calls.push([bitmap.width, bitmap.height, x, y, width, height]); } }; }, toBlob(callback, mime) { callback(new Blob(['preview'], { type: mime })); } };
      return canvas;
    } }
  });
  assert.equal(preview.type, 'image/png');
  assert.deepEqual(calls[0], { resizeWidth: 1000, resizeHeight: 500, resizeQuality: 'high' });
  assert.deepEqual(calls[1], [1000, 500, 0, 0, 1000, 500]);
  assert.equal(bitmapClosed, true);
  assert.deepEqual([canvas.width, canvas.height], [1, 1]);
  assert.equal(await sourceBlob.text(), 'original source bytes');
});

test('preview decoder/allocation failures remain explicit and reject unsafe bitmap dimensions', async () => {
  await assert.rejects(createBoundedRasterPreview(new Blob(['x']), { width: 10, height: 10, createImageBitmapImpl: null }), /縮小プレビュー/);
  await assert.rejects(createBoundedRasterPreview(new Blob(['x']), {
    width: 4096, height: 4096, maxEdge: 512, maxPixels: 300_000,
    createImageBitmapImpl: async () => ({ width: 4096, height: 4096, close() {} }),
    documentRef: canvasDocument()
  }), /安全なサイズ/);
});

function pngHeader(width = 1, height = 1, { animatedFrames = null, totalPlays = 1 } = {}) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  const chunk = (name, data) => {
    const result = new Uint8Array(data.length + 12); new DataView(result.buffer).setUint32(0, data.length);
    [...name].forEach((char, index) => { result[index + 4] = char.charCodeAt(0); }); result.set(data, 8); return result;
  };
  const ihdr = new Uint8Array(13); const view = new DataView(ihdr.buffer); view.setUint32(0, width); view.setUint32(4, height); ihdr[8] = 8; ihdr[9] = 6;
  const parts = [new Uint8Array(signature), chunk('IHDR', ihdr)];
  if (animatedFrames !== null) { const actl = new Uint8Array(8); const actlView = new DataView(actl.buffer); actlView.setUint32(0, animatedFrames); actlView.setUint32(4, totalPlays); parts.push(chunk('acTL', actl)); }
  parts.push(chunk('IDAT', new Uint8Array([0])), chunk('IEND', new Uint8Array()));
  const output = new Uint8Array(parts.reduce((sum, item) => sum + item.length, 0)); let offset = 0;
  for (const item of parts) { output.set(item, offset); offset += item.length; } return output;
}

function typedFile(name, bytes, type) {
  const blob = new Blob([bytes], { type });
  Object.defineProperty(blob, 'name', { value: name });
  return blob;
}

function jpegHeader(width, height) {
  return new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff,
    width >> 8, width & 0xff, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0, 0xff, 0xd9]);
}

test('large static PNG is downscaled for editing without changing the selected file', async () => {
  const calls = [];
  const file = localFile('large.png', pngHeader(8192, 4096));
  const result = await importOutputFiles([file], {
    documentRef: canvasDocument(),
    createImageBitmapImpl: async (_blob, options) => {
      calls.push(options);
      return { width: options.resizeWidth, height: options.resizeHeight, close() {} };
    }
  });
  assert.equal(result.frames.length, 1);
  assert.ok(result.frames[0].width <= 4096 && result.frames[0].height <= 4096);
  assert.equal(result.resizedImageCount, 1);
  assert.deepEqual(await file.arrayBuffer(), await new Blob([pngHeader(8192, 4096)]).arrayBuffer());
  assert.ok(calls.length > 0);
});

test('large static JPEG is downscaled using bounded header preflight', async () => {
  const calls = [];
  const file = localFile('photo.jpg', jpegHeader(8000, 6000));
  const result = await importOutputFiles([file], {
    documentRef: canvasDocument(),
    createImageBitmapImpl: async (_blob, options) => {
      calls.push(options);
      return { width: options.resizeWidth, height: options.resizeHeight, close() {} };
    }
  });
  assert.equal(result.frames.length, 1);
  assert.ok(result.frames[0].width <= 4096 && result.frames[0].height <= 4096);
  assert.equal(result.resizedImageCount, 1);
  assert.ok(calls.length > 0);
});

test('animated PNG with excessive expansion is rejected before decode', async () => {
  const deps = { createImageBitmapImpl: () => { throw new Error('decoder must not run'); } };
  await assert.rejects(importOutputFiles([typedFile('motion.png', pngHeader(4096, 2048, { animatedFrames: 2 }), 'image/png')], deps), /展開サイズ/);
});

test('large image selections can be mixed and are individually downscaled', async () => {
  const makeDeps = () => ({
    documentRef: canvasDocument(),
    createImageBitmapImpl: async (_blob, options) => ({ width: options?.resizeWidth || 32, height: options?.resizeHeight || 32, close() {} })
  });
  const result = await importOutputFiles([
    localFile('large.png', pngHeader(8192, 4096)),
    localFile('small.png', pngHeader(32, 32))
  ], makeDeps());
  assert.equal(result.frames.length, 2);
  assert.equal(result.resizedImageCount, 1);
});

test('failed audio decoding reports an actionable format error and closes the context', async () => {
  let closed = false;
  await assert.rejects(importOutputFiles([localFile('broken.m4a', new Uint8Array([1, 2, 3]))], {
    AudioContextImpl: class { decodeAudioData() { throw new Error('Unable to decode audio data'); } async close() { closed = true; } }
  }), /broken\.m4a.*音声として読み込めません/);
  assert.equal(closed, true);
});

test('oversized image is rejected before its complete bytes or a decoder are read', async () => {
  const oversized = localFile('large.png', pngHeader());
  Object.defineProperty(oversized, 'size', { value: 64 * 1024 * 1024 + 1 });
  let completeBytesRead = false; let imageDecoderCalled = false;
  oversized.arrayBuffer = async () => { completeBytesRead = true; throw new Error('full image read before size check'); };
  await assert.rejects(importOutputFiles([oversized], {
    ImageDecoderImpl: class { constructor() { imageDecoderCalled = true; } },
    createImageBitmapImpl: async () => { imageDecoderCalled = true; return { width: 1, height: 1, close() {} }; }
  }), /64MB/);
  assert.equal(completeBytesRead, false);
  assert.equal(imageDecoderCalled, false);
});

test('large raster dimensions are downscaled before frame allocation while animated expansion is bounded', async () => {
  let decoderCreated = false;
  class Decoder { static isTypeSupported() { return true; } constructor() { decoderCreated = true; } }
  const deps = {
    ImageDecoderImpl: Decoder,
    documentRef: canvasDocument(),
    createImageBitmapImpl: async (_blob, options) => {
      decoderCreated = true;
      return { width: options.resizeWidth, height: options.resizeHeight, close() {} };
    }
  };
  for (const [name, bytes] of [
    ['huge.png', pngHeader(8192, 1)],
    ['wide.jpg', jpegHeader(8192, 1)],
    ['wide.gif', gifFile(1, null, 8192, 1)],
  ]) {
    const result = await importOutputFiles([localFile(name, bytes)], deps);
    assert.equal(result.frames.length, 1, name);
    assert.ok(result.frames[0].width <= 4096, name);
  }
  await assert.rejects(importOutputFiles([localFile('huge-animation.png', pngHeader(2000, 2000, { animatedFrames: 3 }))], deps), /展開サイズ/);
  assert.equal(decoderCreated, true);
});

test('known WAV duration is bounded before decodeAudioData starts', async () => {
  const durationSeconds = 121; const dataBytes = durationSeconds * 48_000;
  const bytes = new Uint8Array(44 + dataBytes); const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode('RIFF'), 0); view.setUint32(4, bytes.length - 8, true); bytes.set(new TextEncoder().encode('WAVEfmt '), 8);
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 48_000, true); view.setUint32(28, 48_000, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  bytes.set(new TextEncoder().encode('data'), 36); view.setUint32(40, dataBytes, true);
  let decoded = false;
  await assert.rejects(importOutputFiles([localFile('long.wav', bytes)], {
    AudioContextImpl: class { async decodeAudioData() { decoded = true; throw new Error('decode should not run'); } async close() {} }
  }), /120秒/);
  assert.equal(decoded, false);
});

test('MP3 frame headers estimate duration before decodeAudioData starts', async () => {
  const frameLength = 104; const frameCount = 4601; const bytes = new Uint8Array(frameLength * frameCount);
  for (let frame = 0; frame < frameCount; frame += 1) bytes.set([0xff, 0xfb, 0x10, 0x64], frame * frameLength);
  let decoded = false;
  await assert.rejects(importOutputFiles([localFile('long.mp3', bytes)], {
    AudioContextImpl: class { async decodeAudioData() { decoded = true; throw new Error('decode should not run'); } async close() {} }
  }), /120秒/);
  assert.equal(decoded, false);
});

test('unknown encoded audio is capped before its full bytes are read', async () => {
  const unknown = localFile('unknown.audio', new Uint8Array(32));
  Object.defineProperty(unknown, 'size', { value: 4 * 1024 * 1024 + 1 });
  let fullRead = false; let decoded = false;
  unknown.arrayBuffer = async () => { fullRead = true; throw new Error('full unknown audio read'); };
  await assert.rejects(importOutputFiles([unknown], {
    AudioContextImpl: class { async decodeAudioData() { decoded = true; throw new Error('decode should not run'); } async close() {} }
  }), /4MB/);
  assert.equal(fullRead, false); assert.equal(decoded, false);
});
