/** Sparse, copy-on-write cel storage shared by the animation editors. */
export const ANIMATION_SCHEMA_VERSION = 1;
export const ANIMATION_ALPHA_SCHEMA_VERSION = 2;
// Schema 3 explicitly advertises the expanded 64-color palette capability.
// Readers that only understand the 32-color contracts (schemas 1 and 2) must
// reject it rather than interpreting a wider palette under an old contract.
export const ANIMATION_EXTENDED_COLOR_SCHEMA_VERSION = 3;
// Schema 5 reserves an independent fixed palette for a single normal-map layer.
// Schema 4 remains reserved for a rejected prototype.
export const ANIMATION_NORMAL_SCHEMA_VERSION = 5;
export const NORMAL_MAP_ENCODING = 'tangent-rgb8-17swatch-v1';
const normalSwatches = [
  { color: '#8080ff', label: '正面' },
  { color: '#bf80ee', label: '右 30°' }, { color: '#adadee', label: '右上 30°' },
  { color: '#80bfee', label: '上 30°' }, { color: '#52adee', label: '左上 30°' },
  { color: '#4080ee', label: '左 30°' }, { color: '#5252ee', label: '左下 30°' },
  { color: '#7f40ee', label: '下 30°' }, { color: '#ad52ee', label: '右下 30°' },
  { color: '#ee80bf', label: '右 60°' }, { color: '#cecebf', label: '右上 60°' },
  { color: '#80eebf', label: '上 60°' }, { color: '#31cebf', label: '左上 60°' },
  { color: '#1180bf', label: '左 60°' }, { color: '#3131bf', label: '左下 60°' },
  { color: '#7f11bf', label: '下 60°' }, { color: '#ce31bf', label: '右下 60°' }
];
export const NORMAL_MAP_SWATCHES = Object.freeze(normalSwatches.map((entry) => Object.freeze({ ...entry })));
export const NORMAL_MAP_PALETTE = Object.freeze(NORMAL_MAP_SWATCHES.map(({ color }) => color));
export const ANIMATION_MAX_COLORS_V1 = 32;
export const ANIMATION_MAX_COLORS = 64;
export const ANIMATION_MAX_USED_COLORS = ANIMATION_MAX_COLORS;
// Indexed storage has a wider registration envelope than the product's used
// color allowance. Unused palette options do not consume that allowance.
export const ANIMATION_MAX_PALETTE_ENTRIES = 128;
export const ANIMATION_PIXEL_ENCODING = 'palette-index8';
export const ANIMATION_PALETTE_ENCODING = 'rgba8';
export const ANIMATION_COMPOSITING = 'source-over-srgb8-v1';
export const ANIMATION_TILE_SIZE = 32;
export const ANIMATION_MAX_DIMENSION = 1028;
// Large canvases are deliberately limited by the whole timeline, not the edge alone.
// This is a deterministic allocation guard, not a browser/GPU heap measurement.
export const ANIMATION_LARGE_CANVAS_PIXEL_BUDGET = 4 * 1024 * 1024;
export const ANIMATION_LARGE_OPERATION_MEMORY_BUDGET = 64 * 1024 * 1024;
export function validateLargeAnimationBudget(meta) {
  if (meta.width <= 256 && meta.height <= 256) return;
  const logicalPixels = meta.width * meta.height * meta.frames.length * meta.layers.length;
  if (!Number.isSafeInteger(logicalPixels) || logicalPixels > ANIMATION_LARGE_CANVAS_PIXEL_BUDGET) {
    const error = new RangeError('257〜1028pxの作品は、幅×高さ×全コマ×全レイヤーが4,194,304画素以内で利用できます。元の作品は変更していません。');
    error.code = 'ANIMATION_LARGE_CANVAS_BUDGET'; throw error;
  }
}
export const ANIMATION_MAX_LAYERS = 8;
export const ANIMATION_MAX_LAYERS_WITH_MUSIC = ANIMATION_MAX_LAYERS + 1;
export const ANIMATION_MAX_FRAMES = 128;
export const ANIMATION_PIXEL_BUDGET = 32 * 1024 * 1024;
export const ANIMATION_METADATA_BUDGET = 1024 * 1024;

