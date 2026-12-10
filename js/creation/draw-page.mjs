Warning: truncated output (original token count: 70543)
Total output lines: 3685

import { planSharedProjectSettings } from './shared-project-core.mjs?rev=20261116-normal-release-2';
import { readPxdAudioLink } from './pxd-audio-link.mjs?rev=20261006-draw-startup-1';
import { mountToolHeaderControls } from '../tool-header-controls.mjs?rev=20261111-output-offerwall-1&nav=20261016-tool-operations-1';
import { scaleNotice } from '../pixel-scale.mjs?rev=20260929-claude-integration-1';
import { createLatestGate } from './pixel-contract.mjs?rev=20260928-data-contract-1';
import { mountPictureShelf } from './picture-shelf.mjs?rev=20261116-normal-release-2';
import { createLocalDraftStore, createIndexedDbDraftAdapter } from './local-drafts.mjs';
import { createDrawDocument, createDrawHistory, DRAW_PALETTE, DRAW_PALETTE_ORDER, DRAW_SIZE, documentRgba as indexedDocumentRgba, beginDrawStroke, commitDrawStroke, cancelDrawStroke, floodFill, strokePixels, validateDrawDocument } from './draw-core.mjs?rev=20261116-normal-release-2';
import { createDrawAnimationSession, prepareDrawNormalLayer } from './draw-animation-session.mjs?rev=20261117-normal-apply-1';
import { createNormalLightingFrameCache, prepareNormalMapApplication } from './draw-normal-apply.mjs?rev=20261117-normal-apply-1';
import { NORMAL_MAP_PALETTE, NORMAL_MAP_SWATCHES, ANIMATION_MAX_DIMENSION, estimateRetainedAnimationBytes, ANIMATION_MAX_COLORS, ANIMATION_MAX_PALETTE_ENTRIES, addAnimationFrame, removeAnimationFrame, moveAnimationFrame, addAnimationLayer, removeAnimationLayer, moveAnimationLayer, setLayerProperties, setAnimationFrameDuration, setAnimationPalette, writeAnimationCel, composeAnimationFrame, composeAnimationFrameRgba, animationNeedsRgba, getAnimationCelDocument, resizeAnimation, getAnimationUsedColorIndices, hasAnimationCelContent, serializeAnimationPool, getAnimationDrawRewardBonusColors, setAnimationDrawRewardBonusColors } from './animation-core.mjs?rev=20261116-normal-release-2';
import { composeOutputFrameRgba as composeOutputFrame } from './creation-output-core.mjs?rev=20261116-normal-release-2';
import { DEFAULT_MUSIC_OUTPUT_PREFERENCES, readMusicOutputPreferences, writeMusicOutputPreferences } from './music-output-preferences.mjs';
import { readPxdAnimation, writePxdAnimation } from './pxd-animation.mjs?rev=20261116-normal-release-2';
import { mountAnimationControls } from './animation-controls.mjs?rev=20261209-draw-layer-one-display-1';
import { rawPixelCellAt } from './pixel-input.mjs?rev=20261001-connected-editor-1';
import { createPixelCanvasSurface } from './pixel-canvas-surface.mjs?rev=20261015-alpha-opacity-1';
import { createAnimationFrameCache, createFrameBatcher, createStrokePaintScheduler, updateOnionImageData } from './draw-render-optimization.mjs?rev=20261029-stroke-paint-1';
import { DRAW_HANDOFF_KEY, encodeDrawPng, serializeDrawHandoff, validateDrawPixels } from './draw-handoff.mjs';
import { navigateToSocialReturn } from '../social/tool-return.mjs?rev=20261021-jigsaw-public-1';
import { createInteractionEffects } from './interaction-effects.mjs?rev=20260928-touch-motion-1';
import { createPxdProject, encodePxd, decodePxd, setPxdBytes } from './pxd-codec.mjs';
import { mountProjectWorkspace as mountPxdTools } from './project-workspace.mjs?rev=20261128-gallery-three-rows-1';
import { pxdImageRoles, readPxdImage, imageToDrawDocument, readPxdDrawDocument, putPxdDrawDocument, putPxdSharedImage, putPxdImage } from './pxd-project.mjs?rev=20261116-normal-release-2';
import { evaluateSharedCanvasPolicy } from './shared-canvas-policy.mjs?rev=20261116-normal-release-2';
import { countSharedImageColors, prepareSharedCanvasImage } from './shared-image.mjs?rev=20261116-normal-release-2';
import { enlargedPng, saveFile } from '../pixel-export.mjs?rev=20261111-output-offerwall-1';
import { createDrawTimelapse, selectDrawTimelapseFrames } from './draw-timelapse.mjs?rev=20261116-normal-release-2';
import { createToolResultView } from '../tool-result-view.mjs?rev=20261205-result-screen-ads-1';
import { mountCreationEditorUi } from './editor-ui.mjs?rev=20261018-direct-runtime-2';
import { wheelZoomFactor } from './viewport-wheel.mjs';
import { applyDrawingToolIcons, createDrawingToolIcon } from './drawing-tool-icons.mjs?rev=20261004-canvas-settings-1';
import { drawShapePixels, sprayPixels, selectionBounds, moveSelectionPixels } from './draw-tool-operations.mjs?rev=20261116-normal-release-2';
import { createToolStartTracker } from '../site-analytics.mjs?rev=20261017-analytics-integrity-1';
import { sendToolOutputAfterSaving } from './output-handoff.mjs?rev=20261111-output-offerwall-1';
import { prepareCameraTarget } from './draw-camera-core.mjs?rev=20261116-normal-release-2';
import { mountDrawDesktopUi } from './draw-desktop-ui.mjs?rev=20261210-draw-responsive-workspace-1';
import { createSiteRewardDrawPolicy, getDrawBonusColorKeys, preservesDrawBonusColorPixels } from './site-reward-draw-policy.mjs?rev=20261016-color-capability-1';
import { REWARD_LIMITS } from '../ads/site-reward-config.mjs?rev=20261016-color-capability-1';
import { assertDrawAgentPrecondition, normalizeDrawAgentBinding, normalizeDrawAgentOperation } from './draw-agent-operations.mjs?rev=20261117-chat-connect-1';
import { prepareDrawAgentPlan } from './draw-agent-plan.mjs?rev=20261117-chat-connect-1';
import { normalizeDrawAgentPreferences } from './draw-agent-preferences.mjs?rev=20261117-chat-connect-1';

import { symmetryTransforms, symmetryPoint, symmetryPoints } from './drawing-symmetry.mjs?rev=20261116-normal-release-2';
import { mountDrawPanelDismissals } from './draw-panel-dismissals.mjs?rev=20261118-draw-button-label-1';
import { mountDrawCanvasPanel } from './draw-canvas-panel.mjs?rev=20261009-sprite-scale-1';
import { mountDrawSpriteScalePanel } from './draw-sprite-scale-panel.mjs?rev=20261009-sprite-scale-1';
import { planSpriteScale, scaleSpriteAnimation } from './draw-sprite-scale.mjs?rev=20261116-normal-release-2';
import { resizeDrawView } from './draw-resize-view.mjs?rev=20261116-normal-release-2';
import { mountColorPanel } from './color-panel.mjs?rev=20261118-draw-button-label-1';
import { mountDrawAudioTimbrePanel } from './draw-audio-timbre-panel.mjs?rev=20261106-button-icon-audit-1';
import { getAudioInstrumentIcon, audioInstrumentIconFilter } from './audio-instrument-icons.mjs?rev=20261005-audio-drums-1';
import { mountDrawViewportOverlays, shouldShowDrawOnion } from './draw-viewport-overlays.mjs?rev=20261108-gallery-canvas-viewport-1';
import { mountDrawVirtualCursor } from './draw-virtual-cursor.mjs?rev=20261009-pointer-selection-1';
import { DRAW_INPUT_SETTINGS_KEY, normalizeDrawInputSettings, serializeDrawInputSettings, readDrawInputSettings } from './draw-input-settings.mjs?rev=20261011-tool-size-1';
import { mountDrawAssignmentInput } from './draw-assignment-input.mjs?rev=20261006-header-controls-1';
import { DRAW_SHORTCUT_COMMANDS, mountDrawShortcuts } from './draw-shortcuts.mjs?rev=20261208-draw-shortcut-ux-1';
import { captureDrawSelection, clearDrawSelection, createDrawSelectionClipboard, getDrawSelectionOtherColors, drawSelectionMask, drawSelectionMaskBounds, selectDrawColorMask } from './draw-selection-operations.mjs?rev=20261116-normal-release-2';
import { createDrawSelectionTransform } from './draw-selection-session.mjs?rev=20261116-normal-release-2';
import { mountDrawSelectionPanel } from './draw-selection-panel.mjs?rev=20261209-workspace-height-guard-1';
import { selectionDefaultPivot, selectionContains, snapSelectionAngle, transformSelectionFromCorner, unwrapSelectionBearing, translateSelectionFrame } from './draw-selection-geometry.mjs?rev=20261116-normal-release-2';
import { mountDrawSelectionOverlay } from './draw-selection-overlay.mjs?rev=20261116-normal-release-2';
import { selectionInputOperation, selectionGestureKind, combineDrawInputSelection, combineDrawLassoSelection, lassoDrawSelection } from './draw-selection-input.mjs?rev=20261116-normal-release-2';
import { mountLazyDrawFeaturePanels } from './draw-lazy-panels.mjs?rev=20261118-draw-button-label-1';
import { mountDrawBrushSettings } from './draw-brush-settings.mjs?rev=20261118-draw-button-label-1';

import { normalizeNormalMapSettings, readNormalMapSettings, writeNormalMapSettings } from './draw-normal-map-settings.mjs?rev=20261117-normal-apply-1';

const documentRgba = image => image.rgba || indexedDocumentRgba(image);
const DRAW_REWARD_LIMITS = Object.freeze({ ...REWARD_LIMITS.draw });

