import {validFloor} from './draw-floor.mjs?rev=floor-1';
import {validFinish} from './draw-pixel-finish.mjs?rev=phase11-1';
import {validVariants} from './draw-style-contract.mjs?rev=phase11-1';
import {validCycle} from './draw-motion-contract.mjs?rev=20261216-phase5-1';
import {validateRegion} from './draw-region-edit.mjs?rev=20261216-phase4-1';
import { adjustDrawColorAnimation, adjustDrawColorDocument } from './draw-color-adjustments.mjs?rev=20261116-normal-release-2';
import { getAnimationCelDocument, setAnimationPalette, writeAnimationCel } from './animation-core.mjs?rev=20261116-normal-release-2';

export const DRAW_AGENT_MAX_PIXEL_BATCH = 512;

const COLOR_HEX = /^#[\da-f]{6}(?:[\da-f]{2})?$/i;
const COLOR_SETTING_KEYS = new Set(['brightness', 'contrast', 'saturation', 'curve', 'paletteMode']);
const ownKeysOnly = (value, allowed, label) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${label} must be an object`);
  for (const key of Object.keys(value)) if (!allowed.has(key)) throw new TypeError(`Unsupported ${label} field: ${key}`);
};
const requireString = (value, label, max = 256) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new TypeError(`${label} is invalid`);
  return value;
};
const requireInt = (value, label, min, max) => {
  if (!Number.isInteger(value) || value < min || value > max) throw new RangeError(`${label} is out of range`);
  return value;
};

function requireExisting(id, items, label) {
  requireString(id, label);
  if (!Array.isArray(items) || !items.some(item => item.id === id)) throw new TypeError(`${label} does not exist`);
}

export function normalizeDrawAgentBinding(binding) {
  ownKeysOnly(binding, new Set(['projectId', 'openEpoch']), 'projectBinding');
  return {
    projectId: requireString(binding.projectId, 'projectId'),
    openEpoch: requireString(binding.openEpoch, 'openEpoch', 128),
  };
}

export function assertDrawAgentPrecondition({ expectedRevision, projectBinding }, current) {
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    const error = new TypeError('expectedRevision is required'); error.code = 'DRAW_AGENT_REVISION_REQUIRED'; throw error;
  }
  let binding;
  try { binding = normalizeDrawAgentBinding(projectBinding); }
  catch (error) { error.code = 'DRAW_AGENT_BINDING_REQUIRED'; throw error; }
  if (!current || expectedRevision !== current.revision) {
    const error = new Error('Draw changed since the last snapshot. Read the current state and retry.'); error.code = 'DRAW_AGENT_STALE_REVISION'; throw error;
  }
  if (!current.projectBinding || binding.projectId !== current.projectBinding.projectId || binding.openEpoch !== current.projectBinding.openEpoch) {
    const error = new Error('The open Draw project changed. Read the current state and retry.'); error.code = 'DRAW_AGENT_STALE_PROJECT'; throw error;
  }
  return true;
}

export function normalizeDrawAgentColorSettings(raw = {}) {
  ownKeysOnly(raw, COLOR_SETTING_KEYS, 'color settings');
  const numberSetting = (key, fallback, min, max) => {
    const value = raw[key] === undefined ? fallback : raw[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new RangeError(`${key} is out of range`);
    return value;
  };
  let curve = [0, 64, 128, 192, 255];
  if (raw.curve !== undefined) {
    if (!Array.isArray(raw.curve) || raw.curve.length !== 5 || raw.curve.some(value => !Number.isInteger(value) || value < 0 || value > 255)) {
      throw new RangeError('curve must contain five integer values from 0 to 255');
    }
    curve = [...raw.curve];
  }
  const paletteMode = raw.paletteMode === undefined ? 'exact' : raw.paletteMode;
  if (paletteMode !== 'exact' && paletteMode !== 'nearest') throw new TypeError('paletteMode must be exact or nearest');
  return {
    brightness: numberSetting('brightness', 0, -100, 100),
    contrast: numberSetting('contrast', 0, -100, 100),
    saturation: numberSetting('saturation', 100, 0, 200),
    curve,
    paletteMode,
  };
}

function normalizePixelChange(change, { width, height, paletteLength }) {
  ownKeysOnly(change, new Set(['x', 'y', 'colorIndex']), 'pixel');
  requireInt(change.x, 'x', 0, width - 1);
  requireInt(change.y, 'y', 0, height - 1);
  if (change.colorIndex !== null) requireInt(change.colorIndex, 'colorIndex', 0, paletteLength - 1);
  return { x: change.x, y: change.y, colorIndex: change.colorIndex };
}

export function normalizeDrawAgentOperation(raw, context = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || typeof raw.type !== 'string') throw new TypeError('operation is invalid');
  const { frames = [], layers = [], width, height, paletteLength } = context;
  const type = raw.type;
  const fields = {
    'pixel.set': ['type', 'frameId', 'layerId', 'x', 'y', 'colorIndex'],
    'raster.paint': ['type', 'frameId', 'layerId', 'runs'],
    'pixels.set': ['type', 'frameId', 'layerId', 'pixels'],
    stroke: ['type', 'frameId', 'layerId', 'points', 'colorIndex', 'brushSize', 'pixelPerfect'],
    spray: ['type', 'frameId', 'layerId', 'x', 'y', 'colorIndex', 'radius', 'passes', 'seed'],
    shape: ['type', 'frameId', 'layerId', 'shape', 'from', 'to', 'filled', 'colorIndex'],
    fill: ['type', 'frameId', 'layerId', 'x', 'y', 'colorIndex', 'contiguous'],
    'cel.clear': ['type', 'frameId', 'layerId'],
    'palette.add': ['type', 'color'],
    'palette.replace': ['type', 'index', 'color'],
    'color.adjust': ['type', 'scope', 'frameId', 'layerId', 'settings'],
    'layer.select': ['type', 'layerId'],
    'pixel.finish':['type','mode','from','to','light','strength','bounds'],
    'region.edit': ['type','frameId','layerId','action','mode','name','bounds','seed','colorIndex'],
    'layer.add': ['type', 'name', 'visible', 'locked'],
    'layer.rename': ['type', 'layerId', 'name'],
    'layer.visibility': ['type', 'layerId', 'visible'],
    'layer.opacity': ['type', 'layerId', 'opacity'],
    'layer.lock': ['type', 'layerId', 'locked'],
    'layer.move': ['type', 'layerId', 'index'],
    'layer.remove': ['type', 'layerId'],
    'frame.select': ['type', 'frameId'],
    'floor.generate':['type','theme','tile','seed','chests'],
    'asset.variants':['type','variants'],
    'animation.cycle': ['type','sourceFrameId','mode','count','durationMs','amplitude','tracks'],
    'frame.add': ['type', 'sourceFrameId', 'copy'],
    'frame.duration': ['type', 'frameId', 'durationMs'],
    'frame.move': ['type', 'frameId', 'index'],
    'frame.remove': ['type', 'frameId'],
    'selection.transform': ['type', 'frameId', 'layerId', 'bounds', 'x', 'y', 'width', 'height', 'turns', 'angle', 'polygon', 'flipX', 'flipY', 'copy'],
    'canvas.resize': ['type', 'width', 'height', 'anchor'],
    'canvas.scale': ['type', 'percent'],
    undo: ['type'], redo: ['type'], save: ['type'],
  };
  const allowed = fields[type];
  if (!allowed) throw new TypeError(`Unsupported Draw operation: ${type}`);
  ownKeysOnly(raw, new Set(allowed), `operation ${type}`);
  const frameId = (value = raw.frameId) => { if (value === '$active') value = context.active?.frameId; requireExisting(value, frames, 'frameId'); return value; };
  const layerId = (value = raw.layerId) => { if (value === '$active') value = context.active?.layerId; requireExisting(value, layers, 'layerId'); return value; };
  const assertWritableLayer = id => {
    const layer = layers.find(item => item.id === id);
    if (layer?.role === 'music') throw new TypeError('Music layers cannot be changed by pixel operations');
    if (layer?.locked) throw new Error('The target layer is locked');
  };
  const colorIndex = value => {
    if (value !== null) requireInt(value, 'colorIndex', 0, paletteLength - 1);
    return value;
  };
  const point = (value, label) => {
    ownKeysOnly(value, new Set(['x', 'y']), label);
    if (!Number.isFinite(value.x) || !Number.isFinite(value.y) || Math.abs(value.x) > 4096 || Math.abs(value.y) > 4096) throw new RangeError(`${label} is out of range`);
    return { x: value.x, y: value.y };
  };
  switch (type) {
    case 'raster.paint': {
      if (!Array.isArray(raw.runs) || raw.runs.length < 1 || raw.runs.length > 65536) throw new RangeError('Invalid raster runs');
      let work = 0;
      const runs = raw.runs.map(run => {
        ownKeysOnly(run, new Set(['y', 'x1', 'x2', 'colorIndex']), 'run');
        const y = requireInt(run.y, 'y', 0, height - 1);
        const x1 = requireInt(run.x1, 'x1', 0, width - 1);
        const x2 = requireInt(run.x2, 'x2', x1, width - 1);
        work += x2 - x1 + 1;
        if (work > width * height * 4) throw new RangeError('Raster work exceeds canvas limit');
        return { y, x1, x2, colorIndex: colorIndex(run.colorIndex) };
      });
      const targetLayerId = layerId(); assertWritableLayer(targetLayerId);
      return { type, frameId: frameId(), layerId: targetLayerId, runs };
    }
    case 'pixel.set': {
      const cell = normalizePixelChange({ x: raw.x, y: raw.y, colorIndex: raw.colorIndex }, context);
      const targetLayerId = layerId(); assertWritableLayer(targetLayerId);
      return { type, frameId: frameId(), layerId: targetLayerId, ...cell };
    }
    case 'pixels.set': {
      if (!Array.isArray(raw.pixels) || raw.pixels.length < 1 || raw.pixels.length > DRAW_AGENT_MAX_PIXEL_BATCH) throw new RangeError(`pixels must contain 1-${DRAW_AGENT_MAX_PIXEL_BATCH} changes`);
      const cells = raw.pixels.map(change => normalizePixelChange(change, context));
      const unique = new Set(cells.map(cell => `${cell.x},${cell.y}`));
      if (unique.size !== cells.length) throw new TypeError('pixels contains duplicate coordinates');
      const targetLayerId = layerId(); assertWritableLayer(targetLayerId);
      return { type, frameId: frameId(), layerId: targetLayerId, pixels: cells };
    }
    case 'stroke': {
      if (!Array.isArray(raw.points) || raw.points.length < 1 || raw.points.length > 1024) throw new RangeError('points must contain 1-1024 points');
      const points = raw.points.map((entry, index) => point(entry, `points[${index}]`));
      const targetLayerId = layerId(); assertWritableLayer(targetLayerId);
      const brushSize = raw.brushSize === undefined ? 1 : requireInt(raw.brushSize, 'brushSize', 1, 16);
      if (raw.pixelPerfect !== undefined && typeof raw.pixelPerfect !== 'boolean') throw TypeError('pixelPerfect must be boolean');
      if (raw.pixelPerfect && points.some(({x,y})=>!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=width||y>=height)) {
        throw RangeError('pixelPerfect requires native points inside the canvas');
      }
      if (raw.pixelPerfect && (brushSize !== 1 || raw.colorIndex === null)) throw RangeError('pixelPerfect requires 1px opaque ink');
      return { type, frameId: frameId(), layerId: targetLayerId, points, colorIndex: colorIndex(raw.colorIndex), brushSize,
        ...(raw.pixelPerfect ? {pixelPerfect:true} : {}) };
    }
    case 'spray': {
      requireInt(raw.x, 'x', 0, width - 1); requireInt(raw.y, 'y', 0, height - 1);
      const targetLayerId = layerId(); assertWritableLayer(targetLayerId);
      return { type, frameId: frameId(), layerId: targetLayerId, x: raw.x, y: raw.y, colorIndex: colorIndex(raw.colorIndex),
        radius: raw.radius === undefined ? 2 : requireInt(raw.radius, 'radius', 0, 16),
        passes: raw.passes === undefined ? 1 : requireInt(raw.passes, 'passes', 1, 32),
        seed: raw.seed === undefined ? 0 : requireInt(raw.seed, 'seed', 0, 0xffffffff) };
    }
    case 'shape': {
      if (!['line', 'rect', 'ellipse'].includes(raw.shape)) throw new TypeError('shape must be line, rect, or ellipse');
      const from = point(raw.from, 'from'), to = point(raw.to, 'to');
      if (raw.filled !== undefined && typeof raw.filled !== 'boolean') throw new TypeError('filled must be boolean');
      const targetLayerId = layerId(); assertWritableLayer(targetLayerId);
      return { type, frameId: frameId(), layerId: targetLayerId, shape: raw.shape, from, to, ...(raw.filled === undefined ? {} : { filled: raw.filled }), colorIndex: colorIndex(raw.colorIndex) };
    }
    case 'fill': {
      requireInt(raw.x, 'x', 0, width - 1); requireInt(raw.y, 'y', 0, height - 1);
      if (raw.contiguous !== undefined && typeof raw.contiguous !== 'boolean') throw new TypeError('contiguous must be boolean');
      const targetLayerId = layerId(); assertWritableLayer(targetLayerId);
      return { type, frameId: frameId(), layerId: targetLayerId, x: raw.x, y: raw.y, colorIndex: colorIndex(raw.colorIndex), contiguous: raw.contiguous ?? true };
    }
    case 'cel.clear': {
      const targetLayerId = layerId(); assertWritableLayer(targetLayerId);
      return { type, frameId: frameId(), layerId: targetLayerId };
    }
    case 'palette.add':
      if (typeof raw.color !== 'string' || !COLOR_HEX.test(raw.color)) throw new TypeError('color must be #RRGGBB or #RRGGBBAA');
      return { type, color: raw.color.toLowerCase() };
    case 'palette.replace':
      requireInt(raw.index, 'index', 0, paletteLength - 1);
      if (typeof raw.color !== 'string' || !COLOR_HEX.test(raw.color)) throw new TypeError('color must be #RRGGBB or #RRGGBBAA');
      return { type, index: raw.index, color: raw.color.toLowerCase() };
    case 'color.adjust':
      if (!['cel', 'whole'].includes(raw.scope)) throw new TypeError('scope must be cel or whole');
      if (raw.scope === 'whole' && layers.some(layer => layer.locked && layer.role !== 'normal')) throw new Error('All artwork layers must be unlocked for whole-animation color adjustment');
      const targetLayerId = layerId();
      const targetLayer = layers.find(layer => layer.id === targetLayerId);
      if (targetLayer?.role === 'music') throw new TypeError('Music layers cannot be changed by color operations');
      if (raw.scope === 'cel') assertWritableLayer(targetLayerId);
      return { type, scope: raw.scope, frameId: frameId(), layerId: targetLayerId, settings: normalizeDrawAgentColorSettings(raw.settings) };
    case 'layer.select': return { type, layerId: layerId() };
    case 'region.edit': {
      validateRegion(raw,width,height);
      const id=layerId();
      assertWritableLayer(id);
      return {type,frameId:frameId(),layerId:id,action:raw.action,mode:raw.mode,name:raw.name.trim(),
        bounds:{...raw.bounds},seed:{...raw.seed},colorIndex:colorIndex(raw.colorIndex)};
    }
    case 'layer.add': {
      const result = { type };
      if (raw.name !== undefined) result.name = requireString(raw.name, 'name', 120);
      if (raw.visible !== undefined) { if (typeof raw.visible !== 'boolean') throw new TypeError('visible must be boolean'); result.visible = raw.visible; }
      if (raw.locked !== undefined) { if (typeof raw.locked !== 'boolean') throw new TypeError('locked must be boolean'); result.locked = raw.locked; }
      return result;
    }
    case 'layer.rename': return { type, layerId: layerId(), name: requireString(raw.name, 'name', 120) };
    case 'layer.visibility':
      if (typeof raw.visible !== 'boolean') throw new TypeError('visible must be boolean');
      return { type, layerId: layerId(), visible: raw.visible };
    case 'layer.opacity':
      if (typeof raw.opacity !== 'number' || !Number.isFinite(raw.opacity) || raw.opacity < 0 || raw.opacity > 1) throw new RangeError('opacity must be from 0 to 1');
      return { type, layerId: layerId(), opacity: raw.opacity };
    case 'layer.lock':
      if (typeof raw.locked !== 'boolean') throw new TypeError('locked must be boolean');
      return { type, layerId: layerId(), locked: raw.locked };
    case 'layer.move': return { type, layerId: layerId(), index: requireInt(raw.index, 'index', 0, layers.length - 1) };
    case 'layer.remove': return { type, layerId: layerId() };
    case 'frame.select': return { type, frameId: frameId() };
    case 'pixel.finish':
      if(!validFinish(raw,width,height))throw Error('仕上げの指定が不正です。');
      return raw;
    case 'floor.generate':
      if(!validFloor(raw))throw Error('フロアの指定を確認してください。');
      return raw;
    case 'asset.variants':
      if(!validVariants(raw))throw Error('素材の指定を確認してください。');
      return raw;
    case 'animation.cycle':
      if(!validCycle(raw))throw TypeError('動作設定が不正です。歩行・走行には左右の脚を指定してください。');
      return {...raw,sourceFrameId:frameId(raw.sourceFrameId),tracks:raw.tracks.map(t=>({...t,layerId:layerId(t.layerId)}))};
    case 'frame.add':
      if (raw.copy !== undefined && typeof raw.copy !== 'boolean') throw new TypeError('copy must be boolean');
      return { type, sourceFrameId: frameId(raw.sourceFrameId ?? context.active?.frameId), copy: raw.copy ?? true };
    case 'frame.duration':
      if (typeof raw.durationMs !== 'number' || !Number.isFinite(raw.durationMs) || raw.durationMs < 1 || raw.durationMs > 60000) throw new RangeError('durationMs must be from 1 to 60000');
      return { type, frameId: frameId(), durationMs: raw.durationMs };
    case 'frame.move': return { type, frameId: frameId(), index: requireInt(raw.index, 'index', 0, frames.length - 1) };
    case 'frame.remove': return { type, frameId: frameId() };
    case 'selection.transform': {
      const targetFrameId = frameId(), targetLayerId = layerId(); assertWritableLayer(targetLayerId);
      ownKeysOnly(raw.bounds, new Set(['x', 'y', 'width', 'height']), 'bounds');
      const bounds = { x: requireInt(raw.bounds.x, 'bounds.x', 0, width - 1), y: requireInt(raw.bounds.y, 'bounds.y', 0, height - 1),
        width: requireInt(raw.bounds.width, 'bounds.width', 1, width), height: requireInt(raw.bounds.height, 'bounds.height', 1, height) };
      if (bounds.x + bounds.width > width || bounds.y + bounds.height > height) throw new RangeError('Selection bounds exceed the canvas');
      requireInt(raw.x, 'x', -4096, 4096); requireInt(raw.y, 'y', -4096, 4096);
      const result = { type, frameId: targetFrameId, layerId: targetLayerId, bounds, x: raw.x, y: raw.y };
      for (const key of ['width', 'height']) if (raw[key] !== undefined) result[key] = requireInt(raw[key], key, 1, 1028);
      if (raw.turns !== undefined) result.turns = requireInt(raw.turns, 'turns', 0, 3);
      if (raw.angle !== undefined) {
        if (typeof raw.angle !== 'number' || !Number.isFinite(raw.angle) || raw.angle < -360 || raw.angle > 360) throw new RangeError('angle must be finite degrees from -360 to 360');
        if (raw.turns !== undefined) throw new TypeError('angle and turns cannot both be specified');
        result.angle = raw.angle;
      }
      if (raw.polygon !== undefined) {
        if (!Array.isArray(raw.polygon) || raw.polygon.length < 3 || raw.polygon.length > 256) throw new RangeError('polygon must contain 3-256 points');
        result.polygon = raw.polygon.map((entry, index) => point(entry, `polygon[${index}]`));
      }
      for (const key of ['flipX', 'flipY', 'copy']) if (raw[key] !== undefined) { if (typeof raw[key] !== 'boolean') throw new TypeError(`${key} must be boolean`); result[key] = raw[key]; }
      return result;
    }
    case 'canvas.resize':
      requireInt(raw.width, 'width', 1, 1028); requireInt(raw.height, 'height', 1, 1028);
      if (raw.anchor !== undefined && !['top-left', 'center'].includes(raw.anchor)) throw new TypeError('anchor must be top-left or center');
      return { type, width: raw.width, height: raw.height, anchor: raw.anchor ?? 'top-left' };
    case 'canvas.scale':
      if (typeof raw.percent !== 'number' || !Number.isFinite(raw.percent) || raw.percent < 1 || raw.percent > 800) throw new RangeError('percent must be from 1 to 800');
      return { type, percent: raw.percent };
    case 'undo': case 'redo': case 'save': return { type };
    default: throw new TypeError(`Unsupported Draw operation: ${type}`);
  }
}

export function applyDrawAgentPixelChanges(document, changes) {
  if (!document || !Number.isInteger(document.width) || !Number.isInteger(document.height)
      || !Array.isArray(document.pixels) || document.pixels.length !== document.width * document.height
      || !Array.isArray(changes) || changes.length < 1 || changes.length > DRAW_AGENT_MAX_PIXEL_BATCH) {
    throw new TypeError('Pixel change input is invalid');
  }
  const pixels = [...document.pixels];
  const unique = new Set();
  let changedCount = 0;
  for (const { x, y, colorIndex } of changes) {
    if (!Number.isInteger(x) || x < 0 || x >= document.width || !Number.isInteger(y) || y < 0 || y >= document.height
        || colorIndex !== null && (!Number.isInteger(colorIndex) || colorIndex < 0 || colorIndex >= document.palette.length)) {
      throw new RangeError('Pixel change is out of range');
    }
    const index = y * document.width + x;
    if (unique.has(index)) throw new TypeError('Pixel change contains duplicate coordinates');
    unique.add(index);
    const next = colorIndex === null ? -1 : colorIndex;
    if (pixels[index] !== next) { pixels[index] = next; changedCount += 1; }
  }
  return { document: { ...document, palette: [...document.palette], pixels }, changed: changedCount > 0, changedCount };
}

/** Prepare a detached, indexed color result scoped to one cel or the full timeline. */
export async function prepareDrawAgentColorAdjustment(animation, operation, { maxPalette = 128 } = {}) {
  if (!animation || !operation || operation.type !== 'color.adjust') throw new TypeError('A normalized color.adjust operation is required');
  if (operation.scope === 'whole') return adjustDrawColorAnimation(animation, operation.settings);
  if (operation.scope !== 'cel') throw new TypeError('Color adjustment scope must be cel or whole');
  const cel = getAnimationCelDocument(animation, operation.frameId, operation.layerId);
  const adjusted = await adjustDrawColorDocument(cel, operation.settings, { maxPalette });
  if (adjusted === cel) return animation;
  let next = animation;
  if (adjusted.palette.length !== animation.palette.length || adjusted.palette.some((color, index) => color !== animation.palette[index])) {
    next = setAnimationPalette(next, adjusted.palette);
  }
  return writeAnimationCel(next, operation.frameId, operation.layerId, {
    width: adjusted.width, height: adjusted.height,
    pixels: Uint8Array.from(adjusted.pixels, value => value + 1),
  });
}