const internals = new WeakMap();
const validatedSnapshots = new WeakSet();
const drawRewardBonusColorsByAnimation = new WeakMap();
// Pixel snapshots are immutable. Retain at most the whole-timeline result and
// one active-cel exclusion per snapshot; callers always receive their own Set.
const usedColorIndicesCache = new WeakMap();
let nextId = 1;
const newId = (prefix) => `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${(nextId++).toString(36)}`}`;
const fail = (code, message) => { const error = new TypeError(message); error.code = code; throw error; };
const keyOf = (frameId, layerId) => `${frameId}\u0000${layerId}`;
const tileKey = (x, y) => `${x},${y}`;
const hashBytes = (bytes) => { let hash = 2166136261; for (const byte of bytes) { hash ^= byte; hash = Math.imul(hash, 16777619); } return (hash >>> 0).toString(16).padStart(8, '0'); };
const bytesEqual = (a, b) => a.length === b.length && a.every((value, index) => value === b[index]);
const containsOutOfRangeValue = (bytes, max) => { for (const value of bytes) if (value > max) return true; return false; };
const colorValid = (value) => typeof value === 'string' && /^#[\da-f]{6}(?:[\da-f]{2})?$/i.test(value);
const colorAlpha = (value) => value.length === 9 ? Number.parseInt(value.slice(7), 16) : 255;
const layerOpacity = (layer) => layer.opacity === undefined ? 1 : layer.opacity;
function schemaFor(meta) {
  if (meta.schemaVersion === ANIMATION_NORMAL_SCHEMA_VERSION || meta.layers?.some((layer) => layer.role === 'normal')) return ANIMATION_NORMAL_SCHEMA_VERSION;
  if (meta.schemaVersion === ANIMATION_EXTENDED_COLOR_SCHEMA_VERSION || meta.palette?.length > ANIMATION_MAX_COLORS_V1) return ANIMATION_EXTENDED_COLOR_SCHEMA_VERSION;
  return meta.schemaVersion === ANIMATION_ALPHA_SCHEMA_VERSION || meta.palette?.some((color) => colorAlpha(color) !== 255) || meta.layers?.some((layer) => layer.opacity !== undefined && layer.opacity !== 1) ? ANIMATION_ALPHA_SCHEMA_VERSION : ANIMATION_SCHEMA_VERSION;
}
function schemaMetadata(meta) {
  const schemaVersion = schemaFor(meta);
  if (schemaVersion === ANIMATION_SCHEMA_VERSION) return { ...meta, schemaVersion };
  if (schemaVersion === ANIMATION_EXTENDED_COLOR_SCHEMA_VERSION) return { ...meta, schemaVersion,
    colorCapacity: ANIMATION_MAX_PALETTE_ENTRIES, pixelEncoding: ANIMATION_PIXEL_ENCODING,
    paletteEncoding: ANIMATION_PALETTE_ENCODING, compositing: ANIMATION_COMPOSITING };
  if (schemaVersion === ANIMATION_NORMAL_SCHEMA_VERSION) return { ...meta, schemaVersion,
    colorCapacity: ANIMATION_MAX_PALETTE_ENTRIES, pixelEncoding: ANIMATION_PIXEL_ENCODING,
    paletteEncoding: ANIMATION_PALETTE_ENCODING, compositing: ANIMATION_COMPOSITING,
    normalEncoding: NORMAL_MAP_ENCODING };
  return { ...meta, schemaVersion, pixelEncoding: ANIMATION_PIXEL_ENCODING, paletteEncoding: ANIMATION_PALETTE_ENCODING, compositing: ANIMATION_COMPOSITING };
}
function dimensions(width, height) { if (![width, height].every((value) => Number.isInteger(value) && value >= 1 && value <= ANIMATION_MAX_DIMENSION)) throw new RangeError('キャンバスは1〜1028pxで指定してください。'); }
function assertPalette(palette) { if (!Array.isArray(palette) || palette.length < 1 || palette.length > ANIMATION_MAX_PALETTE_ENTRIES || palette.some((color) => !colorValid(color))) throw new TypeError(`パレットはRGBA色${ANIMATION_MAX_PALETTE_ENTRIES}色以内で指定してください。`); }
function copyMetadata(value) { return structuredClone(value); }
function freezeMetadata(value) { if (Object.isFrozen(value)) return value; for (const item of Object.values(value)) if (item && typeof item === 'object') freezeMetadata(item); return Object.freeze(value); }

function makeAnimation(meta, celMaps, pool, { share = false, trusted = true } = {}) {
  validateLargeAnimationBudget(meta);
  const state = { ...schemaMetadata(meta), width: meta.width, height: meta.height,
    palette: [...meta.palette], frames: meta.frames.map((frame) => ({ ...frame })), layers: meta.layers.map((layer) => ({ ...layer })) };
  const rewardColors = drawRewardBonusColorsByAnimation.get(meta) ?? (Array.isArray(meta.drawRewardBonusColors) ? meta.drawRewardBonusColors : null);
  if (rewardColors) drawRewardBonusColorsByAnimation.set(state, [...rewardColors]);
  Object.defineProperty(state, 'drawRewardBonusColors', { enumerable: true, get() {
    const colors = drawRewardBonusColorsByAnimation.get(this);
    return colors ? [...colors] : undefined;
  } });
  if (new TextEncoder().encode(JSON.stringify(state)).byteLength > ANIMATION_METADATA_BUDGET) throw new RangeError('アニメーション情報の保存上限を超えています。');
  freezeMetadata(state.palette); state.frames.forEach(Object.freeze); state.layers.forEach(Object.freeze);
  Object.freeze(state.frames); Object.freeze(state.layers); Object.freeze(state);
  const privatePool = share ? new Map(pool) : new Map([...pool].map(([id, entry]) => [id, { hash: entry.hash, bytes: new Uint8Array(entry.bytes) }]));
  const hashIndex = new Map();
  for (const [id, entry] of privatePool) { const ids = hashIndex.get(entry.hash) ?? []; ids.push(id); hashIndex.set(entry.hash, ids); }
  internals.set(state, { cels: share ? new Map(celMaps) : new Map([...celMaps].map(([key, tiles]) => [key, new Map(tiles)])), pool: privatePool, hashIndex });
  if (trusted) validatedSnapshots.add(state);
  return state;
}
function internal(animation) { validateAnimation(animation); return internals.get(animation); }
function cloneState(animation) { const data = internal(animation); return makeAnimation(animation, data.cels, data.pool, { share: true }); }
function ensureCell(animation, frameId, layerId) {
  if (!animation.frames.some((item) => item.id === frameId)) throw new TypeError('指定したフレームがありません。');
  if (!animation.layers.some((item) => item.id === layerId)) throw new TypeError('指定したレイヤーがありません。');
}
function musicLayer(animation) { return animation.layers.find((layer) => layer.role === 'music') ?? null; }
function normalLayer(animation) { return animation.layers.find((layer) => layer.role === 'normal') ?? null; }
function paletteForLayer(animation, layerId) {
  const layer = animation.layers.find((item) => item.id === layerId);
  if (!layer) throw new TypeError('指定したレイヤーがありません。');
  return layer.role === 'normal' ? NORMAL_MAP_PALETTE : animation.palette;
}
function canonicalFrameId(animation, frameId, layerId) { return musicLayer(animation)?.id === layerId ? animation.frames[0].id : frameId; }
function validateMusicLayers(layers) {
  const indices = [];
  layers.forEach((layer, index) => {
    if (Object.hasOwn(layer, 'role') && typeof layer.role !== 'string') throw new TypeError('レイヤーの役割情報が不正です。');
    if (layer.role === 'music') indices.push(index);
  });
  if (indices.length > 1 || indices.length === 1 && indices[0] !== 0) throw new TypeError('音楽レイヤーは最下段に1枚だけ配置できます。');
  if (layers.filter((layer) => layer.role === 'normal').length > 1) throw new TypeError('ノーマルマップレイヤーは1枚だけ使えます。');
  if (layers.length > ANIMATION_MAX_LAYERS + (indices.length ? 1 : 0)) throw new RangeError('レイヤーは通常8枚と音楽1枚までです。');
}
function dimensionsFor(animation, tx, ty) { const x = tx * ANIMATION_TILE_SIZE; const y = ty * ANIMATION_TILE_SIZE; return { x, y, width: Math.min(ANIMATION_TILE_SIZE, animation.width - x), height: Math.min(ANIMATION_TILE_SIZE, animation.height - y) }; }
function blankTile(animation, tx, ty) { const { width, height } = dimensionsFor(animation, tx, ty); return new Uint8Array(width * height); }
function payloadSize(pool) { let total = 0; for (const entry of pool.values()) total += entry.bytes.byteLength; return total; }
function gc(pool, hashIndex, cels) {
  const referenced = new Set(); for (const tiles of cels.values()) for (const id of tiles.values()) referenced.add(id);
  for (const [id, entry] of pool) if (!referenced.has(id)) {
    pool.delete(id); const ids = hashIndex.get(entry.hash)?.filter((candidate) => candidate !== id) ?? [];
    if (ids.length) hashIndex.set(entry.hash, ids); else hashIndex.delete(entry.hash);
  }
}
function internTile(pool, hashIndex, bytes) {
  if (!bytes.some(Boolean)) return null;
  const hash = hashBytes(bytes);
  for (const id of hashIndex.get(hash) ?? []) { const entry = pool.get(id); if (entry && bytesEqual(entry.bytes, bytes)) return id; }
  const id = newId('tile'); pool.set(id, { hash, bytes: new Uint8Array(bytes) }); const ids = hashIndex.get(hash) ?? []; ids.push(id); hashIndex.set(hash, ids); return id;
}
function normalizedPixels(animation, layerId, source) {
  if (!source || typeof source.length !== 'number' || source.length !== animation.width * animation.height) throw new TypeError('画素数がキャンバスの大きさと一致しません。');
  const paletteLength = paletteForLayer(animation, layerId).length;
  const pixels = new Uint8Array(source.length);
  for (let index = 0; index < source.length; index += 1) { const value = source[index]; if (!Number.isInteger(value) || value < 0 || value > paletteLength) throw new RangeError('画素に未対応の色番号があります。'); pixels[index] = value; }
  return pixels;
}
function tileFromPixels(animation, pixels, tx, ty) {
  const { x, y, width, height } = dimensionsFor(animation, tx, ty); const bytes = new Uint8Array(width * height);
  for (let row = 0; row < height; row += 1) bytes.set(pixels.subarray((y + row) * animation.width + x, (y + row) * animation.width + x + width), row * width);
  return bytes;
}
function writeCelMaps(animation, cels, pool, hashIndex, frameId, layerId, source) {
  ensureCell(animation, frameId, layerId);
  const pixels = normalizedPixels(animation, layerId, source); const key = keyOf(frameId, layerId); const tiles = new Map();
  const columns = Math.ceil(animation.width / ANIMATION_TILE_SIZE); const rows = Math.ceil(animation.height / ANIMATION_TILE_SIZE);
  for (let ty = 0; ty < rows; ty += 1) for (let tx = 0; tx < columns; tx += 1) {
    const bytes = tileFromPixels(animation, pixels, tx, ty); const id = internTile(pool, hashIndex, bytes); if (id) tiles.set(tileKey(tx, ty), id);
  }
  cels.set(key, tiles); gc(pool, hashIndex, cels);
  if (payloadSize(pool) > ANIMATION_PIXEL_BUDGET) throw new RangeError('アニメーション画素の保存上限を超えます。');
}
function renderPixels(animation, frameId, layerId, { visibleOnly = false, composition = null } = {}) {
  ensureCell(animation, frameId, layerId); frameId = canonicalFrameId(animation, frameId, layerId); const pixels = new Uint8Array(animation.width * animation.height); const data = internal(animation);
  const tiles = data.cels.get(keyOf(frameId, layerId)) ?? new Map();
  const maxValue = paletteForLayer(animation, layerId).length;
  for (const [key, id] of tiles) {
    const [tx, ty] = key.split(',').map(Number); const { x, y, width, height } = dimensionsFor(animation, tx, ty); const bytes = data.pool.get(id)?.bytes;
    if (!bytes || bytes.length !== width * height) fail('PXD_ANIMATION_CORRUPT', 'アニメーションのタイルが壊れています。');
    for (let row = 0; row < height; row += 1) for (let column = 0; column < width; column += 1) {
      const value = bytes[row * width + column]; if (value > maxValue) fail('PXD_ANIMATION_CORRUPT', 'アニメーションの色番号が壊れています.');
      if (composition) { if (value) pixels[(y + row) * animation.width + x + column] = value; }
      else pixels[(y + row) * animation.width + x + column] = value;
    }
  }
  return pixels;
}
function renderPixel(animation, frameId, layerId, pixel, data = internal(animation)) {
  frameId = canonicalFrameId(animation, frameId, layerId);
  const x = pixel % animation.width, y = Math.floor(pixel / animation.width);
  const tiles = data.cels.get(keyOf(frameId, layerId));
  const id = tiles?.get(tileKey(Math.floor(x / ANIMATION_TILE_SIZE), Math.floor(y / ANIMATION_TILE_SIZE)));
  if (!id) return 0;
  const bytes = data.pool.get(id)?.bytes;
  if (!bytes) fail('PXD_ANIMATION_CORRUPT', 'アニメーションのタイルが壊れています。');
  const width = Math.min(ANIMATION_TILE_SIZE, animation.width - Math.floor(x / ANIMATION_TILE_SIZE) * ANIMATION_TILE_SIZE);
  return bytes[(y % ANIMATION_TILE_SIZE) * width + (x % ANIMATION_TILE_SIZE)];
}
function docFromPixels(animation, pixels, palette = animation.palette) { return { schemaVersion: 1, width: animation.width, height: animation.height, palette: [...palette], pixels: Array.from(pixels, (value) => value - 1) }; }

export function createAnimation({ width = 16, height = 16, palette = ['#000000'] } = {}) {
  dimensions(width, height); assertPalette(palette);
  const meta = { width, height, palette: [...palette], frames: [{ id: newId('frame'), durationMs: 100 }], layers: [{ id: newId('layer'), name: 'Layer 1', visible: true, locked: false }] };
  return makeAnimation(meta, new Map(), new Map());
}
export function createAnimationFromDraw(document) {
  if (!document || document.schemaVersion !== 1 || !Array.isArray(document.palette) || !Array.isArray(document.pixels)) throw new TypeError('描画データの形式に対応していません。');
  dimensions(document.width, document.height);
  const palette = [...document.palette]; assertPalette(palette);
  const animation = createAnimation({ width: document.width, height: document.height, palette });
  const pixels = document.pixels.map((value) => { if (!Number.isInteger(value) || value < -1 || value >= document.palette.length) throw new RangeError('描画データの色番号が不正です。'); return value + 1; });
  return writeAnimationCel(animation, animation.frames[0].id, animation.layers[0].id, { width: animation.width, height: animation.height, pixels });
}
export function cloneAnimation(animation) { return cloneState(animation); }
export function validateAnimation(animation) {
  if (validatedSnapshots.has(animation)) return animation;
  if (!animation || ![ANIMATION_SCHEMA_VERSION, ANIMATION_ALPHA_SCHEMA_VERSION, ANIMATION_EXTENDED_COLOR_SCHEMA_VERSION, ANIMATION_NORMAL_SCHEMA_VERSION].includes(animation.schemaVersion) || !Number.isInteger(animation.width) || !Number.isInteger(animation.height)) throw new TypeError('アニメーション形式に対応していません。');
  dimensions(animation.width, animation.height); assertPalette(animation.palette);
  const hasNormalLayer = animation.layers?.some((layer) => layer.role === 'normal');
  if (hasNormalLayer && animation.schemaVersion !== ANIMATION_NORMAL_SCHEMA_VERSION) fail('PXD_ANIMATION_VERSION', 'ノーマルマップレイヤーには保存版5が必要です。原本は保持しています。');
  if (animation.schemaVersion === ANIMATION_NORMAL_SCHEMA_VERSION && animation.normalEncoding !== NORMAL_MAP_ENCODING) fail('PXD_ANIMATION_VERSION', 'ノーマルマップ形式に対応していません。原本は保持しています。');
  if (hasNormalLayer && !animation.layers.some((layer) => layer.role !== 'normal' && layer.role !== 'music')) throw new TypeError('ノーマルマップを使うには通常レイヤーが必要です。');
  if (animation.drawRewardBonusColors !== undefined && (!Array.isArray(animation.drawRewardBonusColors)
      || animation.drawRewardBonusColors.length > ANIMATION_MAX_PALETTE_ENTRIES
      || animation.drawRewardBonusColors.some((color) => !colorValid(color) || color.length !== 9 || color.slice(7).toLowerCase() === '00')
      || new Set(animation.drawRewardBonusColors).size !== animation.drawRewardBonusColors.length)) {
    fail('PXD_ANIMATION_COLOR_OWNERSHIP', '特典色の保護情報が不正です。原本は保持しています。');
  }
  if (animation.schemaVersion === ANIMATION_SCHEMA_VERSION && (animation.palette.some((color) => colorAlpha(color) !== 255) || animation.layers?.some((layer) => layer.opacity !== undefined && layer.opacity !== 1))) fail('PXD_ANIMATION_VERSION', '透明度を含むアニメーションは保存版2が必要です。原本は保持しています。');
  if (animation.schemaVersion === ANIMATION_ALPHA_SCHEMA_VERSION && (animation.pixelEncoding !== ANIMATION_PIXEL_ENCODING || animation.paletteEncoding !== ANIMATION_PALETTE_ENCODING || animation.compositing !== ANIMATION_COMPOSITING)) fail('PXD_ANIMATION_VERSION', 'アニメーションの画素形式または合成方式に対応していません。原本は保持しています。');
  if ([ANIMATION_EXTENDED_COLOR_SCHEMA_VERSION, ANIMATION_NORMAL_SCHEMA_VERSION].includes(animation.schemaVersion)
      && (animation.colorCapacity !== ANIMATION_MAX_PALETTE_ENTRIES || animation.pixelEncoding !== ANIMATION_PIXEL_ENCODING || animation.paletteEncoding !== ANIMATION_PALETTE_ENCODING || animation.compositing !== ANIMATION_COMPOSITING)) fail('PXD_ANIMATION_VERSION', '拡張パレット対応を明示したアニメーション保存版ではありません。原本は保持しています。');
  if (![ANIMATION_EXTENDED_COLOR_SCHEMA_VERSION, ANIMATION_NORMAL_SCHEMA_VERSION].includes(animation.schemaVersion) && animation.palette.length > ANIMATION_MAX_COLORS_V1) fail('PXD_ANIMATION_VERSION', '32色を超えるパレットには新しい保存版が必要です。原本は保持しています。');
  if (!Array.isArray(animation.frames) || animation.frames.length < 1 || animation.frames.length > ANIMATION_MAX_FRAMES || !Array.isArray(animation.layers) || animation.layers.length < 1 || animation.layers.length > ANIMATION_MAX_LAYERS_WITH_MUSIC) throw new RangeError('コマまたはレイヤーの上限を超えています。');
  validateMusicLayers(animation.layers);
  const ids = new Set();
  for (const frame of animation.frames) { if (!frame || typeof frame.id !== 'string' || ids.has(frame.id) || !Number.isFinite(frame.durationMs) || frame.durationMs < 1 || frame.durationMs > 60000) throw new TypeError('フレーム情報が不正です。'); ids.add(frame.id); }
  ids.clear(); for (const layer of animation.layers) {
    if (!layer || typeof layer.id !== 'string' || ids.has(layer.id) || typeof layer.name !== 'string' || typeof layer.visible !== 'boolean' || typeof layer.locked !== 'boolean' || layer.opacity !== undefined && (!Number.isFinite(layer.opacity) || layer.opacity < 0 || layer.opacity > 1)) throw new TypeError('レイヤー情報が不正です。');
    if (layer.role === 'normal' && layer.opacity !== 1) throw new TypeError('ノーマルマップレイヤーの不透明度は変更できません。');
    ids.add(layer.id);
  }
  const data = internals.get(animation); if (!data) throw new TypeError('このアニメーションは内部状態を持ちません。');
  for (const [key, tiles] of data.cels) {
    const [frameId, layerId] = key.split('\u0000'); ensureCell(animation, frameId, layerId);
    if (musicLayer(animation)?.id === layerId && frameId !== animation.frames[0].id) fail('PXD_ANIMATION_MUSIC_CEL', '音楽レイヤーに非共有コマがあります。');
    if (!(tiles instanceof Map)) throw new TypeError('アニメーションの参照表が壊れています。');
    const maxValue = paletteForLayer(animation, layerId).length;
    for (const [position, id] of tiles) {
      const [tx, ty] = position.split(',').map(Number); const { width, height } = dimensionsFor(animation, tx, ty); const entry = data.pool.get(id);
      if (!Number.isInteger(tx) || !Number.isInteger(ty) || tx < 0 || ty < 0 || tx * ANIMATION_TILE_SIZE >= animation.width || ty * ANIMATION_TILE_SIZE >= animation.height || !entry || entry.bytes.length !== width * height || containsOutOfRangeValue(entry.bytes, maxValue)) throw new TypeError('アニメーションのタイル参照が壊れています。');
    }
  }
  if (payloadSize(data.pool) > ANIMATION_PIXEL_BUDGET) throw new RangeError('アニメーション画素の保存上限を超えています。');
  validatedSnapshots.add(animation);
  return animation;
}
/** Read the persistent Draw bonus-color identities attached to this timeline snapshot. */
export function getAnimationDrawRewardBonusColors(animation) {
  validateAnimation(animation);
  const colors = drawRewardBonusColorsByAnimation.get(animation) ?? (Array.isArray(animation.drawRewardBonusColors) ? animation.drawRewardBonusColors : null);
  return colors ? [...colors] : null;
}
/** Attach stable RGBA identities that remain protected after a reward expires. */
export function setAnimationDrawRewardBonusColors(animation, colors) {
  validateAnimation(animation);
  if (!Array.isArray(colors) || colors.length > ANIMATION_MAX_PALETTE_ENTRIES
      || colors.some((color) => !colorValid(color) || color.length !== 9 || color.slice(7).toLowerCase() === '00')
      || new Set(colors).size !== colors.length) {
    fail('PXD_ANIMATION_COLOR_OWNERSHIP', '特典色の保護情報が不正です。');
  }
  drawRewardBonusColorsByAnimation.set(animation, [...colors]);
  return animation;
}
export function getAnimationLayerPalette(animation, layerId) { validateAnimation(animation); return [...paletteForLayer(animation, layerId)]; }
export function getAnimationCelDocument(animation, frameId, layerId) {
  validateAnimation(animation);
  return docFromPixels(animation, renderPixels(animation, frameId, layerId), paletteForLayer(animation, layerId));
}
/** Return whether a cel has any non-transparent sparse tiles without materializing its pixel array. */
export function hasAnimationCelContent(animation, frameId, layerId) {
  ensureCell(animation, frameId, layerId);
  return internal(animation).cels.get(keyOf(canonicalFrameId(animation, frameId, layerId), layerId))?.size > 0;
}
/** Return legacy Draw palette indices used outside one optionally active cel (transparent is -1). */
export function getAnimationUsedColorIndices(animation, { excludeFrameId, excludeLayerId } = {}) {
  validateAnimation(animation);
  if ((excludeFrameId === undefined) !== (excludeLayerId === undefined)) throw new TypeError('除外するコマとレイヤーを両方指定してください。');
  if (excludeFrameId !== undefined) ensureCell(animation, excludeFrameId, excludeLayerId);
  const cached = usedColorIndicesCache.get(animation);
  if (excludeFrameId === undefined && cached?.all) return new Set(cached.all);
  if (excludeFrameId !== undefined && cached?.excluded?.frameId === excludeFrameId && cached.excluded.layerId === excludeLayerId) return new Set(cached.excluded.values);
  const used = new Set(); const checkedTiles = new Set(); const data = internal(animation);
  const expectedTileCount = Math.ceil(animation.width / ANIMATION_TILE_SIZE) * Math.ceil(animation.height / ANIMATION_TILE_SIZE);
  for (const frame of animation.frames) for (const layer of animation.layers) {
    if (layer.role === 'normal' || (layer.id === excludeLayerId && layer.role === 'music') || (frame.id === excludeFrameId && layer.id === excludeLayerId)) continue;
    const tiles = data.cels.get(keyOf(canonicalFrameId(animation, frame.id, layer.id), layer.id));
    if (!tiles?.size || tiles.size < expectedTileCount) used.add(-1);
    for (const id of tiles?.values() ?? []) {
      if (checkedTiles.has(id)) continue;
      checkedTiles.add(id);
      const bytes = data.pool.get(id)?.bytes;
      if (!bytes) fail('PXD_ANIMATION_CORRUPT', 'アニメーションのタイルが壊れています。');
      for (const value of bytes) { if (value === 0) used.add(-1); else used.add(value - 1); }
    }
  }
  const entry = cached || {};
  if (excludeFrameId === undefined) entry.all = [...used];
  else entry.excluded = { frameId: excludeFrameId, layerId: excludeLayerId, values: [...used] };
  usedColorIndicesCache.set(animation, entry);
  return used;
}
export function composeAnimationFrame(animation, frameId, { layerIds, excludeMusic = false } = {}) {
  validateAnimation(animation);
  if (animationNeedsRgba(animation)) throw new TypeError('透明度を含むアニメーションはRGBA合成APIを使用してください。');
  if (!animation.frames.some((frame) => frame.id === frameId)) throw new TypeError('指定したフレームがありません。');
  const pixels = new Uint8Array(animation.width * animation.height);
  const selected = layerIds === undefined ? null : new Set(layerIds);
  if (selected && [...selected].some((id) => !animation.layers.some((layer) => layer.id === id))) throw new TypeError('合成するレイヤーを確認してください。');
  for (const layer of animation.layers) if (layer.role !== 'normal' && (!excludeMusic || layer.role !== 'music') && layer.visible && (!selected || selected.has(layer.id))) { const next = renderPixels(animation, frameId, layer.id); for (let i = 0; i < pixels.length; i += 1) if (next[i]) pixels[i] = next[i]; }
  return docFromPixels(animation, pixels);
}
/** True when indexed composition would discard palette alpha or a layer opacity multiplier. */
export function animationNeedsRgba(animation) {
  validateAnimation(animation);
  return animation.palette.some((color) => colorAlpha(color) !== 255) || animation.layers.some((layer) => layerOpacity(layer) !== 1);
}

/** Compose visible layers into straight RGBA8 using source-over in bottom-to-top layer order. */
export function composeAnimationFrameRgba(animation, frameId, { layerIds, excludeMusic = false, override, target, changed } = {}) {
  validateAnimation(animation);
  if (!animation.frames.some((frame) => frame.id === frameId)) throw new TypeError('指定したフレームがありません。');
  const selected = layerIds === undefined ? null : new Set(layerIds);
  if (selected && [...selected].some((id) => !animation.layers.some((layer) => layer.id === id))) throw new TypeError('合成するレイヤーを確認してください。');
  if (override !== undefined && (!override || typeof override.layerId !== 'string' || !animation.layers.some((layer) => layer.id === override.layerId) || !override.document || override.document.width !== animation.width || override.document.height !== animation.height || !override.document.pixels || override.document.pixels.length !== animation.width * animation.height)) throw new TypeError('プレビュー中のコマ情報が不正です。');
  if (override?.document.palette !== undefined) assertPalette(override.document.palette);
  const length = animation.width * animation.height * 4;
  if (target !== undefined && (!(target instanceof Uint8ClampedArray) || target.length !== length)) throw new TypeError('RGBA合成バッファの大きさが不正です。');
  const rgba = target ?? new Uint8ClampedArray(length);
  let indices;
  if (changed === undefined) { indices = null; }
  else {
    if (changed == null || typeof changed[Symbol.iterator] !== 'function') throw new TypeError('変更画素一覧が不正です。');
    indices = [...new Set(changed)];
    if (indices.some((index) => !Number.isInteger(index) || index < 0 || index >= animation.width * animation.height)) throw new RangeError('変更画素の位置が不正です。');
  }
  const overrideLayer = override && animation.layers.find((layer) => layer.id === override.layerId);
  const overridePixels = override ? override.document.pixels : null;
  const overridePalette = override?.document.palette ?? animation.palette;
  const animationData = internal(animation);
  const visibleLayers = animation.layers.filter((layer) => layer.role !== 'normal' && layer.visible && !(excludeMusic && layer.role === 'music') && (!selected || selected.has(layer.id)));
  const opaqueFastPath = animation.layers.every((layer) => layerOpacity(layer) === 1) && animation.palette.every((color) => colorAlpha(color) === 255) && overridePalette.every((color) => colorAlpha(color) === 255);
  const layerPixels = new Map();
  if (!indices) for (const layer of visibleLayers) if (layer.id !== overrideLayer?.id) layerPixels.set(layer.id, renderPixels(animation, frameId, layer.id));
  const colorData = overridePalette.map((color) => [Number.parseInt(color.slice(1, 3), 16), Number.parseInt(color.slice(3, 5), 16), Number.parseInt(color.slice(5, 7), 16), colorAlpha(color)]);
  const pixelIndexFor = (layer, pixel) => {
    if (overrideLayer?.id === layer.id) {
      const value = overridePixels[pixel];
      if (!Number.isInteger(value) || value < -1 || value >= overridePalette.length) throw new RangeError('プレビュー画素の色番号が不正です。');
      return value + 1;
    }
    if (indices) return renderPixel(animation, frameId, layer.id, pixel, animationData);
    return layerPixels.get(layer.id)[pixel];
  };
  const compositePixel = (pixel) => {
    const offset = pixel * 4; let pr = 0, pg = 0, pb = 0, alpha = 0;
    if (opaqueFastPath) {
      for (let layerIndex = visibleLayers.length - 1; layerIndex >= 0; layerIndex -= 1) {
        const layer = visibleLayers[layerIndex]; const index = pixelIndexFor(layer, pixel);
        if (!index) continue;
        if (index > overridePalette.length) throw new RangeError('プレビュー画素の色番号が不正です。');
        const [red, green, blue] = colorData[index - 1] ?? [];
        if (red === undefined) throw new RangeError('プレビュー画素の色番号が不正です。');
        rgba[offset] = red; rgba[offset + 1] = green; rgba[offset + 2] = blue; rgba[offset + 3] = 255; return;
      }
      rgba[offset] = 0; rgba[offset + 1] = 0; rgba[offset + 2] = 0; rgba[offset + 3] = 0; return;
    }
    for (const layer of visibleLayers) {
      const index = pixelIndexFor(layer, pixel);
      if (!index) continue;
      const [red, green, blue, colorA] = colorData[index - 1] ?? [];
      if (red === undefined) throw new RangeError('プレビュー画素の色番号が不正です。');
      const sourceAlpha = colorA * layerOpacity(layer);
      if (!sourceAlpha) continue;
      if (sourceAlpha === 255) { pr = red; pg = green; pb = blue; alpha = 255; continue; }
      const sourceWeight = sourceAlpha / 255; const backWeight = 1 - sourceWeight;
      const oldPremulR = pr * alpha / 255, oldPremulG = pg * alpha / 255, oldPremulB = pb * alpha / 255;
      const nextAlpha = sourceAlpha + alpha * backWeight;
      const nextPremulR = red * sourceWeight + oldPremulR * backWeight;
      const nextPremulG = green * sourceWeight + oldPremulG * backWeight;
      const nextPremulB = blue * sourceWeight + oldPremulB * backWeight;
      alpha = nextAlpha;
      if (alpha > 0) { pr = nextPremulR * 255 / alpha; pg = nextPremulG * 255 / alpha; pb = nextPremulB * 255 / alpha; }
    }
    rgba[offset] = Math.round(pr); rgba[offset + 1] = Math.round(pg); rgba[offset + 2] = Math.round(pb); rgba[offset + 3] = Math.round(alpha);
  };
  if (indices) for (const pixel of indices) compositePixel(pixel);
  else for (let pixel = 0; pixel < animation.width * animation.height; pixel += 1) compositePixel(pixel);
  return { width: animation.width, height: animation.height, rgba };
}
export function writeAnimationCel(animation, frameId, layerId, document) {
  validateAnimation(animation); ensureCell(animation, frameId, layerId); if (document?.width !== animation.width || document?.height !== animation.height) throw new RangeError('コマの大きさはキャンバスと一致させてください。');
  const source = document.pixels; const result = cloneState(animation); const data = internals.get(result);
  writeCelMaps(result, data.cels, data.pool, data.hashIndex, canonicalFrameId(result, frameId, layerId), layerId, source); return result;
}
export function addAnimationFrame(animation, { sourceFrameId = animation.frames.at(-1)?.id, durationMs, copy = true } = {}) {
  validateAnimation(animation); if (animation.frames.length >= ANIMATION_MAX_FRAMES) throw new RangeError('コマは128枚までです.');
  if (!animation.frames.some(({ id }) => id === sourceFrameId)) throw new TypeError('複製元のコマがありません。');
  if (typeof copy !== 'boolean') throw new TypeError('コマの複製設定が不正です。');
  const result = cloneState(animation); const source = result.frames.find(({ id }) => id === sourceFrameId); const frame = { id: newId('frame'), durationMs: durationMs ?? source.durationMs };
  const meta = { ...result, frames: [...result.frames, frame] }; const data = internals.get(result);
  if (copy) for (const layer of result.layers) { if (layer.role === 'music') continue; const tiles = data.cels.get(keyOf(sourceFrameId, layer.id)); if (tiles) data.cels.set(keyOf(frame.id, layer.id), new Map(tiles)); }
  return makeAnimation(meta, data.cels, data.pool, { share: true });
}
export function removeAnimationFrame(animation, frameId) {
  validateAnimation(animation); if (animation.frames.length <= 1) throw new RangeError('最後のコマは削除できません。'); if (!animation.frames.some(({ id }) => id === frameId)) throw new TypeError('指定したフレームがありません。');
  const result = cloneState(animation); const data = internals.get(result); const frames = result.frames.filter(({ id }) => id !== frameId); const nextFirstId = frames[0].id;
  for (const layer of result.layers) {
    if (layer.role === 'music') {
      if (frameId === animation.frames[0].id) { const cel = data.cels.get(keyOf(frameId, layer.id)); data.cels.delete(keyOf(frameId, layer.id)); if (cel) data.cels.set(keyOf(nextFirstId, layer.id), cel); }
    } else data.cels.delete(keyOf(frameId, layer.id));
  }
  gc(data.pool, data.hashIndex, data.cels); return makeAnimation({ ...result, frames }, data.cels, data.pool, { share: true });
}
export function moveAnimationFrame(animation, frameId, index) { validateAnimation(animation); const frames = [...animation.frames]; const from = frames.findIndex(({ id }) => id === frameId); if (from < 0 || !Number.isInteger(index) || index < 0 || index >= frames.length) throw new RangeError('コマの順序を確認してください。'); frames.splice(index, 0, frames.splice(from, 1)[0]); const data = internal(animation); const cels = new Map(data.cels); const music = musicLayer(animation); if (music && frames[0].id !== animation.frames[0].id) { const cel = cels.get(keyOf(animation.frames[0].id, music.id)); cels.delete(keyOf(animation.frames[0].id, music.id)); if (cel) cels.set(keyOf(frames[0].id, music.id), cel); } return makeAnimation({ ...animation, frames }, cels, data.pool, { share: true }); }
export function addAnimationLayer(animation, { name = `Layer ${animation.layers.length + 1}`, visible = true, locked = false } = {}) {
  validateAnimation(animation); if (animation.layers.filter((layer) => layer.role !== 'music').length >= ANIMATION_MAX_LAYERS) throw new RangeError('通常レイヤーは8枚までです。');
  if (typeof name !== 'string' || typeof visible !== 'boolean' || typeof locked !== 'boolean') throw new TypeError('レイヤー情報が不正です。');
  return makeAnimation({ ...animation, layers: [...animation.layers, { id: newId('layer'), name, visible, locked }] }, internal(animation).cels, internal(animation).pool, { share: true });
}
export function ensureAnimationMusicLayer(animation) {
  validateAnimation(animation);
  if (musicLayer(animation)) return animation;
  const layer = { id: newId('layer'), name: 'Music', visible: false, locked: false, role: 'music' };
  return makeAnimation({ ...animation, layers: [layer, ...animation.layers] }, internal(animation).cels, internal(animation).pool, { share: true });
}
export function ensureAnimationNormalLayer(animation) {
  validateAnimation(animation);
  if (normalLayer(animation)) return animation;
  if (animation.layers.filter((layer) => layer.role !== 'music').length >= ANIMATION_MAX_LAYERS) throw new RangeError('通常レイヤーは8枚までです。');
  const layer = { id: newId('layer'), name: 'ノーマルマップ', visible: true, locked: false, opacity: 1, role: 'normal' };
  return makeAnimation({ ...animation, schemaVersion: ANIMATION_NORMAL_SCHEMA_VERSION, normalEncoding: NORMAL_MAP_ENCODING,
    colorCapacity: ANIMATION_MAX_PALETTE_ENTRIES, pixelEncoding: ANIMATION_PIXEL_ENCODING, paletteEncoding: ANIMATION_PALETTE_ENCODING, compositing: ANIMATION_COMPOSITING,
    layers: [...animation.layers, layer] }, internal(animation).cels, internal(animation).pool, { share: true });
}
export function removeAnimationLayer(animation, layerId) {
  validateAnimation(animation); if (animation.layers.length <= 1) throw new RangeError('最後のレイヤーは削除できません。'); if (!animation.layers.some(({ id }) => id === layerId)) throw new TypeError('指定したレイヤーがありません。');
  if (animation.layers.find(({ id }) => id === layerId)?.role === 'music') throw new TypeError('音楽レイヤーは削除できません。');
  const removingLayer = animation.layers.find(({ id }) => id === layerId);
  if (normalLayer(animation) && removingLayer.role !== 'normal' && animation.layers.filter((layer) => layer.role !== 'normal' && layer.role !== 'music' && layer.id !== layerId).length === 0) throw new TypeError('ノーマルマップを使うには通常レイヤーが必要です。');
  const result = cloneState(animation); const data = internals.get(result); for (const frame of result.frames) data.cels.delete(keyOf(frame.id, layerId)); gc(data.pool, data.hashIndex, data.cels); return makeAnimation({ ...result, layers: result.layers.filter(({ id }) => id !== layerId) }, data.cels, data.pool, { share: true });
}
export function moveAnimationLayer(animation, layerId, index) { validateAnimation(animation); const layers = [...animation.layers]; const from = layers.findIndex(({ id }) => id === layerId); if (from < 0 || !Number.isInteger(index) || index < 0 || index >= layers.length) throw new RangeError('レイヤーの順序を確認してください。'); const layer = layers[from]; if (layer.role === 'music' && index !== 0 || layer.role !== 'music' && index === 0 && musicLayer(animation)) throw new TypeError('音楽レイヤーは最下段に固定されています。'); layers.splice(index, 0, layers.splice(from, 1)[0]); validateMusicLayers(layers); return makeAnimation({ ...animation, layers }, internal(animation).cels, internal(animation).pool, { share: true }); }
export function setLayerProperties(animation, layerId, properties = {}) {
  validateAnimation(animation); const layer = animation.layers.find(({ id }) => id === layerId); if (!layer) throw new TypeError('指定したレイヤーがありません。');
  if (layer.role === 'music' && Object.hasOwn(properties, 'role') && properties.role !== 'music' || layer.role !== 'music' && properties.role === 'music') throw new TypeError('音楽レイヤーの役割は変更できません。');
  if ((layer.role === 'normal' && Object.hasOwn(properties, 'role') && properties.role !== 'normal') || (layer.role !== 'normal' && properties.role === 'normal')) throw new TypeError('ノーマルマップレイヤーの役割は変更できません。');
  const updated = { ...layer, ...properties, id: layer.id }; if (typeof updated.name !== 'string' || typeof updated.visible !== 'boolean' || typeof updated.locked !== 'boolean' || updated.opacity !== undefined && (!Number.isFinite(updated.opacity) || updated.opacity < 0 || updated.opacity > 1)) throw new TypeError('レイヤー情報が不正です。');
  if (updated.role === 'normal' && updated.opacity !== 1) throw new TypeError('ノーマルマップレイヤーの不透明度は1に固定です。');
  validateMusicLayers(animation.layers.map((item) => item.id === layerId ? updated : item));
  return makeAnimation({ ...animation, layers: animation.layers.map((item) => item.id === layerId ? updated : item) }, internal(animation).cels, internal(animation).pool, { share: true });
}
export function setAnimationPalette(animation, palette) {
  validateAnimation(animation); assertPalette(palette);
  let maxUsed = 0; const data = internal(animation); const checked = new Set();
  for (const layer of animation.layers) { if (layer.role === 'normal') continue; for (const frame of animation.frames) for (const id of data.cels.get(keyOf(canonicalFrameId(animation, frame.id, layer.id), layer.id))?.values() ?? []) { if (checked.has(id)) continue; checked.add(id); for (const value of data.pool.get(id)?.bytes ?? []) if (value > maxUsed) maxUsed = value; } }
  if (palette.length < maxUsed) throw new RangeError('使用中の色があるためパレットを短くできません。');
  return makeAnimation({ ...animation, palette: [...palette] }, data.cels, data.pool, { share: true });
}
export function setAnimationFrameDuration(animation, frameId, durationMs) {
  validateAnimation(animation); if (!animation.frames.some(({ id }) => id === frameId)) throw new TypeError('指定したフレームがありません。');
  if (!Number.isFinite(durationMs) || durationMs < 1 || durationMs > 60000) throw new RangeError('コマの時間は1〜60000msで指定してください。');
  return makeAnimation({ ...animation, frames: animation.frames.map((frame) => frame.id === frameId ? { ...frame, durationMs } : frame) }, internal(animation).cels, internal(animation).pool, { share: true });
}
/** Integer center anchors telescope across odd/even sizes, so padding round trips do not drift. */
export function canvasResizeOffset(oldWidth, oldHeight, width, height, anchor = 'top-left') {
  if (!['top-left', 'center'].includes(anchor)) throw new TypeError('キャンバスの基準位置が不正です。');
  return anchor === 'center' ? { x: Math.floor(width / 2) - Math.floor(oldWidth / 2), y: Math.floor(height / 2) - Math.floor(oldHeight / 2) } : { x: 0, y: 0 };
}
export function resizeAnimation(animation, width, height, options = {}) {
  validateAnimation(animation); dimensions(width, height);
  if (!options || typeof options !== 'object' || Array.isArray(options)) throw new TypeError('サイズ変更オプションが不正です。');
  const { resample, anchor = 'top-left' } = options;
  const offset = canvasResizeOffset(animation.width, animation.height, width, height, anchor);
  if (resample !== undefined && resample !== 'nearest') throw new TypeError('再標本化方式は nearest から選んでください。');
  const resized = { ...animation, width, height };
  validateLargeAnimationBudget(resized);
  if (Math.max(width, height, animation.width, animation.height) > 256) {
    const targetPixels = width * height * animation.frames.length * animation.layers.length;
    // Existing undo allowance + two target pools + map/reference overhead + source
    // number-array rendering and target composition, all live at once in worst case.
    const estimatedPeakBytes = estimateRetainedAnimationBytes([animation]) + 4 * 1024 * 1024
      + targetPixels * 3 + animation.width * animation.height * 9 + width * height * 15
      + 2 * ANIMATION_METADATA_BUDGET;
    if (estimatedPeakBytes > ANIMATION_LARGE_OPERATION_MEMORY_BUDGET) {
      const error = new RangeError('サイズ変更の一時メモリ見積もりが64MiBを超えます。元の作品は変更していません。');
      error.code = 'ANIMATION_LARGE_OPERATION_MEMORY'; throw error;
    }
  }
  const cels = new Map(); const pool = new Map(); const hashIndex = new Map();
  for (const frame of animation.frames) for (const layer of animation.layers) {
    if (layer.role === 'music' && frame.id !== animation.frames[0].id) continue;
    const doc = getAnimationCelDocument(animation, frame.id, layer.id); const pixels = new Uint8Array(width * height);
    if (resample === 'nearest') {
      for (let y = 0; y < height; y += 1) {
        const sourceY = Math.min(animation.height - 1, Math.floor((y + 0.5) * animation.height / height));
        for (let x = 0; x < width; x += 1) {
          const sourceX = Math.min(animation.width - 1, Math.floor((x + 0.5) * animation.width / width));
          pixels[y * width + x] = doc.pixels[sourceY * animation.width + sourceX] + 1;
        }
      }
    } else {
      for (let y = Math.max(0, -offset.y); y < Math.min(animation.height, height - offset.y); y += 1) {
        const row = (y + offset.y) * width, sourceRow = y * animation.width;
        for (let x = Math.max(0, -offset.x); x < Math.min(animation.width, width - offset.x); x += 1) pixels[row + x + offset.x] = doc.pixels[sourceRow + x] + 1;
      }
    }
    writeCelMaps(resized, cels, pool, hashIndex, frame.id, layer.id, pixels);
  }
  return makeAnimation(resized, cels, pool);
}

/** Copies the encoded pool; consumers cannot mutate a runtime's shared COW bytes. */
export function serializeAnimationPool(animation, knownTiles = null) {
  validateAnimation(animation); const data = internal(animation); const tiles = [];
  const copied = new Set();
  for (const frame of animation.frames) for (const layer of animation.layers) {
    if (layer.role === 'music' && frame.id !== animation.frames[0].id) continue;
    for (const [position, id] of data.cels.get(keyOf(frame.id, layer.id)) ?? []) {
    const [tx, ty] = position.split(',').map(Number); const { x, y, width, height } = dimensionsFor(animation, tx, ty); const firstReference = !copied.has(id); copied.add(id);
    tiles.push({ frameId: frame.id, layerId: layer.id, tileId: id, x, y, width, height, bytes: firstReference && !knownTiles?.has?.(id) ? new Uint8Array(data.pool.get(id).bytes) : null });
  }}
  return tiles;
}
/** Apply a pixel-only update to an immutable snapshot. Never mutate a shared cel map. */
export function applySharedTileChanges(animation, changes) {
  const next = cloneState(animation);
  const { cels, pool, hashIndex } = internal(next);
  const copied = new Set();
  for (const { frameId, layerId, x, y, width, height, bytes } of changes) {
    ensureCell(next, frameId, layerId);
    if (canonicalFrameId(next, frameId, layerId) !== frameId ||
        ![x,y,width,height].every(Number.isInteger) || x < 0 || y < 0 || width < 1 || height < 1 ||
        x % ANIMATION_TILE_SIZE || y % ANIMATION_TILE_SIZE ||
        width !== Math.min(ANIMATION_TILE_SIZE,next.width-x) ||
        height !== Math.min(ANIMATION_TILE_SIZE,next.height-y)) throw new TypeError('タイル範囲が不正です。');
    const key = keyOf(frameId,layerId);
    if (!copied.has(key)) { cels.set(key,new Map(cels.get(key))); copied.add(key); }
    const map = cels.get(key), pos = tileKey(x / ANIMATION_TILE_SIZE, y / ANIMATION_TILE_SIZE);
    if (bytes === null) { map.delete(pos); continue; }
    const limit = paletteForLayer(next,layerId).length;
    if (!(bytes instanceof Uint8Array) || bytes.length !== width*height || !bytes.some(Boolean) ||
        bytes.some(value=>value>limit)) throw new TypeError('タイル画素が不正です。');
    map.set(pos,internTile(pool,hashIndex,bytes));
  }
  gc(pool,hashIndex,cels);
  if (payloadSize(pool)>ANIMATION_PIXEL_BUDGET) throw new RangeError('アニメーション画素の保存上限を超えています。');
  return next;
}

/** Hydrate validated state and copied bytes from the PXD adapter. */
export function createAnimationFromSerialized(meta, serializedTiles) {
  if (!meta || ![ANIMATION_SCHEMA_VERSION, ANIMATION_ALPHA_SCHEMA_VERSION, ANIMATION_EXTENDED_COLOR_SCHEMA_VERSION, ANIMATION_NORMAL_SCHEMA_VERSION].includes(meta.schemaVersion)) fail('PXD_ANIMATION_VERSION', 'このアニメーション保存版には対応していません。原本は保持しています.');
  if (meta.schemaVersion === ANIMATION_SCHEMA_VERSION && (meta.palette?.some((color) => colorValid(color) && colorAlpha(color) !== 255) || meta.layers?.some((layer) => layer.opacity !== undefined && layer.opacity !== 1))) fail('PXD_ANIMATION_VERSION', '透明度を含むアニメーション保存版1には対応していません。原本は保持しています。');
  if (meta.schemaVersion === ANIMATION_ALPHA_SCHEMA_VERSION && (meta.pixelEncoding !== ANIMATION_PIXEL_ENCODING || meta.paletteEncoding !== ANIMATION_PALETTE_ENCODING || meta.compositing !== ANIMATION_COMPOSITING)) fail('PXD_ANIMATION_VERSION', 'アニメーションの画素形式または合成方式に対応していません。原本は保持しています。');
  if ([ANIMATION_EXTENDED_COLOR_SCHEMA_VERSION, ANIMATION_NORMAL_SCHEMA_VERSION].includes(meta.schemaVersion)
      && (meta.colorCapacity !== ANIMATION_MAX_PALETTE_ENTRIES || meta.pixelEncoding !== ANIMATION_PIXEL_ENCODING || meta.paletteEncoding !== ANIMATION_PALETTE_ENCODING || meta.compositing !== ANIMATION_COMPOSITING)) fail('PXD_ANIMATION_VERSION', '拡張パレット対応を明示したアニメーション保存版ではありません。原本は保持しています。');
  if (meta.schemaVersion === ANIMATION_NORMAL_SCHEMA_VERSION && meta.normalEncoding !== NORMAL_MAP_ENCODING) fail('PXD_ANIMATION_VERSION', 'ノーマルマップ形式に対応していません。原本は保持しています。');
  if (meta.schemaVersion !== ANIMATION_EXTENDED_COLOR_SCHEMA_VERSION && meta.schemaVersion !== ANIMATION_NORMAL_SCHEMA_VERSION && meta.palette?.length > ANIMATION_MAX_COLORS_V1) fail('PXD_ANIMATION_VERSION', '32色を超えるパレットには新しい保存版が必要です。原本は保持しています。');
  if (meta.schemaVersion !== ANIMATION_NORMAL_SCHEMA_VERSION && meta.layers?.some((layer) => layer.role === 'normal')) fail('PXD_ANIMATION_VERSION', 'ノーマルマップレイヤーには保存版5が必要です。原本は保持しています。');
  dimensions(meta.width, meta.height); assertPalette(meta.palette);
  meta = structuredClone(meta);
  validateMusicLayers(meta.layers);
  const animation = makeAnimation(meta, new Map(), new Map(), { trusted: false }); validateAnimation(animation);
  if (!Array.isArray(serializedTiles)) throw new TypeError('タイル一覧が不正です。');
  const music = musicLayer(animation); if (music && serializedTiles.some((tile) => tile.layerId === music.id && tile.frameId !== animation.frames[0].id)) fail('PXD_ANIMATION_MUSIC_CEL', '音楽レイヤーの共有コマ保存が曖昧です。');
  const cels = new Map(); const pool = new Map(); const hashIndex = new Map();
  for (const tile of serializedTiles) {
    ensureCell(animation, tile.frameId, tile.layerId); if (!(tile.bytes instanceof Uint8Array)) throw new TypeError('タイル画素が不正です。');
    const { x, y, width, height } = tile; const maxValue = paletteForLayer(animation, tile.layerId).length; if (![x, y, width, height].every(Number.isInteger) || x < 0 || y < 0 || width < 1 || height < 1 || x % ANIMATION_TILE_SIZE || y % ANIMATION_TILE_SIZE || width !== Math.min(ANIMATION_TILE_SIZE, animation.width - x) || height !== Math.min(ANIMATION_TILE_SIZE, animation.height - y) || tile.bytes.length !== width * height || !tile.bytes.some(Boolean) || [...tile.bytes].some((value) => value > maxValue)) throw new TypeError('タイル範囲または色番号が不正です。');
    const tx = x / ANIMATION_TILE_SIZE; const ty = y / ANIMATION_TILE_SIZE; const key = keyOf(tile.frameId, tile.layerId); const map = cels.get(key) ?? new Map(); const pos = tileKey(tx, ty); if (map.has(pos)) throw new TypeError('同じ位置に複数のタイルがあります。');
    const id = internTile(pool, hashIndex, tile.bytes); if (!id) throw new TypeError('空タイルは保存できません。'); map.set(pos, id); cels.set(key, map);
  }
  if (payloadSize(pool) > ANIMATION_PIXEL_BUDGET) throw new RangeError('アニメーション画素の保存上限を超えています。');
  return makeAnimation(meta, cels, pool, { share: true });
}

/** Track a temporary set of immutable snapshots while counting distinct COW buffers once. */
export function createRetainedAnimationBytesCounter(animations) {
  const encoder = new TextEncoder(), bufferRefs = new Map(), metadataSizes = new Map();
  let total = 0;
  for (const animation of animations) {
    validateAnimation(animation);
    const metadataBytes = encoder.encode(JSON.stringify(animation)).byteLength;
    total += metadataBytes;
    const sizes = metadataSizes.get(animation) ?? [];
    sizes.push(metadataBytes); metadataSizes.set(animation, sizes);
    const unique = new Set();
    for (const { bytes } of internal(animation).pool.values()) unique.add(bytes);
    for (const bytes of unique) {
      const refs = bufferRefs.get(bytes);
      if (refs) refs.count++;
      else { bufferRefs.set(bytes, { count: 1, byteLength: bytes.byteLength }); total += bytes.byteLength; }
    }
  }
  return {
    get bytes() { return total; },
    remove(animation) {
      const sizes = metadataSizes.get(animation);
      if (!sizes?.length) throw new TypeError('履歴外のアニメーションは保持サイズから除外できません。');
      total -= sizes.pop();
      if (!sizes.length) metadataSizes.delete(animation);
      const unique = new Set();
      for (const { bytes } of internal(animation).pool.values()) unique.add(bytes);
      for (const bytes of unique) {
        const refs = bufferRefs.get(bytes);
        if (!refs) throw new TypeError('保持タイルの参照数が不正です。');
        if (--refs.count === 0) { total -= refs.byteLength; bufferRefs.delete(bytes); }
      }
    },
  };
}

/** Estimate retained metadata plus distinct COW tile buffers without serializing/copying them. */
export function estimateRetainedAnimationBytes(animations) {
  const unique = new WeakSet(); let total = 0; const encoder = new TextEncoder();
  for (const animation of animations) {
    validateAnimation(animation); total += encoder.encode(JSON.stringify(animation)).byteLength;
    for (const { bytes } of internal(animation).pool.values()) if (!unique.has(bytes)) { unique.add(bytes); total += bytes.byteLength; }
  }
  return total;
}

/** A bounded undo timeline for immutable animation snapshots (frame, layer, palette and pixel edits). */
export function createAnimationHistory(initial, { maxBytes = 4 * 1024 * 1024, maxEntries = 100 } = {}) {
  validateAnimation(initial);
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0 || !Number.isSafeInteger(maxEntries) || maxEntries < 1) throw new RangeError('Undo履歴の上限が不正です。');
  let current = initial; const past = []; const future = [];
  const trim = () => {
    while (past.length + future.length > maxEntries) { if (past.length) past.shift(); else future.shift(); }
    const extraBytes = () => estimateRetainedAnimationBytes([...past, ...future, current]) - estimateRetainedAnimationBytes([current]);
    while (extraBytes() > maxBytes) { if (past.length) past.shift(); else if (future.length) future.shift(); else break; }
  };
  return {
    get current() { return current; }, get canUndo() { return past.length > 0; }, get canRedo() { return future.length > 0; },
    commit(next) { validateAnimation(next); if (next === current) return false; future.length = 0; past.push(current); current = next; trim(); return true; },
    undo() { if (!past.length) return false; future.push(current); current = past.pop(); return true; },
    redo() { if (!future.length) return false; past.push(current); current = future.pop(); trim(); return true; },
    reset(next) { validateAnimation(next); current = next; past.length = 0; future.length = 0; }
  };
}