export async function mountDrawMode({ scope, mountWorkspace = mountPxdTools, isActive = () => true, canShowProjectChoice = isActive, musicLayer = false } = {}) {
if (!scope) throw new TypeError('Draw mode requires a lifecycle scope');
const siteReward = await import('../ads/site-reward.mjs?rev=20261024-free-tools-1');
const drawRewardPolicy = createSiteRewardDrawPolicy({
  enabled: siteReward.isSiteRewardPolicyEnabled,
  hasReward: siteReward.hasSiteReward,
  requireReward: siteReward.requireSiteReward,
  limits: DRAW_REWARD_LIMITS
});
let importedOriginal = null;
let handoffApi = null, returnedCamera = null, initialCameraProject = null, cameraNavigationResume = null;
const handoffParams = new URLSearchParams(location.search);
if (handoffParams.has('drawCamera')) {
  handoffApi = await import('./draw-camera-handoff.mjs?rev=20261116-normal-release-2');
  returnedCamera = handoffApi.takeDrawCameraReturn({ search: location.search, consume: false });
  if (!returnedCamera) throw new Error('撮影の受け渡しを確認できません。元の一時保存は変更していません。');
  if (returnedCamera.project?.pxdBase64) initialCameraProject = {
    project: await decodePxd(decodeCameraBytes(returnedCamera.project.pxdBase64)),
    ...(returnedCamera.project.savedPxdBase64 ? { savedProject: await decodePxd(decodeCameraBytes(returnedCamera.project.savedPxdBase64)) } : {}),
    persisted: returnedCamera.project.persisted === true, edited: returnedCamera.project.edited === true
  };
}
function decodeCameraBytes(text) { return Uint8Array.from(atob(text), c => c.charCodeAt(0)); }

const setTimeout = (callback, delay) => scope.timeout(callback, delay);
const clearTimeout = (id) => scope.clearTimeout(id);
const requestAnimationFrame = (callback) => scope.frame(callback);
const cancelAnimationFrame = (id) => scope.cancelFrame(id);

const LAST_DRAFT_KEY = 'pixieed.simple-draw.last-draft.v1';
const $ = (selector) => document.querySelector(selector);
const canvas = $('#draw-canvas'); const pixelSurface = createPixelCanvasSurface(canvas);
const viewportOverlays = mountDrawViewportOverlays({ board: $('.draw-board'), canvas, scope });
let virtualCursor = null;
applyDrawingToolIcons($('#main'));
mountToolHeaderControls(document, { scope, selectors: ['.draw-import', '#draw-settings-picker', '#draw-output', '#draw-clear', '#draw-to-globe'] });
const fixedLeft = document.createElement('div'); fixedLeft.className = 'draw-fixed-left';
fixedLeft.append($('#draw-tool-picker'), $('#draw-animation-controls'), $('#draw-undo'));
$('.draw-controls').prepend(fixedLeft);
const fixedRight = document.createElement('div'); fixedRight.className = 'draw-fixed-right';
fixedRight.append($('#draw-redo')); $('.draw-controls').append(fixedRight);
$('.draw-toolbar')?.remove();
$('.draw-toggles')?.remove(); $('.draw-actions')?.remove();
const resultView = createToolResultView({ key: 'draw-result', main: $('#main'), returnLabel: '描画に戻る',
  beforeShow: () => { closeColorEditor(); editorUi.closePanels(); animationControls?.close?.(); interactionEffects.clear(); },
  onClose: () => requestAnimationFrame(placeOverlays) });
const status = $('#draw-status'); const saveButton = $('#draw-save'); const resumeButton = $('#draw-resume');
const globeButton = $('#draw-to-globe');
if (new URLSearchParams(location.search).get('social') === '1') {
  globeButton.setAttribute('aria-label', '投稿の下書きへ');
  globeButton.title = '投稿の下書きへ';
}
const sizeSelect = $('#draw-size');
const interactionEffects = createInteractionEffects();
let documentData = createDrawDocument(); let history = createDrawHistory(documentData); let selectedColor = 2; let tool = 'pen'; let drawing = false; let previousPoint = null; let strokeStartPixels = null; let activeDraftId = null; let source = { type: 'hand_drawn', assetId: null, revisionId: null }; let saved = false; let canvasPrepared = false; let sizeWasChosen = false;
let inputStorage = null; try { inputStorage = globalThis.localStorage; } catch { /* Private mode may block preferences. */ }
let inputSettings = readDrawInputSettings(inputStorage, documentData.palette), lastInputSettings = '', strokeBinding = null, lastInputSide = 'left';
inputSettings.editedSide = 'left';
selectedColor = inputSettings.bindings.left.color; tool = inputSettings.bindings.left.tool;
function effectiveTool() { return strokeBinding?.tool || tool; }
function effectiveColor() { return strokeBinding?.color ?? selectedColor; }
let animationSession = createDrawAnimationSession(documentData, { musicLayer }), animationControls = null, strokeTracker = null;
let musicMemoryEstimator = null;
function retainedMusicBytes() {
  try {
    const bytes=musicMemoryEstimator?.();
    if(bytes==null)return 16*1024*1024;
    if(Number.isSafeInteger(bytes)&&bytes>=0)return bytes;
  }catch{}
  // A failed/oversized estimate is not permission to use a smaller fallback.
  return 64*1024*1024+1;
}

const animationRenderCache = createAnimationFrameCache({ maxEntries: 8, maxBytes: 4 * 1024 * 1024 });
const normalLightingCache = createNormalLightingFrameCache();
const framePreviewCache = createAnimationFrameCache({ maxEntries: 6, maxBytes: 6 * 256 * 256 * 4 });
scope.add(() => { animationRenderCache.clear(); framePreviewCache.clear(); normalLightingCache.clear(); });
function cachedAnimationFrame(animation, key, render) {
  const cached = animationRenderCache.get(animation, key);
  if (cached !== undefined) return cached;
  const rendered = render();
  // Count indexed JS-array elements conservatively; RGBA buffers have an exact byte size.
  const bytes = rendered.rgba?.byteLength ?? rendered.pixels.length * 8;
  return animationRenderCache.set(animation, key, rendered, bytes);
}

const outputPreviewBatch = createFrameBatcher({
  requestFrame: callback => scope.frame(callback), cancelFrame: id => scope.cancelFrame(id),
  callback: () => { if ($('#draw-output')?.open) updateOutputPreview(); }
});
scope.add(() => outputPreviewBatch.dispose());
let drawOperationLease = null, colorEditorLease = null;
let lastHistoryCommitRejected = false;
function editingNormalLayer() { return animationSession.animation.layers.find(layer => layer.id === animationSession.layerId)?.role === 'normal'; }
let activePaletteDomain = 'art';
const paletteDomainBindings = new Map();
function syncPaletteDomain() {
  const domain = editingNormalLayer() ? 'normal' : 'art';
  if (domain === activePaletteDomain) return;
  paletteDomainBindings.set(activePaletteDomain, { left: inputSettings.bindings.left.color, right: inputSettings.bindings.right.color, selected: selectedColor });
  const remembered = paletteDomainBindings.get(domain) || { left: 0, right: -1, selected: 0 };
  for (const side of ['left', 'right']) inputSettings.bindings[side].color = Math.min(remembered[side], documentData.palette.length - 1);
  selectedColor = Math.min(remembered.selected, documentData.palette.length - 1);
  activePaletteDomain = domain;
}
function drawRewardTarget(animation = animationSession.animation, frameId = animationSession.frameId, layerId = animationSession.layerId, colorIndex = selectedColor) {
  const frameIndex = animation.frames.findIndex(frame => frame.id === frameId);
  const artLayers = animation.layers.filter(layer => layer.role !== 'music');
  const layer = animation.layers.find(item => item.id === layerId);
  return { frameIndex, layerIndex: layer?.role === 'music' ? -1 : artLayers.findIndex(item => item.id === layerId), colorIndex };
}
function drawRewardStats(animation = animationSession.animation, documentOverride = null, ownershipOverride = null) {
  if (editingNormalLayer()) documentOverride = null;
  let colors = new Set();
  if (documentOverride) {
    const other = getAnimationUsedColorIndices(animation, { excludeFrameId: animationSession.frameId, excludeLayerId: animationSession.layerId });
    for (const index of other) {
      // Palette edits are global even while the active cel is being previewed.
      const key = index < 0 ? null : drawColorKey(documentOverride.palette[index]);
      if (key) colors.add(key);
    }
    for (const index of documentOverride.pixels) {
      const key = index < 0 ? null : drawColorKey(documentOverride.palette[index]);
      if (key) colors.add(key);
    }
  } else colors = new Set([...getAnimationUsedColorIndices(animation)].map(index => index < 0 ? null : drawColorKey(animation.palette[index])).filter(Boolean));
  const bonus = new Set(ownershipOverride || drawRewardBonusOwnership(animation, documentOverride));
  return { colors: colors.size, freeColors: [...colors].filter(color => !bonus.has(color)).length,
    layers: animation.layers.filter(layer => layer.role !== 'music').length, frames: animation.frames.length };
}
function drawColorKey(color) {
  const hex = String(color || '').toLowerCase();
  if (!/^#[\da-f]{6}(?:[\da-f]{2})?$/.test(hex)) return null;
  const rgba = hex.length === 7 ? `${hex}ff` : hex;
  return rgba.endsWith('00') ? null : rgba;
}
function drawRewardBonusOwnership(animation, documentOverride = null) {
  if (editingNormalLayer()) documentOverride = null;
  const used = new Set(getAnimationUsedColorIndices(animation, documentOverride ? { excludeFrameId: animationSession.frameId, excludeLayerId: animationSession.layerId } : {}));
  if (documentOverride) {
    for (const index of documentOverride.pixels) if (index >= 0) used.add(index);
  } else {
    for (const index of getAnimationUsedColorIndices(animation)) used.add(index);
  }
  const palette = documentOverride?.palette || animation.palette;
  const visible = new Set([...used].map(index => drawColorKey(palette[index])).filter(Boolean));
  const stored = getAnimationDrawRewardBonusColors(animation);
  // Legacy projects initialize once from actual used colors. Current owned
  // identities never shift merely because a free color became unused.
  const storedFreeCount = stored && [...visible].filter(color => !stored.includes(color)).length;
  const ownership = stored ?? getDrawBonusColorKeys(palette, [...used], drawRewardPolicy.limits.colors);
  if (stored === null) setAnimationDrawRewardBonusColors(animation, ownership);
  else if (storedFreeCount > drawRewardPolicy.limits.colors && animation === animationSession.animation) {
    const repaired = getDrawBonusColorKeys(palette, [...used], drawRewardPolicy.limits.colors);
    setAnimationDrawRewardBonusColors(animation, repaired);
    return repaired;
  }
  return ownership;
}
function sameBytes(left, right) {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index++) if (left[index] !== right[index]) return false;
  return true;
}
function drawCelRgba(animation, frameId, layerId) {
  const cel = getAnimationCelDocument(animation, frameId, layerId);
  return cel.rgba ? new Uint8Array(cel.rgba) : indexedDocumentRgba({ ...cel, pixels: Array.from(cel.pixels) });
}
function protectedDrawContentEqual(before, after) {
  const { layers: freeLayers, frames: freeFrames } = drawRewardPolicy.limits;
  const beforeLayers = before.layers.filter(layer => layer.role !== 'music');
  const beforeFrames = before.frames;
  const extraLayerIds = beforeLayers.slice(freeLayers).map(layer => layer.id);
  const extraFrameIds = beforeFrames.slice(freeFrames).map(frame => frame.id);
  try {
    // Preserve the full shape and order of an already-expanded project. Checking
    // only the free prefix lets two bonus layers/frames exchange their indices,
    // and equal-area resize can otherwise leave blank cels byte-identical.
    if ((extraLayerIds.length || extraFrameIds.length)
        && (before.width !== after.width || before.height !== after.height)) return false;
    if (extraLayerIds.length && beforeLayers.map(layer => layer.id).join('\0') !== after.layers.filter(layer => layer.role !== 'music').map(layer => layer.id).join('\0')) return false;
    if (extraFrameIds.length && beforeFrames.map(frame => frame.id).join('\0') !== after.frames.map(frame => frame.id).join('\0')) return false;
    for (const layerId of extraLayerIds) {
      const oldLayer = before.layers.find(layer => layer.id === layerId), newLayer = after.layers.find(layer => layer.id === layerId);
      if (!newLayer || JSON.stringify(oldLayer) !== JSON.stringify(newLayer)) return false;
      for (const frame of before.frames) {
        if (!after.frames.some(item => item.id === frame.id) || !sameBytes(drawCelRgba(before, frame.id, layerId), drawCelRgba(after, frame.id, layerId))) return false;
      }
    }
    for (const frameId of extraFrameIds) {
      const oldFrame = before.frames.find(frame => frame.id === frameId), newFrame = after.frames.find(frame => frame.id === frameId);
      if (!newFrame || JSON.stringify(oldFrame) !== JSON.stringify(newFrame)) return false;
      for (const layer of before.layers) {
        if (!after.layers.some(item => item.id === layer.id) || !sameBytes(drawCelRgba(before, frameId, layer.id), drawCelRgba(after, frameId, layer.id))) return false;
      }
    }
    return true;
  } catch { return false; }
}
function bonusDrawColorContentEqual(before, after, protectedColors = drawRewardBonusOwnership(before)) {
  const bonusColors = new Set(protectedColors);
  if (!bonusColors.size) return true;
  if (before.width !== after.width || before.height !== after.height) return false;
  for (const frame of before.frames) if (!after.frames.some(item => item.id === frame.id)) return false;
  for (const layer of before.layers) if (!after.layers.some(item => item.id === layer.id)) return false;
  const sparseTiles = animation => {
    const tiles = serializeAnimationPool(animation), bytesById = new Map(), result = new Map();
    for (const tile of tiles) if (tile.bytes) bytesById.set(tile.tileId, tile.bytes);
    for (const tile of tiles) {
      if (animation.layers.find(layer => layer.id === tile.layerId)?.role === 'normal') continue;
      const bytes = tile.bytes || bytesById.get(tile.tileId);
      if (bytes) result.set(`${tile.frameId}\0${tile.layerId}\0${tile.x},${tile.y}`, { ...tile, bytes });
    }
    return result;
  };
  const oldTiles = sparseTiles(before), nextTiles = sparseTiles(after);
  const keys = new Set([...oldTiles.keys(), ...nextTiles.keys()]);
  for (const key of keys) {
    const oldTile = oldTiles.get(key), nextTile = nextTiles.get(key);
    const length = oldTile?.bytes.length ?? nextTile?.bytes.length ?? 0;
    if (oldTile && nextTile && (oldTile.width !== nextTile.width || oldTile.height !== nextTile.height)) return false;
    const oldValues = oldTile?.bytes || new Uint8Array(length), nextValues = nextTile?.bytes || new Uint8Array(length);
    // A protected color cannot be repainted, erased, moved, or newly used
    // elsewhere. Reordering palette indices is harmless when RGBA is stable.
    if (!preservesDrawBonusColorPixels(oldValues, nextValues, before.palette, after.palette, bonusColors, { oneBased: true })) return false;
  }
  return true;
}
function guardDrawTransition(nextAnimation, { lease = drawOperationLease || drawRewardPolicy.capture('draw'), target = drawRewardTarget(), mutation = 'edit', documentOverride = null, beforeDocumentOverride = null } = {}) {
  const beforeAnimation = animationSession.animation;
  const bonusColors = drawRewardBonusOwnership(beforeAnimation, beforeDocumentOverride || documentData);
  const before = drawRewardStats(beforeAnimation, beforeDocumentOverride || documentData);
  const after = drawRewardStats(nextAnimation, documentOverride, lease?.enabled && !lease.entitled ? bonusColors : null);
  const result = drawRewardPolicy.validate(before, after, { lease, target, mutation });
  if (!result.allowed) { toast(result.reason); return false; }
  if (lease?.enabled && !lease.entitled) {
    const freeFrames = drawRewardPolicy.limits.frames, freeLayers = drawRewardPolicy.limits.layers;
    const beforeArtLayers = animationSession.animation.layers.filter(layer => layer.role !== 'music');
    const afterArtLayers = nextAnimation.layers.filter(layer => layer.role !== 'music');
    const protectsFrames = animationSession.animation.frames.length > freeFrames || nextAnimation.frames.length > freeFrames;
    const protectsLayers = beforeArtLayers.length > freeLayers || afterArtLayers.length > freeLayers;
    const freeFrameIds = protectsFrames ? animationSession.animation.frames.slice(0, freeFrames).map(frame => frame.id) : [];
    const freeLayerIds = protectsLayers ? beforeArtLayers.slice(0, freeLayers).map(layer => layer.id) : [];
    const nextFrameIds = protectsFrames ? nextAnimation.frames.slice(0, freeFrames).map(frame => frame.id) : [];
    const nextLayerIds = protectsLayers ? afterArtLayers.slice(0, freeLayers).map(layer => layer.id) : [];
    if (protectsFrames && freeFrameIds.join('\0') !== nextFrameIds.join('\0') || protectsLayers && freeLayerIds.join('\0') !== nextLayerIds.join('\0')) {
      toast('アニメーションの上限（8レイヤー・128コマ）を超える変更はできません。'); return false;
    }
    if (!protectedDrawContentEqual(animationSession.animation, nextAnimation)) {
      toast('この操作では対応範囲外のレイヤー・コマを変更できません。作品データは保持されています。'); return false;
    }
    if (!bonusDrawColorContentEqual(beforeAnimation, nextAnimation, bonusColors)) {
      toast('色数の上限（64色）を超える画素変更はできません。作品データは保持されています。'); return false;
    }
  }
  const nextBonusColors = lease?.enabled && lease.entitled
    ? getDrawBonusColorKeys(nextAnimation.palette, [...getAnimationUsedColorIndices(nextAnimation)].filter(index => index >= 0), drawRewardPolicy.limits.colors)
    : bonusColors;
  setAnimationDrawRewardBonusColors(nextAnimation, nextBonusColors);
  if (musicLayer && mutation !== 'restore' && typeof musicTimelineValidator === 'function'
      && musicTimelineValidator({ before: animationSession.animation, after: nextAnimation, operation: mutation,
        rewardActive: Boolean(lease?.enabled && lease.entitled) }) === false) return false;
  return true;
}
function guardDrawDocumentTransition(beforeDocument, nextDocument, { lease = drawOperationLease || drawRewardPolicy.capture('draw'), target = drawRewardTarget(), mutation = 'edit' } = {}) {
  const animation = animationSession.animation;
  if (editingNormalLayer()) {
    if (nextDocument.palette.length !== NORMAL_MAP_PALETTE.length || nextDocument.palette.some((color, index) => color !== NORMAL_MAP_PALETTE[index])) { toast('ノーマルマップでは方向パレットを使ってください。'); return false; }
    const next = writeAnimationCel(animation, animationSession.frameId, animationSession.layerId, { width: nextDocument.width, height: nextDocument.height, pixels: Uint8Array.from(nextDocument.pixels, value => value + 1) });
    return guardDrawTransition(next, { lease, target, mutation });
  }
  const bonusColors = drawRewardBonusOwnership(animation, beforeDocument);
  const before = drawRewardStats(animation, beforeDocument, bonusColors);
  const after = drawRewardStats(animation, nextDocument, lease?.enabled && !lease.entitled ? bonusColors : null);
  const result = drawRewardPolicy.validate(before, after, { lease, target, mutation });
  if (!result.allowed) { toast(result.reason); return false; }
  let nextAnimation = animation;
  if (animation.palette.length !== nextDocument.palette.length || animation.palette.some((color, index) => color !== nextDocument.palette[index]))
    nextAnimation = setAnimationPalette(nextAnimation, nextDocument.palette);
  nextAnimation = writeAnimationCel(nextAnimation, animationSession.frameId, animationSession.layerId, {
    width: nextDocument.width, height: nextDocument.height, pixels: Uint8Array.from(nextDocument.pixels, value => value + 1)
  });
  if (lease?.enabled && !lease.entitled && !protectedDrawContentEqual(animation, nextAnimation)) {
    toast('この操作では対応範囲外のレイヤー・コマを変更できません。作品データは保持されています。'); return false;
  }
  if (lease?.enabled && !lease.entitled && !bonusDrawColorContentEqual(animation, nextAnimation, bonusColors)) {
    toast('色数の上限（64色）を超える画素変更はできません。作品データは保持されています。'); return false;
  }
  if (musicLayer && typeof musicTimelineValidator === 'function'
      && musicTimelineValidator({ before: animation, after: nextAnimation, operation: mutation,
        rewardActive: Boolean(lease?.enabled && lease.entitled) }) === false) return false;
  const nextBonusColors = lease?.enabled && lease.entitled
    ? getDrawBonusColorKeys(nextAnimation.palette, [...getAnimationUsedColorIndices(nextAnimation)].filter(index => index >= 0), drawRewardPolicy.limits.colors)
    : bonusColors;
  setAnimationDrawRewardBonusColors(nextAnimation, nextBonusColors);
  return true;
}
function captureDrawOperation({ request = false } = {}) {
  drawOperationLease = drawRewardPolicy.capture('draw', { request });
  return drawOperationLease;
}
function setDrawRewardNotice() { /* Legacy callers retain a no-op compatibility hook. */ }
if (musicLayer) documentData = animationSession.select(animationSession.frameId, animationSession.animation.layers.findLast(layer => layer.role !== 'music' && layer.role !== 'normal').id);
let lastArtLayerId = animationSession.layerId;
let musicReadOnlyReason = '';
let outputPreferences = { ...DEFAULT_MUSIC_OUTPUT_PREFERENCES };
let normalMapSettings = normalizeNormalMapSettings();
function applyNormalMapSettings(value, { persist = true, repaint = true } = {}) {
  const next = normalizeNormalMapSettings(value);
  const changed = JSON.stringify(next) !== JSON.stringify(normalMapSettings);
  normalMapSettings = next;
  animationSession.setNormalOverlayOpacity(next.overlayOpacity);
  if (persist && changed) pxdBridge?.markDirty();
  if (repaint && changed) paint();
  return { ...normalMapSettings };
}
// Every creation mode edits this one immutable timeline and history.
const editorListeners = new Set(), projectHooks = new Set();
let currentOpenedProject = null, projectSettingsRequest = null, creationNavigationRequest = null, musicSettingsPlanner = null;
let musicTimelineValidator = null;
let notifiedAnimation = null;
let drawAgentRevision = 0;
let drawAgentOpenCounter = 0;
const drawAgentToken = () => globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
let drawAgentOpenEpoch = drawAgentToken();
let drawAgentObservedAnimation = animationSession.animation;
let drawAgentObservedFrameId = animationSession.frameId;
let drawAgentObservedLayerId = animationSession.layerId;
let drawAgentOperationPending = false;
let drawAgentObservedPreferences = null;
function drawAgentPreferencesKey() { return JSON.stringify([normalMapSettings, zoom, panX, panY, showGrid, onion]); }
function advanceDrawAgentOpenEpoch() {
  drawAgentOpenCounter += 1;
  drawAgentOpenEpoch = `${drawAgentOpenCounter}-${drawAgentToken()}`;
}
function syncDrawAgentRevision() {
  const preferences = drawAgentPreferencesKey();
  if (drawAgentObservedPreferences === null) drawAgentObservedPreferences = preferences;
  if (drawAgentObservedAnimation !== animationSession.animation
      || drawAgentObservedFrameId !== animationSession.frameId
      || drawAgentObservedLayerId !== animationSession.layerId || preferences !== drawAgentObservedPreferences) {
    drawAgentRevision += 1;
    drawAgentObservedAnimation = animationSession.animation;
    drawAgentObservedFrameId = animationSession.frameId;
    drawAgentObservedLayerId = animationSession.layerId;
    drawAgentObservedPreferences = preferences;
  }
}
function notifyEditorChange() {
  syncDrawAgentRevision();
  if (!editorListeners.size || notifiedAnimation === animationSession.animation) return;
  notifiedAnimation = animationSession.animation;
  for (const listener of editorListeners) listener();
}
const trackDrawStart = createToolStartTracker('draw');
let selection = null, selectionDrag = null, strokeWasSaved = false;
let selectionTransform = null, selectionPreview = null, selectionPanel = null, selectionError = '', selectionRewardLease = null;
let featureSession = null, featurePreviewAnimation = null, featureInertSnapshot = null;
let spriteScalePanel = null, spriteScaling = false, brushSettingsPanel = null;
let selectionRenderRequest = 0;
let selectionMaskCache = null, selectionMaskOwner = null;
let preparedSelectionCommit = null;
let cameraOpening = false, cameraGeneration = 0, cameraUnlock = null, cameraFailureNotice = null;
const colorActivationBusy = new WeakSet();
// Capture held input before the panel dismissal handler releases it.
scope.listen(document, 'pointerdown', event => {
  const swatch = event.target.closest?.('.draw-color[data-color-index]');
  if (!swatch) return;
  colorActivationBusy.delete(swatch);
  if (strokeBinding || document.querySelector('#draw-virtual-controls button[aria-pressed="true"]')) colorActivationBusy.add(swatch);
}, { capture: true });
const selectionClipboard = createDrawSelectionClipboard(), selectionViewStates = new WeakMap();
const resizeViewStates = new WeakMap();
function resizeViewState() { return { mirrorOrigin: { ...mirrorOrigin }, selection: selection && { ...selection }, zoom, panX, panY, cursor: virtualCursor?.canvasPosition() }; }
function translatedResizeView(width, height) {
  return resizeDrawView(resizeViewState(), documentData.width, documentData.height, width, height);
}
// Register dismissal before any panel or viewport pointer-capture handlers.
const panelDismissals = mountDrawPanelDismissals({ scope, root: $('#main'), cancelInput: cancelDrawingInput,
  closeFloating: () => { closeColorEditor(); animationControls?.close?.(); editorUi.closePanels(); },
  hasFloating: () => Boolean(colorEdit || animationControls?.hasOpenPanels) });
const selectionControls = mountDrawSelectionOverlay({ scope, board: $('.draw-board'), canvas, getFrame: selectionFrame });
const TOOL_CAPTIONS = { pen: 'ペン', eraser: '消しゴム', fill: '塗る', line: '直線', rectangle: '四角', 'rectangle-fill': '四角塗り', ellipse: '楕円', 'ellipse-fill': '楕円塗り', spray: 'スプレー', select: '範囲選択', picker: 'スポイト' };
const TOOL_NAMES = { pen: 'ペン', eraser: '消しゴム', fill: '塗りつぶし', line: '直線', rectangle: '四角形', 'rectangle-fill': '四角塗り', ellipse: '楕円', 'ellipse-fill': '楕円塗り', spray: 'スプレー', select: '範囲選択', picker: 'スポイト' };
const SHAPE_TOOLS = new Set(['line', 'rectangle', 'rectangle-fill', 'ellipse', 'ellipse-fill']);
let lastOtherTool = 'fill';
let playing = false, onion = false, playbackFrame = null, playbackStarted = 0, playbackOffset = 0, playbackRequest = 0;
const onionCanvas = document.createElement('canvas'); onionCanvas.className = 'draw-onion'; onionCanvas.setAttribute('aria-hidden', 'true'); onionCanvas.style.cssText = 'position:absolute;pointer-events:none;image-rendering:pixelated;z-index:1'; $('.draw-board').append(onionCanvas); onionCanvas.hidden = true;
// Only the newest open/import may replace the picture; the version an edit started from guards saves.
const loadGate = createLatestGate(); let baseRevisionId = null;
const TIMELAPSE_FPS = 12;
let timelapse = createDrawTimelapse();
let store;
let pxdBridge = null; let pxdImageRole = 'main'; let loadingLegacy = false; let readOnlyImage = null;
const activePointers = new Map(); let pinchStart = null; let zoom = 1; let panX = 0; let panY = 0;
// Keep the transform that produced the current DOMRect so pending viewport
// state can be clamped against precise, fractional layout dimensions.
let renderedZoom = 1, renderedPanX = 0, renderedPanY = 0;
let drawAdapter = null;
try { drawAdapter = createIndexedDbDraftAdapter(); store = createLocalDraftStore(drawAdapter); } catch (error) { status.textContent = `端末内保存を使えません：${error.message}`; saveButton.disabled = true; }

function getLastDraftId() { try { return globalThis.localStorage?.getItem(LAST_DRAFT_KEY) || null; } catch { return null; } }
function setLastDraftId(value) { try { globalThis.localStorage?.setItem(LAST_DRAFT_KEY, value); return true; } catch { return false; } }
function setCanvasDimensions() {
  if (readOnlyImage) {
    pixelSurface.resize(readOnlyImage.width, readOnlyImage.height); canvas.style.aspectRatio = `${readOnlyImage.width} / ${readOnlyImage.height}`; canvasPrepared = true;
    canvas.style.setProperty('--draw-aspect', `${readOnlyImage.width} / ${readOnlyImage.height}`);
    canvas.setAttribute('aria-label', `${readOnlyImage.width}×${readOnlyImage.height}の原本。表示と保存ができます。`);
    $('.draw-grid').hidden = true; $('.draw-cursor').hidden = true; requestAnimationFrame(() => syncSizeButtons(true));
    viewportOverlays.render({ readOnly: true });
    $('#draw-size-label').textContent = `${readOnlyImage.width}×${readOnlyImage.height}px`; return;
  }
  pixelSurface.resize(documentData.width, documentData.height);
  $('.draw-grid').hidden = false;
  requestAnimationFrame(() => { placeOverlays(); syncSizeButtons(); showCurrentColor(); });
  canvas.style.aspectRatio = `${documentData.width} / ${documentData.height}`;
  canvas.style.setProperty('--draw-aspect', `${documentData.width} / ${documentData.height}`);
  canvasPrepared = true;
  $('#draw-size-label').textContent = `${documentData.width}×${documentData.height}px`;
  canvas.setAttribute('aria-label', `${documentData.width}×${documentData.height}の透明なキャンバス。色を選んで描きます。`);
}
function drawingInputBusy() { return Boolean(spriteScaling || drawing || pendingTap || activePointers.size || virtualCursor?.pressed || virtualCursor?.moving); }
function cancelCamera() {
  cameraGeneration++;
  cameraOpening = false;
  cameraUnlock?.(); cameraUnlock = null;
}
function cameraStatus(message) {
  if (scope.disposed) return;
  if (!cameraOpening) cameraFailureNotice = { message, until: performance.now() + 2600 };
  toast(message);
}
// Snapshot the complete work before navigation; no camera data enters the editor yet.
function freezeCameraEditor() {
  const nodes = [$('#main'), document.querySelector('body > .site-header')].filter(Boolean);
  const previous = nodes.map(node => node.inert);
  nodes.forEach(node => { node.inert = true; });
  cameraUnlock = () => { nodes.forEach((node, index) => { node.inert = previous[index]; }); };
}
async function restoreCameraReturn(record) {
  const decode = handoffApi.decodeDrawCameraAnimation;
  if (record.history?.timeline) {
    const state = record.history;
    animationSession.restore({ timeline: { current: decode(state.timeline.current), past: state.timeline.past.map(decode), future: state.timeline.future.map(decode) }, selections: state.selections });
  } else animationSession.load(record.animation, { frameId: record.frameId, layerId: record.layerId });
  readOnlyImage = null;
  pxdImageRole = record.view?.editor?.imageRole || 'main';
  restoreDrawEditorState({ ...record.view?.editor, frameId: record.frameId, layerId: record.layerId });
  source = record.view?.source || source; activeDraftId = record.view?.activeDraftId ?? null; baseRevisionId = record.view?.baseRevisionId ?? null;
  saved = record.view?.saved === true; lastInputSide = record.view?.lastInputSide === 'right' ? 'right' : 'left';
  selection = record.view?.selection ? { ...record.view.selection, ...(record.view.selection.mask ? { mask: Uint8Array.from(record.view.selection.mask) } : {}) } : null;
  selectionMaskOwner = null; selectionMaskCache = null;
  if (record.mask) { selectionMaskCache = new Uint8Array(record.mask); selectionMaskOwner = selection; }
  if (selection) selectionViewStates.set(animationSession.animation, { ...selection });
  if (record.view?.clipboard) { const clip = record.view.clipboard; selectionClipboard.set({ ...clip, indices: Uint8Array.from(clip.indices), ...(clip.mask ? { mask: Uint8Array.from(clip.mask) } : {}) }); }
  if (record.history?.timelapse) timelapse.restore(record.history.timelapse.map(event => ({ ...event, data: decodeCameraBytes(event.data), ...(event.indices ? { indices: Uint32Array.from(event.indices) } : {}) })));
  if (record.indices) {
    const lease = drawRewardPolicy.capture('draw');
    const { prepareCameraTarget, replaceCameraPixels } = await import('./draw-camera-core.mjs?rev=20261116-normal-release-2');
    const target = prepareCameraTarget(documentData, record.mask, record.allowedIndices);
    const next = replaceCameraPixels(documentData, target, record.indices);
    const before = animationSession.animation;
    if (guardDrawDocumentTransition(documentData, next, { lease })) {
      const prepared = animationSession.prepareDocument(next);
      preparedSelectionCommit = prepared;
      const previousLease = drawOperationLease; drawOperationLease = lease;
      let changed;
      try { changed = history.commit(next); } finally { preparedSelectionCommit = null; drawOperationLease = previousLease; }
      if (!changed && !lastHistoryCommitRejected) {
      // A shutter press is one animation-history transaction even for identical pixels.
        prepared();
        if (selection) { selectionViewStates.set(before, { ...selection }); selectionViewStates.set(animationSession.animation, { ...selection }); }
        animationControls?.refresh(); pxdBridge?.markDirty();
      }
      if (changed || !lastHistoryCommitRejected) saved = false;
    } else {
      toast('撮影画像は色の上限を超えるため反映できませんでした。元の作品は保持されています。');
    }
  }
  canvasPrepared = false; renderPalette(); setCanvasDimensions(); paint(); updateCanvasView(); placeSelection(); syncDrawingSettings(); animationControls?.refresh();
  virtualCursor?.setCanvasPosition(record.view?.cursor);
  handoffApi.consumeDrawCameraRequest(record);
  const current = pxdBridge.currentProject;
  const query = current && pxdBridge.persisted ? `?${new URLSearchParams({ pxd: current.projectId, pxdRevision: current.revisionId })}` : '';
  window.history.replaceState(null, '', `/draw/${query}${location.hash}`);
  toast(record.indices ? '撮影を反映しました。1回戻すと撮影前に戻ります。' : '撮影を取消し、元の作品を戻しました。');
}
scope.listen(document, 'keydown', event => {
  if (!cameraOpening) return;
  if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); cancelCamera(); paint(); toast('カメラを取消しました。'); }
}, { capture: true });
scope.listen(window, 'pagehide', cancelCamera);
scope.listen(document, 'visibilitychange', () => { if (document.hidden) cancelCamera(); });
function updateControls() {
  const busy = drawingInputBusy() || Boolean(featureSession);
  $('#draw-undo').disabled = busy || !selectionTransform && !(animationSession.canUndo); $('#draw-redo').disabled = busy || Boolean(selectionTransform) || !(animationSession.canRedo);
  $('#draw-undo').setAttribute('aria-disabled', String($('#draw-undo').disabled)); $('#draw-redo').setAttribute('aria-disabled', String($('#draw-redo').disabled));
  status.textContent = cameraFailureNotice && performance.now() < cameraFailureNotice.until ? cameraFailureNotice.message : saved ? '保存しました。' : '編集中です。保存すると端末に残ります。';
  syncPlaybackControl();
  selectionPanel?.sync();
  spriteScalePanel?.sync();
  brushSettingsPanel?.sync();
}
function syncPlaybackControl() {
  const button = $('#draw-animation-play'), badge = $('#draw-playback-position');
  if (cameraOpening) return;
  // The result view temporarily owns this control as its return action.
  if (button.hasAttribute('data-tool-result-return')) return;
  const frames = animationSession.animation.frames;
  button.disabled = Boolean(readOnlyImage || featureSession) || frames.length < 2;
  button.setAttribute('aria-pressed', String(playing));
  const label = playing ? 'アニメーションを停止' : frames.length < 2 ? '2コマ以上でアニメーションを再生できます' : 'アニメーションを再生';
  button.setAttribute('aria-label', label); button.title = label;
  const caption = button.querySelector('.draw-button-label');
  if (caption) caption.textContent = playing ? '停止' : '再生';
  badge.hidden = !playing;
  if (playing) badge.textContent = `▶ ${frames.findIndex(frame => frame.id === playbackFrame) + 1} / ${frames.length}`;
  animationControls?.showPlaybackFrame?.(playing ? playbackFrame : null);
}
function composeDisplayFrame(animation, frameId) {
  return cachedAnimationFrame(animation, `display:${frameId}`, () =>
    animationNeedsRgba(animation) ? composeAnimationFrameRgba(animation, frameId) : composeAnimationFrame(animation, frameId));
}
function paint(changed = null) {
  if (readOnlyImage) { setCanvasDimensions(); canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(readOnlyImage.rgba), readOnlyImage.width, readOnlyImage.height), 0, 0); paintOnion(readOnlyImage); updateControls(); return; }
  if (!canvasPrepared || canvas.width !== documentData.width || canvas.height !== documentData.height) setCanvasDimensions();
  if (selectionTransform) changed = null;
  const displayFrameId = playbackFrame || animationSession.frameId;
  let display = playing ? (editingNormalLayer()
    ? cachedAnimationFrame(animationSession.animation, `normal-display:${displayFrameId}:${animationSession.layerId}:${normalMapSettings.overlayOpacity}`, () => animationSession.previewFrame(displayFrameId))
    : composeDisplayFrame(animationSession.animation, displayFrameId))
    : featurePreviewAnimation ? composeDisplayFrame(featurePreviewAnimation, animationSession.frameId)
      : animationSession.composite(selectionPreview || documentData, changed);
  if (!editingNormalLayer() && normalMapSettings.previewLighting && !readOnlyImage && !featurePreviewAnimation) {
    const normalLayer = animationSession.animation.layers.find(layer => layer.role === 'normal');
    display = normalLightingCache.render(animationSession.animation, displayFrameId, normalLayer, display, {
      azimuth: normalMapSettings.azimuth, elevation: normalMapSettings.elevation, ambient: normalMapSettings.ambient,
      intensity: normalMapSettings.intensity, lightColor: normalMapSettings.lightColor, specular: normalMapSettings.specular,
      roughness: normalMapSettings.roughness, shadeUnpainted: normalMapSettings.shadeUnpainted
    }, playing ? null : changed);
  } else if (!normalMapSettings.previewLighting) normalLightingCache.clear();
  if (display.rgba) pixelSurface.paintRgba(display.rgba, playing ? null : changed); else pixelSurface.paint(display.pixels, display.palette, playing ? null : changed);
  paintOnion(display, changed);
  if (musicLayer && $('#draw-output')?.open) outputPreviewBatch.schedule();
  updateControls(); setDrawRewardNotice();
  notifyEditorChange();
}
// Live brush pixels are applied immediately; expensive composite and UI work
// is shown at most once per animation frame, not once per coalesced sample.
const strokePaintScheduler = createStrokePaintScheduler({
  requestFrame: callback => scope.frame(callback),
  cancelFrame: id => scope.cancelFrame(id),
  paint: changed => paint(changed),
});
scope.add(() => strokePaintScheduler.dispose());
function installAnimationDocument(doc, { preserveTimelapse = false } = {}) {
  const retainedTimelapse = preserveTimelapse ? timelapse.snapshot() : null;
  cancelCamera();
  const changedSize = documentData.width !== doc.width || documentData.height !== doc.height;
  const view = changedSize ? resizeViewStates.get(animationSession.animation) || translatedResizeView(doc.width, doc.height) : null;
  clearSelection();
  documentData = doc; history = recordedHistory(createDrawHistory(documentData)); saved = false;
  if (retainedTimelapse?.length) timelapse.restore(retainedTimelapse);
  const activeLayer = animationSession.animation.layers.find(layer => layer.id === animationSession.layerId);
  if (activeLayer && activeLayer.role !== 'music' && activeLayer.role !== 'normal') lastArtLayerId = activeLayer.id;
  const selectionState = selectionViewStates.get(animationSession.animation);
  if (selectionState) selection = { ...selectionState };
  if (view) { mirrorOrigin = { ...view.mirrorOrigin }; selection = view.selection && { ...view.selection }; zoom = view.zoom; panX = view.panX; panY = view.panY; }
  syncPaletteDomain();
  selectedColor = Math.min(selectedColor, doc.palette.length - 1); canvasPrepared = false;
  renderPalette(); showCurrentColor(); paint(); syncDrawingSettings(); placeSelection(); animationControls?.refresh(); updateOutputPreview();
  if (view) { updateCanvasView(); placeSelection(); requestAnimationFrame(() => { if (!scope.disposed) virtualCursor?.setCanvasPosition(view.cursor); }); }
  drawOperationLease = null; setDrawRewardNotice();
}
function stopAnimation() {
  const wasPlaying = playing;
  playing = false; playbackFrame = null; cancelAnimationFrame(playbackRequest); playbackRequest = 0;
  animationControls?.refresh();
  syncPlaybackControl();
  syncDrawingSettings();
  // Visibility changes and mode suspension also stop playback. Restore the
  // selected cel and its onion guides instead of leaving the last played cel.
  if (wasPlaying) paint();
}
function toggleAnimation() {
  if (selectionTransform) { toast('✓で確定、×で取消してから再生できます。'); return; }
  cancelSel…45543 tokens truncated…n();
  activeTimelapseJob?.controller.abort();
  animationExportController?.abort();
  clearToastTimer();
  virtualCursor?.release(true); stopAnimation(); animationControls?.dispose(); if (drawing) endStroke(); clearSelection();
  activePointers.clear(); pendingTap = null; pendingTapPointerId = null; pendingTapMode = null; pendingTapScreenOrigin = null; pendingTapClearOutside = false; drawingPointerId = null; pinchStart = null; panDrag = null; fingerTap = null;
  strokeStartPixels = null; drawing = false; previousPoint = null;
  canvas.classList.remove('is-grab', 'is-panning');
  closeColorEditor();
  editorUi.dispose?.();
  resultView.dispose?.();
  interactionEffects.clear();
}
function clearToastTimer() { clearTimeout(toastTimer); }
scope.add(disposeDrawMode);
const desktopUi = mountDrawDesktopUi({ scope, root: $('#main'), drawShortcuts, animationControls, assignDrawInput, cancelInput: cancelDrawingInput, onLayout: updateCanvasView });
await pxdBridge.ready;
if (returnedCamera) {
  cameraOpening = true; freezeCameraEditor();
  try { await restoreCameraReturn(returnedCamera); returnedCamera = null; }
  finally { cancelCamera(); paint(); }
}
scope.listen(window, 'pageshow', async event => {
  if (!event.persisted || !handoffApi || scope.disposed) return;
  cancelCamera(); cameraNavigationResume?.(); cameraNavigationResume = null;
  const record = handoffApi.takeDrawCameraReturn({ search: location.search, consume: false });
  if (record) {
    cameraOpening = true; freezeCameraEditor();
    try { await restoreCameraReturn(record); } catch (error) { cameraStatus(`作品を戻せませんでした：${error.message}`); }
    finally { cancelCamera(); paint(); }
  }
});
if (document.activeElement === document.body) canvas.focus({ preventScroll: true });
async function chooseProjectRole(project, roles) {
  if (!canShowProjectChoice()) throw new Error('画像の選択を取り消しました。作品は保持しています。');
  const dialog = document.createElement('dialog'); dialog.className = 'project-sheet'; dialog.id = 'creation-project-role';
  const title = document.createElement('h2'); title.textContent = '共有して編集する画像を選ぶ';
  const note = document.createElement('p'); note.textContent = 'このPXDには別々の画像があります。選んだ画像を全モードで編集します。他の画像は元PXDのバックアップと保存版に保持します。'; dialog.append(title, note);
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = role => { if (settled) return; settled = true; dialog.close(); dialog.remove(); role ? resolve(role) : reject(new Error('画像の選択を取り消しました。作品は保持しています。')); };
    scope.add(() => finish(null));
    if (scope.disposed) return;
    for (const role of roles) { const button = document.createElement('button'); button.type = 'button'; const label = ({ main: '共通画像', audio: '音楽の画像', draw: '描画の画像' })[role] || role; decorateDialogAction(button, role === 'audio' ? 'audio' : role === 'draw' ? 'draw' : 'image', label); button.dataset.imageRole = role; button.addEventListener('click', () => finish(role)); dialog.append(button); }
    const cancel = document.createElement('button'); decorateDialogAction(cancel, 'cancel', '取消'); cancel.addEventListener('click', () => finish(null)); dialog.append(cancel);
    dialog.addEventListener('close', () => finish(null));
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(null); }); document.body.append(dialog); dialog.showModal();
  });
}
function settingsPlan(settings) {
  if (readOnlyImage) throw new Error('この原本は共有編集の対応範囲外です。原本とPXDは保持しています。');
  const plan = planSharedProjectSettings(animationSession.animation, settings);
  if (!musicLayer || !musicSettingsPlanner) return plan;
  const extra = musicSettingsPlanner(settings, animationSession.animation, plan);
  if (!extra?.summary) return plan;
  const cropped = Number(extra.summary.croppedPixels || 0);
  return { ...plan, summary: { ...plan.summary, ...extra.summary, croppedPixels: plan.summary.croppedPixels + (Number.isFinite(cropped) ? cropped : 0) } };
}
function openAudioTimbre(index = selectedColor, sourceTrigger = null) {
  if (!audioTimbreApi || !drawAudioTimbrePanel?.isEnabled) return false;
  if (selectionTransform) { toast('✓で確定、×で取消してから音色を設定できます。'); return false; }
  if (colorEdit) { toast('色の調整を終えてから音色を設定できます。'); return false; }
  const playableColor = colorIndex => {
    const color = documentData.palette[colorIndex];
    return Number.isInteger(colorIndex) && colorIndex >= 0 && Boolean(color)
      && !(String(color).length === 9 && String(color).endsWith('00'));
  };
  let target = playableColor(index) ? index : null;
  if (target === null) {
    // The shared palette drives both artwork and the reserved music cels.
    // Include all cels so the fallback can target an actual active music color.
    const used = getAnimationUsedColorIndices(animationSession.animation);
    target = [...used].filter(playableColor).sort((a, b) => a - b)
      .find(colorIndex => !audioTimbreApi.getAssignment?.(colorIndex, documentData.palette[colorIndex])
        && !audioTimbreApi.isReadOnly?.(colorIndex)) ?? null;
  }
  if (target === null) { toast('音色を設定できる使用中の色がありません。'); return false; }
  if (audioTimbreApi.isReadOnly?.(target) && !playableColor(index)) {
    toast('この作品の音色は表示専用です。'); return false;
  }

  const isVisible = node => Boolean(node?.isConnected && !node.hidden && node.getClientRects().length);
  const focusReturn = isVisible(sourceTrigger) ? sourceTrigger
    : isVisible(document.activeElement) ? document.activeElement : document.querySelector('#draw-music-play');
  colorEditorReturnFocus = focusReturn?.isConnected ? focusReturn : null;
  selectionPanel?.hide(); editorUi.closePanels();
  if (colorPanel.isOpen) colorPanel.close();
  if (target !== selectedColor) {
    selectedColor = target;
    chooseColor(target, document.querySelector(`.draw-color[data-color-index="${target}"]`));
  }
  const color = documentData.palette[target];
  colorPanel.open({ color, resetColor: target < DRAW_PALETTE.length ? DRAW_PALETTE[target] : null });
  colorPanel.setView('sound');
  requestAnimationFrame(() => {
    if (!scope.disposed && colorPanel.isOpen && colorPanel.activeView === 'sound')
      colorPanel.element.querySelector('#datp-candidate-list [data-instrument]')?.focus({ preventScroll: true });
  });
  return true;
}
function drawAgentIsBusy({ includePending = true } = {}) {
  return Boolean(readOnlyImage || pxdBridge?.busy || (includePending && drawAgentOperationPending) || featureSession
    || selectionTransform || spriteScaling || colorEdit || cameraOpening || playing || drawingInputBusy()
    || $('#draw-output')?.open);
}
function drawAgentHasUncommittedDraft() {
  return Boolean(featureSession || selectionTransform || spriteScaling || colorEdit || cameraOpening || drawingInputBusy());
}
function drawAgentProjectBinding() {
  const projectId = pxdBridge?.currentProject?.projectId || `unsaved:${drawAgentOpenEpoch}`;
  return { projectId, openEpoch: drawAgentOpenEpoch };
}
function getDrawAgentState({ frameId = animationSession.frameId, layerId = animationSession.layerId, includePixels, region } = {}) {
  syncDrawAgentRevision();
  const animation = animationSession.animation;
  if (!animation.frames.some(item => item.id === frameId)) throw new TypeError('Requested frame does not exist');
  if (!animation.layers.some(item => item.id === layerId)) throw new TypeError('Requested layer does not exist');
  if (includePixels === undefined) includePixels = Boolean(region) || animation.width * animation.height <= 65536;
  if (typeof includePixels !== 'boolean') throw new TypeError('includePixels must be boolean');
  if (region !== undefined && (!region || typeof region !== 'object' || Array.isArray(region)
      || Object.keys(region).some(key => !['x', 'y', 'width', 'height'].includes(key))
      || !['x', 'y', 'width', 'height'].every(key => Number.isSafeInteger(region[key]))
      || region.x < 0 || region.y < 0 || region.width < 1 || region.height < 1
      || region.x + region.width > animation.width || region.y + region.height > animation.height)) throw new RangeError('Requested region is outside the canvas');
  if (includePixels && (region ? region.width * region.height : animation.width * animation.height) > 65536) throw new RangeError('Read at most 65536 pixels using region, or set includePixels:false');
  const cel = { frameId, layerId, palette: [...(animation.layers.find(item => item.id === layerId)?.role === 'normal' ? NORMAL_MAP_PALETTE : animation.palette)] };
  if (region) cel.region = { ...region };
  if (includePixels) {
    const celDocument = getAnimationCelDocument(animation, frameId, layerId);
    if (region) {
      cel.pixels = [];
      for (let y = region.y; y < region.y + region.height; y += 1) {
        for (let x = region.x; x < region.x + region.width; x += 1) cel.pixels.push(Number(celDocument.pixels[y * animation.width + x]));
      }
    } else cel.pixels = Array.from(celDocument.pixels, value => Number(value));
  }
  const persistedRevisionId = pxdBridge?.persistedProject?.revisionId || null;
  const workspaceSaved = Boolean(pxdBridge?.persisted && !pxdBridge?.dirty && !drawAgentHasUncommittedDraft());
  return {
    revision: drawAgentRevision,
    capabilities: { fastEdits: true, maxBatchOperations: 32, maxPixelBatch: 512, maxStrokePoints: 1024, maxCommandBytes: 32768, maxReadPixels: 65536 },
    projectBinding: drawAgentProjectBinding(),
    projectPersisted: Boolean(pxdBridge?.persisted),
    savedRevisionId: persistedRevisionId,
    saved: workspaceSaved,
    dirty: Boolean(!workspaceSaved || pxdBridge?.dirty || drawAgentHasUncommittedDraft()),
    busy: drawAgentIsBusy(),
    width: animation.width,
    height: animation.height,
    palette: [...animation.palette],
    active: { frameId: animationSession.frameId, layerId: animationSession.layerId },
    frames: animation.frames.map(item => ({ id: item.id, durationMs: item.durationMs })),
    layers: animation.layers.map(item => ({ id: item.id, name: item.name, visible: item.visible, locked: item.locked,
      opacity: item.opacity ?? 1, role: item.role || 'art' })),
    cel,
    view: { zoom, panX, panY, showGrid, onion },
    normalSettings: { ...normalMapSettings },
    canUndo: Boolean(animationSession.canUndo),
    canRedo: Boolean(animationSession.canRedo),
  };
}
function drawAgentEnsureAuthorized(isAuthorized, expectedBinding, { allowProjectIdChange = false } = {}) {
  if (scope.disposed || !isActive() || (typeof isAuthorized === 'function' && isAuthorized() !== true)) {
    const error = new Error('The Draw agent session is no longer authorized'); error.code = 'DRAW_AGENT_SESSION_CLOSED'; throw error;
  }
  const current = drawAgentProjectBinding();
  if ((!allowProjectIdChange && current.projectId !== expectedBinding.projectId) || current.openEpoch !== expectedBinding.openEpoch) {
    const error = new Error('The open Draw project changed'); error.code = 'DRAW_AGENT_STALE_PROJECT'; throw error;
  }
}
function drawAgentCommitAnimation(next, selection = null, target = {}) {
  const lease = drawRewardPolicy.capture('draw');
  if (!guardDrawTransition(next, { lease, target: drawRewardTarget(next, target.frameId || animationSession.frameId,
    target.layerId || animationSession.layerId, target.colorIndex ?? selectedColor), mutation: 'edit' })) {
    const error = new Error('Draw rejected this change under its current editing limits'); error.code = 'DRAW_AGENT_CHANGE_REJECTED'; throw error;
  }
  const chosen = selection || { frameId: animationSession.frameId, layerId: animationSession.layerId };
  const doc = animationSession.apply(next, chosen);
  pxdBridge?.markDirty();
  installAnimationDocument(doc);
  return true;
}
async function executeDrawAgentOperation(envelope, { isAuthorized } = {}) {
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) throw new TypeError('Operation envelope is invalid');
  if (isAuthorized !== undefined && typeof isAuthorized !== 'function') throw new TypeError('isAuthorized must be a function');
  for (const key of Object.keys(envelope)) if (!['expectedRevision', 'projectBinding', 'operation', 'responseMode'].includes(key)) throw new TypeError(`Unsupported operation envelope field: ${key}`);
  const responseMode = envelope.responseMode ?? 'full';
  if (!['full', 'summary'].includes(responseMode)) throw new TypeError('responseMode must be full or summary');
  const precondition = { expectedRevision: envelope.expectedRevision, projectBinding: normalizeDrawAgentBinding(envelope.projectBinding) };
  const current = getDrawAgentState({ includePixels: false });
  assertDrawAgentPrecondition(precondition, current);
  drawAgentEnsureAuthorized(isAuthorized, current.projectBinding);
  if (drawAgentIsBusy()) { const error = new Error('Draw is busy; finish the current edit or preview first'); error.code = 'DRAW_AGENT_BUSY'; throw error; }
  drawAgentOperationPending = true;
  const beforeAnimation = animationSession.animation;
  const beforeFrameId = animationSession.frameId, beforeLayerId = animationSession.layerId;
  const beforePersistedRevisionId = current.savedRevisionId;
  const beforePreferencesKey = drawAgentPreferencesKey();
  let persistenceCompleted = false, completedSavedRevisionId = null;
  try {
    const ensureFresh = () => {
      drawAgentEnsureAuthorized(isAuthorized, current.projectBinding);
      assertDrawAgentPrecondition(precondition, getDrawAgentState({ includePixels: false }));
      if (drawAgentIsBusy({ includePending: false })) { const error = new Error('Draw became busy'); error.code = 'DRAW_AGENT_BUSY'; throw error; }
    };
    const operation = envelope.operation;
    if (!operation || typeof operation !== 'object' || Array.isArray(operation)) throw new TypeError('operation is invalid');
    const shouldSave = operation.type === 'save' || operation.type === 'batch' && operation.save === true;
    if (shouldSave) {
      if (!pxdBridge?.save) throw new Error('The browser-local project workspace is unavailable');
      await pxdBridge.assertCanSave?.();
      ensureFresh();
    }
    let result = { changed: false };
    if (['undo', 'redo', 'save'].includes(operation.type)) {
      normalizeDrawAgentOperation(operation);
      ensureFresh();
      if (operation.type !== 'save') {
        const available = operation.type === 'undo' ? animationSession.canUndo : animationSession.canRedo;
        if (!available) throw new Error(operation.type === 'undo' ? 'There is no Draw edit to undo' : 'There is no Draw edit to redo');
        const changed = operation.type === 'undo' ? undo(true) : redo(true);
        if (!changed) throw new Error(`Draw ${operation.type} was rejected`);
        result.changed = true;
      }
    } else if (operation.type === 'normal.configure' || operation.type === 'view.configure') {
      const preferences = normalizeDrawAgentPreferences(operation);
      ensureFresh();
      const before = drawAgentPreferencesKey();
      if (operation.type === 'normal.configure') applyNormalMapSettings({ ...normalMapSettings, ...preferences });
      else {
        if (preferences.zoom !== undefined) zoom = Math.min(ZOOM_MAX, preferences.zoom);
        if (preferences.panX !== undefined) panX = preferences.panX;
        if (preferences.panY !== undefined) panY = preferences.panY;
        if (preferences.showGrid !== undefined) showGrid = preferences.showGrid;
        if (preferences.onion !== undefined) onion = preferences.onion;
        updateCanvasView(); syncDrawingSettings(); animationControls?.refresh(); paint();
      }
      result.changed = before !== drawAgentPreferencesKey();
    } else {
      const prepared = await prepareDrawAgentPlan(beforeAnimation, { frameId: beforeFrameId, layerId: beforeLayerId }, operation,
        { checkFresh: ensureFresh, prepareExtraOperation: async (...args) => {
          const { prepareDrawAgentExtraOperation } = await import('./draw-agent-extras.mjs?rev=20261117-chat-connect-1');
          return prepareDrawAgentExtraOperation(...args);
        } });
      ensureFresh();
      if (prepared.animation !== beforeAnimation) drawAgentCommitAnimation(prepared.animation, prepared.active);
      else if (prepared.active.frameId !== beforeFrameId || prepared.active.layerId !== beforeLayerId) {
        installAnimationDocument(animationSession.select(prepared.active.frameId, prepared.active.layerId));
      }
      result = prepared.result;
    }
    if (shouldSave) {
      if (!pxdBridge?.save) throw new Error('The browser-local project workspace is unavailable');
      if (readOnlyImage || featureSession || selectionTransform || spriteScaling || colorEdit || cameraOpening || playing || drawingInputBusy()) {
        const error = new Error('Finish the current edit before saving'); error.code = 'DRAW_AGENT_BUSY'; throw error;
      }
      const savedAtRevision = getDrawAgentState({ includePixels: false }).revision;
      drawAgentEnsureAuthorized(isAuthorized, current.projectBinding);
      let project;
      try { project = await pxdBridge.save(); }
      catch (error) {
        if (pxdBridge?.persistedProject?.revisionId !== beforePersistedRevisionId) error.applied = 'unknown';
        throw error;
      }
      persistenceCompleted = true;
      completedSavedRevisionId = project?.revisionId || null;
      try { drawAgentEnsureAuthorized(isAuthorized, current.projectBinding, { allowProjectIdChange: !current.projectPersisted }); }
      catch (error) { error.applied = 'unknown'; error.savedRevisionId = project?.revisionId || null; throw error; }
      let after;
      try { after = getDrawAgentState({ includePixels: responseMode === 'summary' ? false : undefined }); }
      catch (error) { error.applied = 'unknown'; error.savedRevisionId = project?.revisionId || null; throw error; }
      if (after.projectBinding.openEpoch !== current.projectBinding.openEpoch
          || current.projectPersisted && after.projectBinding.projectId !== current.projectBinding.projectId
          || after.projectBinding.projectId !== project.projectId) {
        const error = new Error('The project changed while it was being saved'); error.code = 'DRAW_AGENT_STALE_PROJECT'; error.applied = 'unknown'; error.savedRevisionId = project?.revisionId || null; throw error;
      }
      if (!project?.projectId || !project?.revisionId || !pxdBridge.persisted) throw new Error('The workspace did not confirm a browser-local save');
      if (after.revision === savedAtRevision && !drawAgentHasUncommittedDraft() && !pxdBridge.dirty) {
        saved = true;
        status.textContent = '作品をこのブラウザーに保存しました。';
      }
      return { ...result, revision: after.revision, projectBinding: after.projectBinding, state: { ...after, busy: drawAgentIsBusy({ includePending: false }) },
        savedRevisionId: project.revisionId, savedEditorRevision: after.revision === savedAtRevision && !after.dirty ? savedAtRevision : null,
        dirtyAfter: Boolean(after.dirty || pxdBridge.dirty || after.revision !== savedAtRevision), storage: 'browser_local' };
    }
    const state = getDrawAgentState({ includePixels: responseMode === 'summary' ? false : undefined });
    return { ...result, revision: state.revision, projectBinding: state.projectBinding,
      state: { ...state, busy: drawAgentIsBusy({ includePending: false }) } };
  } catch (error) {
    if (animationSession.animation !== beforeAnimation || animationSession.frameId !== beforeFrameId || animationSession.layerId !== beforeLayerId || drawAgentPreferencesKey() !== beforePreferencesKey) {
      if (error.applied === undefined) error.applied = true;
    }
    if (pxdBridge?.persistedProject?.revisionId !== beforePersistedRevisionId && error.applied === undefined) error.applied = 'unknown';
    if (persistenceCompleted && error.applied === undefined) { error.applied = 'unknown'; error.savedRevisionId = completedSavedRevisionId; }
    throw error;
  } finally { drawAgentOperationPending = false; }
}
return {
  get workspace() { return pxdBridge; }, dispose: disposeDrawMode,
  get bank() { return 'shared'; },
  setMusicMemoryEstimator(callback) {
    if (typeof callback!=='function') throw new TypeError('音楽メモリ計測が不正です。');
    musicMemoryEstimator=callback;return()=>{if(musicMemoryEstimator===callback)musicMemoryEstimator=null;};
  },
  getRetainedMusicBytes() { return retainedMusicBytes(); },
  getCameraMemoryContext() {
    const retained = animationSession.snapshot().timeline;
    return {layerCount:animationSession.animation.layers.filter(layer=>layer.id===animationSession.layerId || layer.visible && (layer.opacity ?? 1)>0).length,retainedArtBytes:estimateRetainedAnimationBytes([...retained.past,retained.current,...retained.future]),retainedMusicBytes:retainedMusicBytes()};
  },
  getTimeline() { return animationSession.animation; },
  getActiveTimeline() { return animationSession.animation; },
  getArtTimeline() { return animationSession.animation; },
  getArtOutputFrame(frameId = animationSession.frameId, options = {}) {
    return composeOutputFrame(animationSession.animation, frameId, { includeMusic: Boolean(options.includeMusic) });
  }, getImageRole() { return musicLayer ? 'main' : pxdImageRole; },
  getRestoreImageRole() { return pxdImageRole; },
  getTimelineHistoryPosition(timeline) {
    const history = animationSession.snapshot().timeline;
    if (history.current === timeline) return 'current';
    if (history.past.includes(timeline)) return 'past';
    if (history.future.includes(timeline)) return 'future';
    return 'missing';
  },
  getEditorState: () => getDrawEditorState(),
  getAgentState: getDrawAgentState,
  executeAgentOperation: executeDrawAgentOperation,
  setAudioTimbreApi(api) { audioTimbreApi = api || null; drawAudioTimbrePanel?.setEnabled(Boolean(audioTimbreApi)); drawAudioTimbrePanel?.setAudioApi(audioTimbreApi); for (const swatch of document.querySelectorAll('#draw-palette [data-color-index]')) renderAudioPaletteIcon(swatch, Number(swatch.dataset.colorIndex), documentData.palette[Number(swatch.dataset.colorIndex)]); },
  refreshAudioTimbrePanel() { for (const swatch of document.querySelectorAll('#draw-palette [data-color-index]')) renderAudioPaletteIcon(swatch, Number(swatch.dataset.colorIndex), documentData.palette[Number(swatch.dataset.colorIndex)]); drawAudioTimbrePanel?.refresh(); },
  openAudioTimbre,
  subscribe(listener) { editorListeners.add(listener); return () => editorListeners.delete(listener); },
  async attachProjectHooks(hooks) {
    await pxdBridge.ready;
    const project = currentOpenedProject || pxdBridge.currentProject || createPxdProject();
    await hooks.onOpen?.(project, animationSession.animation);
    applyOutputPreferences(readMusicOutputPreferences(project), { persist: false });
    projectHooks.add(hooks); return () => projectHooks.delete(hooks);
  },
  setProjectSettingsRequest(callback) { projectSettingsRequest = callback; },
  setCreationNavigation(callback) {
    if (callback != null && (typeof callback !== 'object' || Object.values(callback).some(value => typeof value !== 'function'))) throw new TypeError('制作ナビゲーションの処理が不正です。');
    creationNavigationRequest = callback;
    return () => { if (creationNavigationRequest === callback) creationNavigationRequest = null; };
  },
  setSharedSettingsDismissal(settings) { return scope.add(panelDismissals.registerSharedSettings(settings)); },
  cancelInput() { cancelDrawingInput(); },
  setMusicSettingsPlanner(callback) {
    if (callback != null && typeof callback !== 'function') throw new TypeError('音楽設定プランナーが不正です。');
    musicSettingsPlanner = callback;
    return () => { if (musicSettingsPlanner === callback) musicSettingsPlanner = null; };
  },
  setMusicTimelineValidator(callback) {
    if (callback != null && typeof callback !== 'function') throw new TypeError('音楽タイムライン検証処理が不正です。');
    musicTimelineValidator = callback;
    return () => { if (musicTimelineValidator === callback) musicTimelineValidator = null; };
  },
  snapshotTimeline() { return { session: animationSession.snapshot(), saved, activeDraftId }; },
  restoreTimelineSnapshot(snapshot) {
    const state = snapshot?.session ? snapshot : { session: snapshot, saved: false, activeDraftId };
    if (!state.session) throw new TypeError('Drawタイムラインのスナップショットがありません。');
    const doc = animationSession.restore(state.session);
    installAnimationDocument(doc, { preserveTimelapse: true });
    saved = state.saved === true; activeDraftId = state.activeDraftId ?? activeDraftId;
    paint(); setDrawRewardNotice();
    return animationSession.animation;
  },
  previewProjectSettings(settings) {

    const plan = settingsPlan(settings), doc = composeAnimationFrameRgba(plan.animation, animationSession.frameId);
    return { ...plan, image: { width: doc.width, height: doc.height, rgba: documentRgba(doc.rgba ? doc : { ...doc, pixels: Array.from(doc.pixels) }) } };
  },
  previewSpriteScaleSettings(percent) {
    const blocked = spriteScaleBlockedReason();
    if (blocked) throw new Error(blocked);
    const owner = animationSession.animation;
    const plan = planSpriteScale(owner, percent);
    if (!plan.allowed) {
      const error = new RangeError(plan.reason);
      error.code = plan.reasonCode;
      error.plan = plan;
      throw error;
    }
    const scaled = scaleSpriteAnimation(owner, percent);
    const doc = composeAnimationFrameRgba(scaled, animationSession.frameId);
    return {
      owner,
      changed: plan.changed,
      plan,
      image: { width: doc.width, height: doc.height, rgba: new Uint8ClampedArray(doc.rgba || documentRgba(doc)) },
      summary: {
        croppedPixels: 0,
        remappedColors: 0,
        musicImpact: '全コマ・全レイヤーを同じ倍率で拡縮します。音がある場合は音の配置も拡縮されます。'
      }
    };
  },
  async setSpriteScaleSettings(percent, { expectedOwner = null } = {}) {
    if (expectedOwner && expectedOwner !== animationSession.animation) throw new Error('プレビュー後に作品が変わりました。もう一度確認してください。');
    const blocked = spriteScaleBlockedReason();
    if (blocked) throw new Error(blocked);
    return await scaleSpriteCanvas(percent);
  },
  setProjectSettings(settings, { expectedOwner = null } = {}) {
    if (expectedOwner && expectedOwner !== animationSession.animation) throw new Error('プレビュー後に作品が変わりました。もう一度確認してください。');

    if (document.body.dataset.creationMode === 'audio' && (settings.width > 256 || settings.height > 256)) throw new RangeError('256pxを超える設定はDrawモードで行ってください。作品は変更していません。');

    if (featureSession || selectionTransform || drawingInputBusy() || colorEdit || playing || !canEdit(documentData, { shared: true })) throw new Error('現在の編集・再生を終えてから共通設定を変更してください。');
    const plan = settingsPlan(settings); if (!plan.changed) return false;
    const lease = drawRewardPolicy.capture('draw');
    if (!guardDrawTransition(plan.animation, { lease, mutation: 'project-settings' })) throw new Error('この共通設定では対応範囲外のレイヤー・コマを変更できません。作品は保持されています。');
    resizeViewStates.set(animationSession.animation, resizeViewState());
    resizeViewStates.set(plan.animation, translatedResizeView(plan.animation.width, plan.animation.height));
    installAnimationDocument(animationSession.apply(plan.animation)); sizeWasChosen = true; pxdBridge.markDirty(); return true;
  },
  undo: () => undo(true), redo: () => redo(true),
  get canUndo() { return animationSession.canUndo; }, get canRedo() { return animationSession.canRedo; },
  openSpriteScale() { canvasPicker.open = true; canvasSettingsPanel.position(); },
  importImage(image) {
    const doc = imageToDrawDocument({ ...image, rgba: new Uint8Array(image.rgba) });
    const imported = createDrawAnimationSession(doc, { musicLayer }).animation;
    const lease = drawRewardPolicy.capture('draw');
    if (!guardDrawTransition(imported, { lease, mutation: 'import' })) throw new Error('この作品を読み込めません。元の作品は保持されています。');
    const artLayerId = imported.layers.findLast(layer => layer.role !== 'music' && layer.role !== 'normal').id;
    installAnimationDocument(animationSession.apply(imported, { frameId: imported.frames[0].id, layerId: artLayerId }));
    saved = false; pxdBridge?.markDirty();
  },
  applyMusicPage(doc, { record = true, select = false, prepareTimeline } = {}) {
    if (!musicLayer) throw new Error('音楽レイヤーはこのDrawセッションでは有効ではありません。');
    if (typeof record !== 'boolean' || typeof select !== 'boolean' || prepareTimeline != null && typeof prepareTimeline !== 'function') throw new TypeError('音楽ページの適用オプションが不正です。');
    if (musicReadOnlyReason) throw new Error(musicReadOnlyReason);
    validateDrawDocument(doc);
    if (doc.width !== animationSession.animation.width || doc.height !== animationSession.animation.height) throw new RangeError('音楽グリッドは共通キャンバスと同じ大きさにしてください。');
    const original = animationSession.animation;
    let next = original;
    if (doc.palette.length !== next.palette.length || doc.palette.some((color, index) => color !== next.palette[index])) next = setAnimationPalette(next, doc.palette);
    const musicId = next.layers.find(layer => layer.role === 'music')?.id;
    if (!musicId) throw new Error('共有音楽レイヤーが見つかりません。');
    next = writeAnimationCel(next, animationSession.frameId, musicId, { width: doc.width, height: doc.height, pixels: Uint8Array.from(doc.pixels, value => value + 1) });
    if (selection) selectionViewStates.set(next, { ...selection });
    else selectionViewStates.delete(next);
    prepareTimeline?.(next);
    if (scope.disposed || animationSession.animation !== original) throw new Error('適用中にDraw作品が変わりました。もう一度お試しください。');
    const chosenCel = { frameId: animationSession.frameId, layerId: select ? musicId : animationSession.layerId };
    if (record && !guardDrawTransition(next, { lease: drawRewardPolicy.capture('draw'), target: drawRewardTarget(next, chosenCel.frameId, chosenCel.layerId), mutation: 'music-page' }))
      throw new Error('この音楽ページを適用できません。音楽データは保持されています。');
    const image = record ? animationSession.apply(next, chosenCel) : animationSession.load(next, chosenCel);
    installAnimationDocument(image, { preserveTimelapse: true });
    saved = !record;
    if (record) pxdBridge?.markDirty();
    return next;
  },
  selectMusicLayer() {
    if (musicReadOnlyReason) throw new Error(musicReadOnlyReason);
    if (!musicLayer) throw new Error('音楽レイヤーはこのDrawセッションでは有効ではありません。');
    const id = animationSession.animation.layers.find(layer => layer.role === 'music')?.id;
    if (!id) throw new Error('共有音楽レイヤーが見つかりません。');
    if (animationSession.layerId === id) return true;
    if (selection) selectionViewStates.set(animationSession.animation, { ...selection });
    else selectionViewStates.delete(animationSession.animation);
    installAnimationDocument(animationSession.select(animationSession.frameId, id), { preserveTimelapse: true });
    return true;
  },
  selectArtLayer(layerId = null) {
    const layer = layerId ? animationSession.animation.layers.find(item => item.id === layerId && item.role !== 'music' && item.role !== 'normal')
      : animationSession.animation.layers.find(item => item.id === lastArtLayerId && item.role !== 'music' && item.role !== 'normal') || animationSession.animation.layers.findLast(item => item.role !== 'music' && item.role !== 'normal');
    if (!layer) throw new Error('描画レイヤーが見つかりません。');
    if (animationSession.layerId === layer.id) return layer.id;
    if (selection) selectionViewStates.set(animationSession.animation, { ...selection });
    else selectionViewStates.delete(animationSession.animation);
    installAnimationDocument(animationSession.select(animationSession.frameId, layer.id), { preserveTimelapse: true });
    return layer.id;
  },
  setMusicReadOnly(reason = '') {
    musicReadOnlyReason = reason ? String(reason) : '';
    return musicReadOnlyReason;
  },
  getOutputPreferences() { return { ...outputPreferences, includeMusic: Boolean(musicLayer && outputPreferences.includeMusic) }; },
  setOutputPreferences(preferences = {}, options = {}) { return applyOutputPreferences(preferences, options); },
  getOutputFrame(frameId = animationSession.frameId, options = {}) {
    return composeCurrentOutputFrame(frameId, options);
  },
  commitMetadata(prepare) {
    if (!canEdit(documentData, { allowMusicReadOnly: true }) || featureSession || selectionTransform || drawingInputBusy()) throw new Error('現在の編集を確定してから音の設定を変更してください。');
    const next = setLayerProperties(animationSession.animation, animationSession.layerId, {});
    prepare(next);
    if (!guardDrawTransition(next, { lease: drawRewardPolicy.capture('draw'), mutation: 'metadata' })) throw new Error('この設定は対応範囲外のレイヤー・コマに影響するため変更できません。');
    animationSession.apply(next); saved = false; paint(); pxdBridge?.markDirty();
  },
  suspend() {
    normalMapPanel?.close();
    if (drawAudioTimbrePanel && colorPanel.isOpen) colorPanel.dismiss();
    if (featureSession || selectionTransform || spriteScaling || drawingInputBusy() || colorEdit) throw new Error('現在の編集を確定または取り消してから切り替えてください。');
    activeTimelapseJob?.controller.abort(); animationExportController?.abort();
    stopAnimation(); virtualCursor?.release(true); cancelDrawingInput(); hideCursors();
    interactionEffects.clear();
    editorUi.closePanels(); animationControls?.close?.(); selectionPanel?.hide();
  },
  refreshModeLayout() { desktopUi.layout(); updateCanvasView(); },
  resume() { setCanvasDimensions(); paint(); updateCanvasView(); updateControls(); },
  getImage() { if (readOnlyImage) return { width: readOnlyImage.width, height: readOnlyImage.height, rgba: new Uint8ClampedArray(readOnlyImage.rgba) }; const doc = editingNormalLayer() ? composeCurrentOutputFrame(animationSession.frameId, { includeMusic: false, includeLighting: false }) : animationSession.composite(documentData); return { width: doc.width, height: doc.height, rgba: new Uint8ClampedArray(documentRgba(doc.rgba ? doc : { ...doc, pixels: Array.from(doc.pixels) })) }; },
  /** Narrow bridge used by the spot editor's isolated, memory-only Draw iframe. */
  getDocument() {
    const doc = animationSession.document();
    return { schemaVersion: 1, width: doc.width, height: doc.height, palette: [...doc.palette], pixels: Array.from(doc.pixels) };
  },
  initializeDrawDocument(nextDocument) {
    validateDrawDocument(nextDocument);
    const next = createDrawAnimationSession(structuredClone(nextDocument)).animation;
    if (!guardDrawTransition(next, { lease: captureDrawOperation(), mutation: 'import' })) throw new Error('この画像は現在読み込めません。');
    replaceDocument(structuredClone(nextDocument), { type: 'hand_drawn', assetId: null, revisionId: null });
    const doc = animationSession.load(animationSession.animation);
    installAnimationDocument(doc);
    return this.getDocument();
  },
  establishHistoryBaseline() {
    const doc = animationSession.load(animationSession.animation);
    installAnimationDocument(doc);
    return this.getDocument();
  },
  setDrawingTool(name) {
    if (name !== 'pen' && name !== 'eraser') throw new TypeError('スポット編集で使える道具ではありません。');
    return setTool(name);
  },
  addPaletteColor(value) {
    if (editingNormalLayer()) throw new Error('ノーマルマップは固定の方向パレットを使います。');
    const color = String(value || '').toLowerCase();
    if (!/^#[\da-f]{6}$/.test(color)) throw new TypeError('色の形式が不正です。');
    let index = documentData.palette.findIndex(candidate => candidate.slice(0, 7).toLowerCase() === color);
    if (index < 0) {
      if (documentData.palette.length >= 32) throw new RangeError('スポット画像は32色までです。');
      const palette = [...documentData.palette, color];
      const next = setAnimationPalette(animationSession.animation, palette);
      if (!guardDrawTransition(next, { lease: captureDrawOperation(), mutation: 'edit' })) throw new Error('この色は現在追加できません。');
      installAnimationDocument(animationSession.apply(next));
      index = palette.length - 1;
    }
    selectedColor = index; inputSettings.bindings.left.color = index; setTool('pen');
    renderPalette(); showCurrentColor(); syncInputControls();
    return index;
  },
  async cameraTarget(memoryExtras={}) {
    if (editingNormalLayer()) throw new Error('写真の配置は描画レイヤーを選んで使ってください。');
    if (animationSession.animation.width > ANIMATION_MAX_DIMENSION || animationSession.animation.height > ANIMATION_MAX_DIMENSION) throw new RangeError(`カメラ配置は${ANIMATION_MAX_DIMENSION}px以下に対応しています。作品は変更していません。`);
    const lease = captureDrawOperation();
    const { prepareCameraTarget } = await import('./draw-camera-core.mjs?rev=20261116-normal-release-2');
    if (musicLayer && musicReadOnlyReason && animationSession.animation.layers.find(layer => layer.id === animationSession.layerId)?.role === 'music') throw new Error(musicReadOnlyReason);
    if (readOnlyImage) throw new Error('原本を表示しています。共通キャンバスの設定で編集可能なサイズと色数に合わせてから適用してください。');
    if (animationSession.locked) throw new Error('ロックを解除するか、編集可能なレイヤーを選んでから適用してください。');
    if (selectionTransform || featureSession || colorEdit || playing || drawingInputBusy()) throw new Error('現在の編集を確定または取り消してから適用してください。');
    const mask = selectionMask();
    const target = prepareCameraTarget(documentData, mask,undefined,{memoryContext:{engineScratchBytes:documentData.width*documentData.height*12,...memoryExtras,...this.getCameraMemoryContext()}});
    const frameNumber = animationSession.animation.frames.findIndex(frame => frame.id === animationSession.frameId) + 1;
    const layer = animationSession.animation.layers.find(item => item.id === animationSession.layerId);
    const area = mask ? `選択範囲 ${target.bounds.width}×${target.bounds.height}（${target.cells.length}ドット）` : 'レイヤー全体';
    return { target, owner: animationSession.animation, frameId: animationSession.frameId, layerId: animationSession.layerId, lease,
      description: `フレーム${frameNumber}・${layer.name}${layer.visible ? '' : '（非表示）'}・${area}` };
  },
  cameraPlacementTarget(memoryExtras={}) {
    if (editingNormalLayer()) throw new Error('写真の配置は描画レイヤーを選んで使ってください。');
    if (musicReadOnlyReason && animationSession.animation.layers.find(layer=>layer.id===animationSession.layerId)?.role==='music') throw new Error(musicReadOnlyReason);
    const lease = captureDrawOperation();
    const image = readOnlyImage ? { width:readOnlyImage.width, height:readOnlyImage.height } : null;
    const animation = animationSession.animation;
    const frameId = animationSession.frameId;
    const layerId = animationSession.layerId;
    const frameNumber = animation.frames.findIndex(frame => frame.id === frameId) + 1;
    const layer = animation.layers.find(item => item.id === layerId);
    if (readOnlyImage) {
      const width = image.width, height = image.height;
      return { width, height, supported:false, previewAllowed:false, frameNumber:1, layerName:'原本', layerVisible:true, layerLocked:true,
        description:'原本を表示中・撮影画像の配置プレビューは利用できません' };
    }
    const width = animation.width, height = animation.height;
    if (width > ANIMATION_MAX_DIMENSION || height > ANIMATION_MAX_DIMENSION) return { width, height, supported:false, previewAllowed:false, frameNumber, layerName:layer?.name || 'レイヤー',
      description:`フレーム${frameNumber}・${layer?.name || 'レイヤー'}・このサイズでは配置プレビューを表示できません` };
    const mask = selectionTransform?.mask(width, height) || selectionMask();
    // Hidden/zero-opacity layers remain in the saved animation, but need no
    // placement buffers. Always retain the active layer for hidden-layer editing.
    const placementLayers=animation.layers.filter(item=>item.id===layerId||(item.visible&&(item.opacity??1)>0));
    const singleLayer=placementLayers.length===1&&layer.visible&&!layer.locked&&(layer.opacity??1)===1&&layer.role!=='music'&&!selectionTransform&&!featureSession&&!colorEdit&&!playing&&!drawingInputBusy();
    const fullSingleLayer=singleLayer&&!mask;
    // prepareCameraTarget also supplies the exact cell list and bounds used by apply.
    const target = prepareCameraTarget(documentData, mask, undefined, { copyDocument:false,memoryContext:{compositeRequired:!fullSingleLayer,engineScratchBytes:width*height*12,...memoryExtras,...this.getCameraMemoryContext()} });
    if(singleLayer) {
      return {width,height,supported:true,fullSingleLayer,singleLayer:true,...(!fullSingleLayer?{active:Int16Array.from(getAnimationCelDocument(animation,frameId,layerId).pixels)}:{}),palette:[...animation.palette],allowedIndices:[...animation.palette.keys()],memoryContext:target.memoryContext,
        frameId,layerId,frameNumber,layerName:layer.name,layerVisible:true,layerLocked:false,activeVisible:true,activeLocked:false,previewAllowed:true,lease,
        mask:target.mask,bounds:{...target.bounds},cells:target.cells,description:`フレーム${frameNumber}・${layer.name}・レイヤー全体`};
    }
    const activeIndex = animation.layers.findIndex(item => item.id === layerId);
    const musicOnly = Boolean(musicLayer && layer?.role === 'music');
    const needsRgba = animationNeedsRgba(animation);
    const active=needsRgba?null:getAnimationCelDocument(animation,frameId,layerId);
    // Keep the established opaque/indexed snapshot for byte-identical output.
    // Alpha colors and layer opacity need their source layers to be composited
    // in the same order and with the same source-over math as Draw itself.
    const rgbaLayers = needsRgba ? placementLayers.filter(item => item.role !== 'normal').map(item => {
      const cel = getAnimationCelDocument(animation, frameId, item.id);
      return { id:item.id, rgba:new Uint8Array(cel.rgba || indexedDocumentRgba({ ...cel, pixels:Array.from(cel.pixels) })), visible:Boolean(item.visible), opacity:item.opacity ?? 1 };
    }) : null;
    let baseRgba = null;
    if (needsRgba) {
      if (musicOnly && !layer?.visible) {
        // The music editor intentionally shows its selected cel when the layer
        // is hidden. The general RGBA compositor correctly honors visibility,
        // so make this one-layer view directly from the cel instead.
        const activeRgbaLayer=rgbaLayers.find(item=>item.id===layerId);
        const source = activeRgbaLayer.rgba, opacity = activeRgbaLayer.opacity;
        baseRgba = new Uint8ClampedArray(width * height * 4);
        for (let pixel = 0; pixel < width * height; pixel += 1) {
          const offset = pixel * 4;
          baseRgba[offset] = source[offset]; baseRgba[offset + 1] = source[offset + 1]; baseRgba[offset + 2] = source[offset + 2];
          baseRgba[offset + 3] = Math.round(source[offset + 3] * opacity);
        }
      } else baseRgba = new Uint8ClampedArray(composeAnimationFrameRgba(animation, frameId, musicOnly ? { layerIds:[layerId] } : {}).rgba);
    }
    const below = needsRgba ? null : composeAnimationFrame(animation, frameId, { layerIds:animation.layers.slice(0, activeIndex).map(item => item.id) });
    const above = needsRgba ? null : composeAnimationFrame(animation, frameId, { layerIds:animation.layers.slice(activeIndex + 1).map(item => item.id) });
    const musicReadOnly = Boolean(musicLayer && musicReadOnlyReason && layer?.role === 'music');
    const busy = selectionTransform || featureSession || colorEdit || playing || drawingInputBusy();
    const description = `フレーム${frameNumber}・${layer?.name || 'レイヤー'}${layer?.visible ? '' : '（非表示）'}・${mask ? `選択範囲 ${target.bounds.width}×${target.bounds.height}（${target.cells.length}ドット）` : 'レイヤー全体'}`;
    return { width, height, supported:true,memoryContext:target.memoryContext, palette:[...animation.palette],
      ...(!needsRgba ? {below:Int16Array.from(below.pixels),active:Int16Array.from(active.pixels),above:Int16Array.from(above.pixels)} : {}),
      ...(rgbaLayers ? { rgbaLayers, activeLayerId:layerId, baseRgba } : {}),
      activeVisible:Boolean(layer?.visible), activeLocked:Boolean(layer?.locked), previewAllowed:!busy && !musicReadOnly, musicOnly, lease,
      allowedIndices:[...animation.palette.keys()], frameId, layerId, frameNumber, layerName:layer?.name || 'レイヤー', layerVisible:Boolean(layer?.visible), layerLocked:Boolean(layer?.locked),
      mask:mask ? new Uint8Array(mask) : null, bounds:{ ...target.bounds }, cells:target.cells, description,
      applyReason:layer?.locked ? '選択レイヤーはロック中です。ロックを解除すると撮影画像を適用できます。' : musicReadOnly ? musicReadOnlyReason : '' };
  },
  previewCamera(target, indices) { if (musicReadOnlyReason && animationSession.animation.layers.find(layer=>layer.id===animationSession.layerId)?.role==='music') throw new Error(musicReadOnlyReason); return animationSession.composite({ ...target.document, pixels: Array.from(indices) }); },
  async applyCamera(snapshot, indices) {
    const lease = snapshot.lease || drawRewardPolicy.capture('draw');
    if (musicLayer && musicReadOnlyReason && animationSession.animation.layers.find(layer => layer.id === animationSession.layerId)?.role === 'music') throw new Error(musicReadOnlyReason);
    if (animationSession.animation !== snapshot.owner || animationSession.frameId !== snapshot.frameId || animationSession.layerId !== snapshot.layerId) throw new Error('撮影対象が変更されました。撮り直してください。');
    const { replaceCameraPixels } = await import('./draw-camera-core.mjs?rev=20261116-normal-release-2');
    const next = replaceCameraPixels(documentData, snapshot.target, indices);
    if (!guardDrawDocumentTransition(documentData, next, { lease })) return false;
    const previousLease = drawOperationLease; drawOperationLease = lease;
    try { if (history.commit(next)) { saved = false; paint(); animationControls?.refresh(); pxdBridge?.markDirty(); } }
    finally { drawOperationLease = previousLease; }
  },
  async applyCameraRgba(snapshot, rgba, options) {
    const lease = snapshot.lease || drawRewardPolicy.capture('draw');
    if (musicLayer && musicReadOnlyReason && animationSession.animation.layers.find(layer => layer.id === animationSession.layerId)?.role === 'music') throw new Error(musicReadOnlyReason);
    const { planCameraReplacement } = await import('./draw-camera-core.mjs?rev=20261116-normal-release-2');
    if (animationSession.animation !== snapshot.owner || animationSession.frameId !== snapshot.frameId || animationSession.layerId !== snapshot.layerId) throw new Error('撮影対象が変更されました。撮り直してください。');
    const mask = selectionMask();
    if (Boolean(mask) !== Boolean(snapshot.target.mask) || mask && mask.some((value, index) => value !== snapshot.target.mask[index])) throw new Error('適用中に選択範囲が変わりました。対象を確認してもう一度適用してください。');
    const plan = planCameraReplacement(snapshot.target, rgba, { ...options, memoryContext:{...snapshot.target.memoryContext,...this.getCameraMemoryContext()},maxColors: DRAW_REWARD_LIMITS.rewardColors });
    if (!guardDrawDocumentTransition(documentData, plan.document, { lease })) return { additions: plan.additions, applied: false };
    // Validate the animation palette, cel and budgets before touching either history.
    const prepared = animationSession.prepareDocument(plan.document);
    preparedSelectionCommit = prepared;
    try {
      const previousLease = drawOperationLease; drawOperationLease = lease;
      let committed;
      try { committed = history.commit(plan.document); } finally { drawOperationLease = previousLease; }
      if (committed) {
        saved = false; renderPalette(); showCurrentColor(); paint(); animationControls?.refresh(); pxdBridge?.markDirty();
      }
    } finally { preparedSelectionCommit = null; }
    return plan.additions;
  }
};
}
