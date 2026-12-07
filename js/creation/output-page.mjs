Warning: truncated output (original token count: 40994)
Total output lines: 2458

import { outputEntrySearch, replaceOutputEntry, isOutputEntryPath } from './output-entry-context.mjs?rev=20261111-output-offerwall-1';
import { validateDetailedRecovery } from './conversion-detailed-recovery.mjs?rev=20261105-video-size-1';
import { validateOutputDimensions } from './output-input-constraints.mjs?rev=20261104-engine-boundaries-3';
import { createConversionReturnGate } from './conversion-return-controller.mjs?rev=20261104-controllers-2';
import { outputDimensionGuidance } from './output-dimension-guidance.mjs?rev=20261104-output-controller-1';
import { getToolStartRoute, isFreshToolStartRequest } from '../tool-start-routes.mjs?rev=20261110-output-result-1';
import { notifyToolEntryReady } from '../tool-offerwall-entry.mjs?rev=20261111-output-offerwall-1';
import { listAudioOutputFormats } from './output-audio-capabilities.mjs?rev=20261020-format-conversion-1';
import { readToolOutput, saveToolOutputItems, saveToolOutputMedia, removeToolOutputMaterial, restoreToolOutputMaterial, stageToolOutput, sanitizeOutputFilename, outputExportEventParams } from './output-handoff.mjs?rev=20261111-output-offerwall-1';
import { inspectPixelPng } from '../pixel-png-metadata.mjs?rev=20260928-pixel-roundtrip-1';
import { encodeOutput } from './output-encoders.mjs?rev=20261020-format-conversion-1';
import { chooseAudioVideoMimeType } from './audio-video-capabilities.mjs?rev=20261017-output-lazy-1';
import { boundedPreviewDimensions, createBoundedRasterPreview, fitOutputFrames, importOutputFiles, resolveRasterPreviewDimensions } from './output-import.mjs?rev=20261020-format-conversion-1';
import { getEffectiveOutputFps, getOutputTiming, outputFpsToDelayMs } from './output-timing.mjs?rev=20261009-fps-1';
import { inferIntegerPixelScale, resizeRgbaNearest, shouldAutoSelectPixelOrigin, verifyPixelScaleClaim } from './output-render.mjs?rev=20261104-output-controller-1';
import { createOutputPreviewFit } from './output-preview-fit.mjs?rev=20261009-display-fit-5';
import { hasSiteReward, isSiteRewardPolicyEnabled, requireSiteReward } from '../ads/site-reward.mjs?rev=20261024-free-tools-1';
import { isRewardedOutputFormat, resolveOutputBatchSelection, triggerOutputBatchDownload, OUTPUT_FREE_BATCH_LIMIT, OUTPUT_REWARD_BATCH_LIMIT } from './output-reward-policy.mjs?rev=20261016-color-capability-1';
import { isIntegerStaticImageEnlargement, isRewardedStaticImageSize, resolveStaticImageMaxScale, STATIC_IMAGE_FREE_LONG_EDGE, STATIC_IMAGE_REWARD_LONG_EDGE } from './static-output-policy.mjs?rev=20261024-free-tools-1';
import { isAutoDrawingFilename, resolveOutputFilename } from './output-filename.mjs?rev=20261016-auto-dimensions-2';
import { socialOutputUrl } from '../social/tool-handoff.mjs?rev=20261116-normal-release-2';
import { describeOutputMaterialState, replaceOutputMaterialSource, outputMaterialSelectionAfterRemoval } from './output-material-state.mjs?rev=20261101-direct-material-1';
import { runReadonlyPreview, readonlyPreviewBounds } from './conversion-readonly-preview.mjs?rev=20261105-video-size-1';
import { validateVideoOutputSize } from './video-output-size.mjs?rev=20261105-video-size-1';

const MAX_IMAGE_EDGE = 4096;
const MAX_IMAGE_PIXELS = 16 * 1024 * 1024;
const MAX_GIF_INPUT_PIXELS = 8 * 1000 * 1000;
const $ = (selector) => document.querySelector(selector);
const pageTitle = $('#output-title');
const intro = $('#output-copy');
const preview = $('#output-preview');
const image = $('#output-image');
const audio = $('#output-audio');
const video = $('#output-video');
const fileCard = $('#output-file-card');
const fileExtension = $('#output-file-extension');
const fileTitle = $('#output-file-title');
const fileDescription = $('#output-file-description');
const metadata = $('#output-metadata');
const format = $('#output-format');
const filename = $('#output-filename');
const extension = $('#output-extension');
const download = $('#output-download');
const socialDraftLink = document.createElement('a');
socialDraftLink.className = 'output-button output-button--secondary';
socialDraftLink.textContent = '元の音源を下書きへ';
socialDraftLink.hidden = true;
download.insertAdjacentElement('afterend', socialDraftLink);
const status = $('#output-status');
const returnLink = $('#output-return');
const animationToggle = $('#output-animation-toggle');
const scaleSettings = $('#output-scale-settings');
const scaleInput = $('#output-scale');
const presets = $('#output-scale-presets');
const widthInput = $('#output-width');
const heightInput = $('#output-height');
const aspectLock = $('#output-aspect-lock');
const sizeSummary = $('#output-size-summary');
const scaleNote = $('#output-scale-note');
const dimensionNotice = document.createElement('p'); dimensionNotice.id = 'output-dimension-notice'; dimensionNotice.setAttribute('role', 'status'); dimensionNotice.hidden = true; scaleNote.after(dimensionNotice);
for (const field of [widthInput, heightInput]) field.setAttribute('aria-describedby', [field.getAttribute('aria-describedby'), dimensionNotice.id].filter(Boolean).join(' '));
const applySettings = $('#output-apply-settings');
const cancelSettings = $('#output-cancel-settings');
const animationSettings = $('#output-animation-settings');
const animationDetails = $('#output-animation-details');
const audioSettings = $('#output-audio-settings');
const audioDetails = $('#output-audio-details');
const musicSourceField = $('#output-music-source-field');
const musicSourceSelect = $('#output-music-source');
const musicTotalPlaysHelp = $('#output-music-total-plays-help');
const musicTotalPlaysField = $('#output-music-total-plays-field');
const outputItemsList = $('#output-items');
const batchSave = $('#output-batch-save');
const featureNote = $('#output-reward-note');
const startFeatureNote = $('#output-start-reward-note');
const addOutputItem = $('#output-add-item');
const copyOutputItem = $('#output-copy-item');
const deleteOutputItem = $('#output-delete-item');
const sourceSelect = $('#output-source');
const sourceLabel = $('#output-source-label');
const formatButton = $('#output-extension');
const formatPicker = $('#output-format-picker');
const formatSelect = $('#output-format-select');
const jpegSetting = $('#output-jpeg-setting');
const pngBackgroundSetting = $('#output-png-background-setting');
const pngBackgroundMode = $('#output-png-background-mode');
const pngBackgroundColor = $('#output-png-background');
const jpegQualitySetting = $('#output-jpeg-quality-setting');
const jpegQuality = $('#output-jpeg-quality');
const jpegQualityValue = $('#output-jpeg-quality-value');
const formatHelp = $('#output-filename-help');
const conversionNote = $('#output-conversion-note');
const gifBackgroundSetting = $('#output-gif-background-setting');
const gifBackgroundMode = $('#output-gif-background-mode');
const gifBackgroundColor = $('#output-gif-background');
const stillFrameSetting = $('#output-still-frame-setting');
const stillFrameSelect = $('#output-still-frame');
const createAudioButton = $('#output-create-audio');
let webpEncodingSupported;
function canEncodeWebp() {
  if (webpEncodingSupported === undefined) {
    try { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1; webpEncodingSupported = canvas.toDataURL('image/webp').startsWith('data:image/webp;'); } catch { webpEncodingSupported = false; }
  }
  return webpEncodingSupported;
}
function isNativeAudioFormat(value = formatSelect.value) { return activeSource?.kind === 'audio-buffer' && value !== 'wav'; }
function isVideoFormat(value = formatSelect.value) { return !isNativeAudioFormat(value) && ['mp4', 'webm'].includes(value); }
const outputStart = $('#output-start');
const outputLayout = $('#output-layout');
const fileInput = $('#output-file-input');
const replacementInput = $('#output-audio-replacement-input');
const startChoose = $('#output-start-choose');
const dropTarget = $('#output-drop');
const importStatus = $('#output-import-status');
const importProgress = $('#output-import-progress');
const cancelImport = $('#output-cancel-import');
const assetsSection = $('#output-assets');
const assetsList = $('#output-assets-list');
const assetsNote = $('#output-assets-note');
const addAssetsButton = $('#output-add-assets');
const timelineCanvas = $('#output-timeline-preview');
const timelinePlay = $('#output-timeline-play');
const sequenceSettings = $('#output-sequence-settings');
const fpsInput = $('#output-fps');
const fpsPreset = $('#output-fps-preset');
const applyFps = $('#output-apply-fps');
const fpsCurrent = $('#output-fps-current');
const fpsHelp = $('#output-fps-help');
const loopField = $('#output-loop-field');
const loopCount = $('#output-loop-count');
const sequenceSummary = $('#output-sequence-summary');
const createVideoButton = $('#output-create-video');
const generationProgress = $('#output-generation-progress');
const cancelGeneration = $('#output-cancel-generation');
const musicTotalPlaysControl = $('#output-music-total-plays');
const viewControls = $('#output-view-controls');
const viewFitButton = $('#output-view-fit');
const viewZoomIn = $('#output-view-zoom-in');
const viewZoomOut = $('#output-view-zoom-out');
const viewZoomValue = $('#output-view-zoom-value');
const fileSettingsSummary = $('#output-file-summary');
const scaleSettingsSummary = $('#output-scale-summary');
const animationSettingsSummary = $('#output-animation-summary');
const audioSettingsSummary = $('#output-audio-summary');
const originHint = $('#output-origin-hint');
const originRestore = $('#output-origin-restore');

let record = null;
let outputItems = [];
const selectedOutputIds = new Set();
let activeItem = null;
let mediaSources = [];
let activeSource = null;
let readonlyOutputPreviewEpoch = 0;
let generatedDownloadUrls = new Map();
let generationEpoch = 0;
let generationController = null;
let sourceUrl = null;
let fileUrl = null;
let previewUrl = null;
let previewEpoch = 0;
let previewMediaEpoch = 0;
let currentBlob = null;
let pngBaseSize = null;
let maxScale = 1;
let currentScale = 1;
let posterUrl = null;
let animationStopped = false;
let pageDisposed = false;
let importController = null;
let timelineTimer = null;
let timelineFrameIndex = 0;
let assetPreviewUrls = [];
let pendingWrites = new Set();
let returnGate = null;
let mediaSettings = { playbackRate: 1, totalPlays: 0, musicTotalPlays: 1, musicSourceId: '' };
let lastImportedMedia = null;
let mediaWritePending = false;
let itemWritePending = false;
let materialUndoTicket = null;
let materialPreviewUrl = null;
let materialPreviewActive = false;
let materialPreviewController = null;
let previewZoom = 1;
const previewFit = createOutputPreviewFit(preview, [image, timelineCanvas, video], { getZoom: () => previewZoom });
let rasterSettingsEpoch = 0;
let rasterSettingsController = null;
let rasterProfile = null;
let originRestoreItemId = '';
let originResizeActiveItemId = '';

const outputRewardEnabled = () => isSiteRewardPolicyEnabled();
const canUseOutputReward = (feature) => !outputRewardEnabled() || requireSiteReward(feature);
const outputScaleRewardLabel = `長辺${STATIC_IMAGE_FREE_LONG_EDGE}pxまでの静止画出力`;
function renderOutputCapabilities() {
  const notice = `出力形式は素材とブラウザーに応じて選べます。静止画の拡大は長辺${STATIC_IMAGE_FREE_LONG_EDGE}px・約1,678万画素までで、既存の大きな画像は縮小しません。一括保存は最大${OUTPUT_REWARD_BATCH_LIMIT}項目です。複数保存ではブラウザーが許可を尋ねる場合があります。`;
  if (featureNote) { featureNote.hidden = false; featureNote.textContent = notice; }
  if (startFeatureNote) { startFeatureNote.hidden = false; startFeatureNote.textContent = notice; }
  renderBatchSaveState();
}
function renderBatchSaveState() {
  if (!batchSave) return;
  const count = selectedOutputIds.size;
  batchSave.textContent = `選択した項目をまとめて保存（${count}）`;
  batchSave.disabled = count < 1 || count > OUTPUT_REWARD_BATCH_LIMIT || itemWritePending || mediaWritePending || Boolean(generationController);
  if (count > OUTPUT_REWARD_BATCH_LIMIT) batchSave.title = `一度に保存できるのは${OUTPUT_REWARD_BATCH_LIMIT}項目です。`;
  else batchSave.removeAttribute('title');
}

function trackPending(promise) {
  const tracked = Promise.resolve(promise);
  pendingWrites.add(tracked);
  returnGate?.observeWrite(tracked);
  tracked.finally(() => pendingWrites.delete(tracked)).catch(() => {});
  return tracked;
}

function setError(message) {
  outputStart.hidden = true;
  outputLayout.hidden = true;
  pageTitle.textContent = '出力を開けません';
  intro.textContent = message;
  intro.setAttribute('role', 'alert');
  $('#output-retry-import')?.removeAttribute('hidden');
  preview.replaceChildren();
  metadata.textContent = '';
  format.textContent = '';
  download.hidden = true;
  filename.disabled = true;
  extension.textContent = '';
  scaleSettings.hidden = true;
  animationSettings.hidden = true;
  audioSettings.hidden = true;
  status.textContent = '元の編集内容は変更していません。';
  returnLink.textContent = 'ツール一覧へ戻る';
  returnLink.href = '/tools/';
}

function showStart() {
  outputStart.hidden = false;
  outputLayout.hidden = true;
  pageTitle.textContent = '変換・書き出し';
  intro.textContent = '素材を選んで、仕上がりを見ながら保存。';
  returnLink.href = '/tools/';
  returnLink.textContent = 'ツール一覧へ戻る';
}

function outputBaseName(value, ext) {
  const full = sanitizeOutputFilename(value, ext);
  return full.slice(0, -(ext.length + 1));
}

function currentFilename() {
  return record ? sanitizeOutputFilename(filename.value, activeItem?.extension || record.extension) : '';
}

function setPreviewZoom(value) {
  // Zoom stays relative to the fit size, so it can never crop the source.
  previewZoom = Math.max(0.5, Math.min(1, Math.round(value * 100) / 100));
  viewZoomValue.textContent = previewZoom === 1 ? '全体' : `${Math.round(previewZoom * 100)}%`;
  viewZoomOut.disabled = previewZoom <= 0.5;
  viewZoomIn.disabled = previewZoom >= 1;
  previewFit.refresh();
}

function updatePreviewControls() {
  const hasVisual = !image.hidden || !video.hidden || !timelineCanvas.hidden;
  viewControls.hidden = !hasVisual;
  if (!hasVisual) setPreviewZoom(1);
}

function updateSettingsSummaries() {
  if (fileSettingsSummary) {
    const filenameText = activeItem?.filename || record?.filename || '出力を準備しています';
    const count = outputItems.length > 1 ? `${outputItems.length}項目 · ` : '';
    fileSettingsSummary.textContent = `${count}${filenameText}`;
  }
  if (scaleSettingsSummary) {
    const width = Number(widthInput.value); const height = Number(heightInput.value);
    scaleSettingsSummary.textContent = width > 0 && height > 0 ? `${width} × ${height}px` : '出力サイズ';
  }
  if (animationSettingsSummary) animationSettingsSummary.textContent = animationDetails.textContent || 'FPS・再生回数';
  if (audioSettingsSummary) audioSettingsSummary.textContent = audioDetails.textContent || '音声の設定';
}

function updateFormatSettings() {
  jpegSetting.hidden = formatSelect.value !== 'jpeg';
  jpegQualitySetting.hidden = !['jpeg', 'webp'].includes(formatSelect.value);
  jpegQualitySetting.querySelector('span').firstChild.textContent = formatSelect.value === 'webp' ? 'WebP画質 ' : 'JPEG画質 ';
  gifBackgroundSetting.hidden = formatSelect.value !== 'gif';
  gifBackgroundColor.hidden = gifBackgroundMode.value !== 'color';
  const frames = sourceFrames();
  stillFrameSetting.hidden = !isStaticOutputFormat(formatSelect.value) || frames.length < 2;
  const frameOptionsChanged = stillFrameSelect.options.length !== frames.length || stillFrameSelect.dataset.source !== activeSource?.id;
  if (frameOptionsChanged) {
    stillFrameSelect.replaceChildren(...frames.map((_, i) => { const option = document.createElement('option'); option.value = String(i); option.textContent = `${i + 1}コマ目`; return option; }));
    stillFrameSelect.dataset.source = activeSource?.id || '';
  }
  if (frameOptionsChanged || stillFrameSelect.dataset.item !== activeItem?.id) {
    stillFrameSelect.value = String(Math.max(0, Math.min(frames.length - 1, Number(activeItem?.metadata?.staticFrameIndex) || 0)));
    stillFrameSelect.dataset.item = activeItem?.id || '';
  }
  createAudioButton.hidden = !isNativeAudioFormat();
  conversionNote.textContent = activeSource?.kind === 'audio-buffer'
    ? 'WAVは16-bit PCMです。圧縮形式は作成ボタンで元音声の長さ程度かけて記録し、先頭40ms・末尾80msの無音を加えます。作成中はこの画面を開いたままにしてください。厳密な長さにはWAVを選んでください。'
    : formatSelect.value === 'gif' ? 'GIFは最大256色に減色します。半透明は背景色を合成してください。指定した出力寸法を保ちます。'
    : formatSelect.value === 'jpeg' ? 'JPEGは透過を背景色に合成し、非可逆圧縮します。'
    : formatSelect.value === 'webp' ? 'WebPは透過を保存できます。画質設定による非可逆圧縮です。複数コマからは選択した1コマを保存します。'
    : frames.length > 1 && isStaticOutputFormat(formatSelect.value) ? '選択した1コマを静止画として保存します。動きを保つ場合はGIF・APNGを選んでください。' : '';
  pngBackgroundSetting.hidden = formatSelect.value !== 'png';
  pngBackgroundColor.hidden = pngBackgroundMode.value !== 'color';
}

function createItemId() {
  if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID().replace(/-/g, '');
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function sourceFrames(source = activeSource) {
  if (source?.kind === 'rgba-frames') return source.mediaSource.frames;
  if (source?.kind === 'audio-video' && source.image) return [source.image];
  return source?.mediaSource?.frames || [];
}

function sourceFormats(source = activeSource) {
  if (source?.kind === 'rgba-frames') {
    const frames = source.mediaSource.frames;
    const formats = [['png', 'PNG画像'], ['jpeg', 'JPEG画像'], ...(canEncodeWebp() ? [['webp', 'WebP画像']] : []), ['svg', 'SVGベクター'], ['gif', frames.length > 1 ? 'GIFアニメーション' : 'GIF画像']];
    if (frames.length > 1) formats.push(['apng', 'APNGアニメーション']);
    const video = chooseAudioVideoMimeType();
    if (video) formats.push([video.extension, `${video.extension.toUpperCase()}動画`]);
    return formats;
  }
  if (source?.kind === 'audio-song') return [['wav', 'WAV音声']];
  if (source?.kind === 'audio-video') {
    const supported = chooseAudioVideoMimeType();
    return supported ? [[supported.extension, supported.extension.toUpperCase() + '動画']] : [];
  }
  if (source?.kind === 'legacy-image' && source.mediaSource?.frames?.length > 1) return sourceFormats({ kind: 'rgba-frames', mediaSource: source.mediaSource });
  if (source?.kind === 'legacy-image') return [['png', 'PNG画像'], ['jpeg', 'JPEG画像'], ...(canEncodeWebp() ? [['webp', 'WebP画像']] : []), ['svg', 'SVGベクター'], ['gif', 'GIF画像']];
  if (source?.kind === 'audio-buffer') return listAudioOutputFormats().filter(choice => choice.available).map(choice => [choice.value, choice.label]);
  if (source?.kind === 'video-source') {
    const supported = chooseAudioVideoMimeType();
    return supported ? [[supported.extension, `${supported.extension.toUpperCase()}動画`]] : [];
  }
  if (source?.kind === 'legacy-file' && source.extension === 'pxd') return [];
  return source?.mime && source?.extension ? [[source.extension, displayFormat({ mime: source.mime, extension: source.extension })]] : [];
}

function rasterOutputDimensions(entry = record) {
  const activeItemMatchesSource = !activeItem?.sourceId || activeItem.sourceId === activeSource?.id;
  const frames = sourceFrames();
  return resolveRasterPreviewDimensions({ itemMetadata: activeItem?.metadata, currentMetadata: entry?.currentMetadata,
    recordMetadata: entry?.metadata, sourceMatches: activeItemMatchesSource, frameWidth: frames[0]?.width, frameHeight: frames[0]?.height });
}

function releaseRasterPreview() {
  previewEpoch += 1;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
}

function hasPixelArtEvidence() {
  const sourceId = activeSource?.id;
  return Boolean(rasterProfile && sourceId && rasterProfile.sourceId === sourceId && ['detected', 'verified'].includes(rasterProfile.status));
}

function setPreviewSourceDimensions(element, width, height) {
  const valid = Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0;
  delete element.dataset.previewCorrectRatio;
  if (!valid) {
    delete element.dataset.previewSourceWidth;
    delete element.dataset.previewSourceHeight;
    delete element.dataset.previewCorrectRatio;
    return;
  }
  element.dataset.previewSourceWidth = String(width);
  element.dataset.previewSourceHeight = String(height);
}

async function showRasterPreview(blob, { width, height, animated = false, pixelArt = false } = {}) {
  releaseRasterPreview();
  const epoch = previewEpoch;
  image.hidden = true;
  fileCard.hidden = false;
  fileExtension.textContent = (activeItem?.extension || record?.extension || 'file').toUpperCase();
  fileTitle.textContent = 'プレビューを準備しています';
  fileDescription.textContent = '少しお待ちください。';
  image.style.width = 'auto';
  image.style.height = 'auto';
  image.dataset.pixelArt = String(pixelArt);
  const target = width && height ? boundedPreviewDimensions(width, height) : null;
  const needsDownsample = target && (target.width !== width || target.height !== height);
  setPreviewSourceDimensions(image, width, height);
  if (!target) {
    fileExtension.textContent = (activeItem?.extension || record?.extension || 'file').toUpperCase();
    fileTitle.textContent = 'プレビューを準備できませんでした';
    fileDescription.textContent = '画像の寸法を確認できません。安全なプレビューを表示できませんが、元のファイルは保存できます。';
    fileCard.hidden = false;
    updatePreviewControls();
    return;
  }
  if (animated || !needsDownsample) {
    image.src = fileUrl;
    image.hidden = false;
    fileCard.hidden = true;
    return;
  }
  try {
    const previewBlob = await createBoundedRasterPreview(blob, {
      width, height, resizeQuality: pixelArt ? 'pixelated' : 'high'
    });
    if (pageDisposed || epoch !== previewEpoch) return;
    previewUrl = URL.createObjectURL(previewBlob);
    image.src = previewUrl;
    image.hidden = false;
    fileCard.hidden = true;
  } catch {
    if (pageDisposed || epoch !== previewEpoch) return;
    // If making a small preview fails, let the browser display the source image
    // directly. The image error handler below will show a clear fallback card.
    image.src = fileUrl;
    image.hidden = false;
    fileCard.hidden = true;
    status.textContent = '縮小表示を作れなかったため、元画像を表示しています。';
  }
  image.dataset.pixelArt = String(pixelArt);
}

function availableMusicSources() {
  const audioSources = mediaSources.filter((source) => ['audio-buffer', 'audio-song'].includes(source.kind));
  return audioSources.length ? audioSources : mediaSources.filter((source) => source.kind === 'audio-video');
}

function selectedMusicSource() {
  const sources = availableMusicSources();
  return sources.find((source) => source.id === mediaSettings.musicSourceId) || sources.at(-1) || null;
}

function musicDurationSeconds(source) {
  if (source?.kind === 'audio-buffer') return source.durationSeconds;
  if (source?.song) return source.song.loopTicks * 60 / source.song.tempo / 480;
  return 0;
}…28994 tokens truncated…if (document.hidden) interruptNativeAudioGeneration(); });
window.addEventListener('pagehide', (event) => {
  interruptNativeAudioGeneration();
  previewFit.suspend();
  if (event.persisted) return;
  pageDisposed = true;
  materialPreviewController?.abort(); materialPreviewController = null;
  previewFit.disconnect();
  generationController?.abort();
  for (const url of [sourceUrl, fileUrl, previewUrl, posterUrl, materialPreviewUrl, ...generatedDownloadUrls.values()]) if (url) URL.revokeObjectURL(url);
  materialPreviewUrl = null;
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) previewFit.reconnect();
});

function materialState() {
  return { ...describeOutputMaterialState({
    record, mediaSources, outputItems, activeId: sourceSelect.value, activeItemId: activeItem?.id || '',
    busy: Boolean(mediaWritePending || itemWritePending || generationController || importController),
  }), previewKind: materialPreviewActive ? 'material' : 'output',
    canUndo: Boolean(materialUndoTicket && materialUndoTicket.revision === record?.revision),
    undoName: materialUndoTicket?.sourceName || '' };
}

function materialNotice(message) {
  status.textContent = message;
  main.dispatchEvent(new CustomEvent('pixieed:materials', { bubbles: true, detail: { changed: false, status: message } }));
}

async function addMaterialFiles(files) {
  if (!record && main.dataset.unifiedInput !== 'true') { materialNotice('詳細ワークスペースの素材だけ追加できます。'); return false; }
  const committed = await handleImport(files);
  if (!committed && !importController) main.dispatchEvent(new CustomEvent('pixieed:materials', { bubbles: true, detail: { changed: false, status: status.textContent } }));
  return committed === true;
}

async function replaceMaterialFiles(id, files) {
  if (!record) { materialNotice('詳細ワークスペースの素材だけ置き換えできます。'); return false; }
  const target = mediaSources.find((source) => source.id === id);
  if (!target) { materialNotice('置き換える素材が見つかりません。現在の素材はそのままです。'); return false; }
  if (!['rgba-frames', 'audio-buffer', 'video-source'].includes(target.kind)) {
    materialNotice('この素材形式はここから置き換えできません。現在の素材はそのままです。'); return false;
  }
  const committed = await handleImport(files, { replaceSourceId: id });
  if (!committed && !importController) main.dispatchEvent(new CustomEvent('pixieed:materials', { bubbles: true, detail: { changed: false, status: status.textContent } }));
  return committed === true;
}

async function removeMaterial(id) {
  const target = mediaSources.find((source) => source.id === id);
  if (!target) { materialNotice('削除する素材が見つかりません。'); return false; }
  if (mediaWritePending || itemWritePending || generationController || importController) {
    materialNotice('別の処理が終わってから素材を削除してください。'); return false;
  }
  const localTicket = { sourceId: id, sourceName: target.label || target.filename || '素材', sources: mediaSources,
    settings: mediaSettings, activeSourceId: activeSource?.id || '', ui: captureMaterialSettings() };
  mediaWritePending = true; renderAssets(); let committedWrite = false;
  try {
    const committed = await trackPending(removeToolOutputMaterial(record.id, id, { expectedRevision: record.revision || 0 }));
    committedWrite = true;
    materialUndoTicket = { ...localTicket, snapshot: committed.snapshot, revision: committed.revision };
    mediaSources = mediaSources.filter((source) => source.id !== id);
    outputItems = outputItems.map((item) => item.sourceId === id ? { ...item, sourceId: '' } : item);
    record.outputs = outputItems; record.mediaSources = mediaSources; record.mediaSettings = mediaSettings;
    if (id === 'legacy' && !mediaSources.length) record.mediaSource = null;
    record.materialInputState = mediaSources.length ? 'present' : 'empty'; record.revision = committed.revision;
    activeItem = outputItems.find((item) => item.id === activeItem?.id) || outputItems[0] || null;
    const selectedId = outputMaterialSelectionAfterRemoval(localTicket.sources, id, localTicket.activeSourceId);
    activeSource = mediaSources.find((source) => source.id === selectedId) || null;
    sourceSelect.value = activeSource?.id || '';
    fillSourceAndFormatControls({ preferredFormat: localTicket.ui.values.get('#output-format-select')?.value || activeItem?.extension });
    renderAssets(); updateSequenceControls(); renderOutputItems();
    if (activeSource) await selectMaterialAsset(activeSource.id, { settings: localTicket.ui, notify: false });
    else { stopTimelinePreview(); audio.pause(); video.pause(); rasterSettingsController?.abort(); releaseRasterPreview(); }
    status.textContent = mediaSources.length ? `${localTicket.sourceName}を削除しました。元に戻せます。` : '素材を削除しました。出力ファイルは保存されています。素材を追加して再作成できます。';
    main.dispatchEvent(new CustomEvent('pixieed:materials', { bubbles: true, detail: { changed: true, mutation: 'material-remove', status: status.textContent } }));
    return true;
  } catch (error) {
    materialNotice(committedWrite ? '素材の削除は保存されました。表示を更新できませんでした。画面を再読み込みして確認してください。'
      : error?.message || '素材を削除できませんでした。元の素材と出力はそのままです。');
    return committedWrite;
  } finally { mediaWritePending = false; renderAssets(); }
}

async function undoMaterialRemoval() {
  const ticket = materialUndoTicket;
  if (!ticket || ticket.revision !== record?.revision || mediaWritePending || itemWritePending || generationController || importController) return false;
  const pendingUi = captureMaterialSettings();
  mediaWritePending = true; renderAssets(); let committedWrite = false;
  try {
    const restored = await trackPending(restoreToolOutputMaterial(record.id, ticket.snapshot, { expectedRevision: ticket.revision }));
    committedWrite = true;
    materialUndoTicket = null;
    mediaSources = ticket.sources; mediaSettings = ticket.settings;
    record.mediaSources = ticket.snapshot.mediaSources; record.mediaSource = ticket.snapshot.mediaSource;
    record.mediaSettings = ticket.snapshot.mediaSettings; record.outputs = ticket.snapshot.outputs;
    if (ticket.snapshot.materialInputState === undefined) delete record.materialInputState;
    else record.materialInputState = ticket.snapshot.materialInputState;
    record.revision = restored.revision;
    outputItems = ticket.snapshot.outputs || outputItems;
    activeItem = outputItems.find((item) => item.id === activeItem?.id) || outputItems[0] || null;
    activeSource = mediaSources.find((source) => source.id === ticket.activeSourceId) || mediaSources[0] || null;
    sourceSelect.value = activeSource?.id || '';
    fillSourceAndFormatControls({ preferredFormat: ticket.ui.values.get('#output-format-select')?.value || activeItem?.extension });
    renderAssets(); updateSequenceControls(); renderOutputItems();
    const restoredUi = pendingUi.sourceId && pendingUi.sourceId === activeSource?.id ? pendingUi : ticket.ui;
    if (activeSource) await selectMaterialAsset(activeSource.id, { settings: restoredUi, notify: false });
    status.textContent = `${ticket.sourceName}を元に戻しました。`;
    main.dispatchEvent(new CustomEvent('pixieed:materials', { bubbles: true, detail: { changed: true, mutation: 'material-undo', status: status.textContent } }));
    return true;
  } catch (error) {
    if (!committedWrite) materialUndoTicket = null;
    materialNotice(committedWrite ? '元に戻す処理は保存されました。表示を更新できませんでした。画面を再読み込みして確認してください。'
      : error?.message || '素材を元に戻せませんでした。最新の状態を読み込み直してください。');
    return committedWrite;
  } finally { mediaWritePending = false; renderAssets(); }
}

async function selectMaterialAsset(id, { settings = null, notify = true } = {}) {
  const source = mediaSources.find((item) => item.id === id);
  if (!source || (notify && (mediaWritePending || itemWritePending || generationController || importController))) return false;
  const previousId = activeSource?.id;
  const pendingUi = settings || captureMaterialSettings();
  materialPreviewController?.abort();
  const previewController = new AbortController(); materialPreviewController = previewController;
  activeSource = source; sourceSelect.value = source.id;
  // Source selection never starts origin inference or generates a replacement output.
  rasterSettingsController?.abort(); rasterSettingsEpoch++; releaseRasterPreview();
  materialPreviewActive = true; stopTimelinePreview(); audio.pause(); video.pause();
  if (materialPreviewUrl) { URL.revokeObjectURL(materialPreviewUrl); materialPreviewUrl = null; }
  fillSourceAndFormatControls({ preferredFormat: pendingUi.values.get('#output-format-select')?.value || formatSelect.value });
  const frames = sourceFrames(source);
  if (frames.length) {
    const { width, height } = frames[0];
    rasterProfile = { sourceId: id, width, height, status: 'skip', canUseOrigin: false, preferredScale: 1 };
    pngBaseSize = { width, height };
    const startWidth = Number(pendingUi.values.get('#output-width')?.value) || width;
    const startHeight = Number(pendingUi.values.get('#output-height')?.value) || height;
    const animated = isAnimatedOutputFormat(formatSelect.value);
    setupScaleInput({ width, height, startScale: startWidth / width, startWidth, startHeight,
      kind: animated ? 'gif' : 'png', frameCount: animated ? frames.length : 1 });
    scaleSettings.hidden = false;
    scaleNote.textContent = '元の素材を保持し、保存時に出力サイズを反映します。';
  } else { rasterProfile = null; scaleSettings.hidden = true; }
  const values = new Map(pendingUi.values);
  if (!settings && previousId !== id) { values.delete('#output-fps'); values.delete('#output-fps-preset'); values.delete('#output-still-frame'); }
  restoreMaterialSettings({ ...pendingUi, values, itemId: activeItem?.id || '', sourceId: id });
  // A newly selected material starts on its first frame, independent of the old output's metadata.
  const requestedFrame = settings?.sourceId === id ? settings.values.get('#output-still-frame')?.value : previousId === id ? stillFrameSelect.value : '0';
  const frameIndex = Math.max(0, Math.min(frames.length - 1, Number(requestedFrame) || 0));
  if (frames.length) stillFrameSelect.value = String(frameIndex);
  for (const element of [image, audio, video, fileCard, timelineCanvas, timelinePlay]) element.hidden = true;
  if (notify) main.dispatchEvent(new CustomEvent('pixieed:materials', { bubbles: true, detail: { changed: true, mutation: 'material-selection' } }));
  if (frames.length) {
    timelineCanvas.hidden = false; timelinePlay.hidden = frames.length < 2;
    paintTimelineFrame(frameIndex);
  } else if (source.kind === 'video-source' && source.blob) {
    materialPreviewUrl = URL.createObjectURL(source.blob); video.controls = true; video.src = materialPreviewUrl; video.hidden = false;
  } else if (source.kind === 'audio-buffer') {
    const selectionEpoch = rasterSettingsEpoch;
    const { encodeImportedAudioWav } = await import('./audio-export.mjs?rev=20261024-free-tools-1');
    let blob;
    try { blob = await encodeImportedAudioWav(source, { signal: previewController.signal }); }
    catch (error) { if (error?.name === 'AbortError') return false; throw error; }
    if (previewController.signal.aborted || activeSource?.id !== id || selectionEpoch !== rasterSettingsEpoch || pageDisposed) return false;
    materialPreviewUrl = URL.createObjectURL(blob); audio.controls = true; audio.src = materialPreviewUrl; audio.hidden = false;
  } else {
    fileTitle.textContent = source.label || source.filename || '素材';
    fileDescription.textContent = source.kind === 'audio-song' ? '音楽の素材。保存する形式を選べます。' : '選択した元の素材'; fileCard.hidden = false;
  }
  updatePreviewControls();
  return true;
}

function captureOutputRecovery() {
  const settings = captureMaterialSettings();
  return { schemaVersion: 1, recordId: record?.id || '', revision: record?.revision ?? null,
    itemId: activeItem?.id || '', sourceId: activeSource?.id || '', selectedOutputIds: [...selectedOutputIds], previewKind: materialPreviewActive ? 'material' : 'output',
    settings: { itemId: settings.itemId, sourceId: settings.sourceId, values: [...settings.values] } };
}
function validateOutputRecovery(snapshot) { return validateDetailedRecovery(snapshot, MATERIAL_SETTING_SELECTORS); }
async function restoreOutputRecovery(snapshot) {
  validateOutputRecovery(snapshot);
  if (mediaWritePending || itemWritePending || generationController || importController) throw new Error('詳細出力の処理中は保存版を適用できません。');
  if ((record?.id || '') !== snapshot.recordId) throw new Error('別の出力作品へ復元することはできません。');
  if ((record?.revision ?? null) !== snapshot.revision) return { skipped: true, warning: '文章と素材一覧を復元しました。詳細素材は、より新しい端末保存を優先しました。未確定の処理を確認してください。' };
  const item = snapshot.itemId ? outputItems.find(item => item.id === snapshot.itemId) : null;
  const source = snapshot.sourceId ? mediaSources.find(source => source.id === snapshot.sourceId) : null;
  if ((snapshot.itemId && !item) || (snapshot.sourceId && !source)) throw new Error('保存時に選択していた出力・素材が見つかりません。');
  if(snapshot.selectedOutputIds.some(id=>!outputItems.some(item=>item.id===id)))throw new Error('一括保存の選択情報を確認できません。');
  if (item) setActiveItem(item);
  selectedOutputIds.clear();for(const id of snapshot.selectedOutputIds)selectedOutputIds.add(id);
  const settings = { ...snapshot.settings, values: new Map(snapshot.settings.values) };
  if (source && snapshot.previewKind === 'material') await selectMaterialAsset(source.id, { settings, notify: false });
  else restoreMaterialSettings(settings);
  renderAssets(); renderOutputItems();
  const unavailable = snapshot.settings.values.some(([selector, saved]) => saved && $(selector)?.tagName === 'SELECT' && $(selector).value !== saved.value);
  return unavailable ? { warning: '文章と素材を復元しました。一部の形式・選択肢が現在のブラウザーで使えません。設定を確認してください。' } : true;
}

Object.defineProperty(outputLayout, 'conversionActions', { value: Object.freeze({
  get busy() { return Boolean(mediaWritePending || itemWritePending || generationController || importController); },
  previewCapability: () => {
    const formatValue = String(formatSelect.value || '');
    const frames = sourceFrames(activeSource);
    const frameIndex = Math.max(0, Math.min(frames.length - 1, Number(stillFrameSelect.value) || 0));
    const frame = frames[frameIndex];
    const width = Number(widthInput.value); const height = Number(heightInput.value);
    const dimensionsRequired = frames.length > 0;
    let videoSizeError = '';
    const sourceContextMatches = Boolean(!dimensionsRequired || (activeSource && activeItem
      && (activeSource.id === activeItem.sourceId || rasterProfile?.sourceId === activeSource.id)));
    let dimensionsValid = !dimensionsRequired;
    let videoSizeValid = true;
    if (sourceContextMatches && frame && Number.isSafeInteger(width) && Number.isSafeInteger(height) && width > 0 && height > 0) {
      try {
        validateOutputDimensions({ width, height, format: formatValue, frameCount: frames.length,
          requiresIntegerEnlargement: isStaticOutputFormat(formatValue), originalSize: outputSourceOriginalSize(activeSource.id, frames),
          isIntegerEnlargement: isStaticOutputFormat(formatValue) ? isIntegerStaticImageEnlargement : null,
          maxEdge: MAX_IMAGE_EDGE, maxPixels: MAX_IMAGE_PIXELS });
        dimensionsValid = true;
      } catch { /* The native generator will show the detailed validation message. */ }
    }
    if (dimensionsRequired && ['mp4', 'webm'].includes(formatValue)) {
      try { validateVideoOutputSize({ width, height }, { mimeType: chooseAudioVideoMimeType()?.mimeType }); }
      catch (error) { videoSizeValid = false; videoSizeError = error?.message || ''; }
    }
    const formatAvailable = Boolean(activeSource && sourceFormats(activeSource).some(([value]) => value === formatValue));
    const rewardAvailable = typeof isRewardedOutputFormat !== 'function' || !isRewardedOutputFormat(formatValue) || canUseOutputReward('output.advanced-format');
    const originalSize = typeof outputSourceOriginalSize === 'function' ? outputSourceOriginalSize(activeSource?.id, frames) : { width: frame?.width || 0, height: frame?.height || 0 };
    const staticRewardAvailable = typeof isRewardedStaticImageSize !== 'function' || !dimensionsRequired || !isStaticOutputFormat(formatValue) || !frame
      || !isRewardedStaticImageSize(width, height, {
        policyEnabled: typeof outputRewardEnabled === 'function' ? outputRewardEnabled() : false, sourceWidth: originalSize.width, sourceHeight: originalSize.height
      }) || (typeof canUseOutputReward === 'function' && canUseOutputReward('output.static-image-upscale'));
    const selectedMusic = typeof selectedMusicSource === 'function' ? selectedMusicSource() : null;
    const audioVideoMusicAvailable = activeSource?.kind !== 'audio-video' || Boolean(selectedMusic?.song || selectedMusic?.kind === 'audio-buffer');
    const audioVideoSourceMatches = Boolean(!dimensionsRequired || (activeSource && activeItem
      && (activeSource.id === activeItem.sourceId || rasterProfile?.sourceId === activeSource.id)));
    const supported = Boolean(record && activeItem && activeSource && sourceSelect.value === activeSource.id
      && audioVideoSourceMatches && !record.metadata?.previewOnly && !activeItem.metadata?.previewOnly
      && formatAvailable && rewardAvailable && staticRewardAvailable && audioVideoMusicAvailable
      && (!dimensionsRequired || (frame && dimensionsValid && videoSizeValid))
      && !(typeof mediaWritePending !== 'undefined' && (mediaWritePending || itemWritePending || generationController || importController)));
    const automatic = supported && dimensionsRequired && ['png','jpeg','webp'].includes(formatValue)
      && readonlyPreviewBounds(frame,width,height,frames.length).automatic;
    const reason = supported ? (automatic ? '' : '実際の出力を作成してプレビューします。大きな素材では完了まで時間がかかる場合があります。')
      : (record?.metadata?.previewOnly || activeItem?.metadata?.previewOnly ? 'プレビュー専用の出力項目は再変換できません。'
        : !formatAvailable ? '選択した形式はこの素材では作成できません。形式と素材の選択を確認してください。'
          : !videoSizeValid ? videoSizeError || 'この動画形式では選択したサイズを使えません。'
            : !dimensionsValid ? '出力サイズが形式または素材のサイズ条件を満たしていません。'
            : !rewardAvailable || !staticRewardAvailable ? '選択した形式や出力サイズの利用条件を満たしていません。'
              : !audioVideoMusicAvailable ? '画像と音楽を選択すると動画をプレビューできます。'
                : '素材・出力項目の対応または処理状態を確認してください。');
    return { supported, automatic, reason, format: formatValue };
  },
  async previewOutput({ signal, pendingFps = false, pendingSize = false } = {}) {
    const capability = outputLayout.conversionActions.previewCapability();
    if (!capability.supported) throw new Error(capability.reason);
    const formatValue = capability.format;
    const epoch = ++readonlyOutputPreviewEpoch;
    const sourceId = activeSource.id; const itemId = activeItem.id;
    const frames = [...sourceFrames(activeSource)];
    const frameIndex = Math.max(0, Math.min(frames.length - 1, Number(stillFrameSelect.value) || 0));
    const width = Number(widthInput.value); const height = Number(heightInput.value);
    const capturedSource = { ...activeSource, mediaSource: activeSource.mediaSource ? { ...activeSource.mediaSource, frames } : activeSource.mediaSource };
    const previousItem = activeItem;
    const baseName = filename.value || outputBaseName(previousItem.filename, previousItem.extension);
    const autoDrawingName = activeSource.id === previousItem.sourceId && isAutoDrawingFilename({
      source: record.source, filename: previousItem.filename, metadata: previousItem.metadata, extension: previousItem.extension
    });
    const nextFilename = sanitizeOutputFilename(resolveOutputFilename({ autoName: autoDrawingName,
      metadata: previousItem.metadata, width, height, extension: formatValue, baseName }), formatValue);
    const controller = new AbortController();
    const relayAbort = () => controller.abort();
    signal?.addEventListener('abort', relayAbort, { once: true });
    if (signal?.aborted) controller.abort();
    const stale = () => pageDisposed || epoch !== readonlyOutputPreviewEpoch || sourceId !== activeSource?.id || itemId !== activeItem?.id;
    const abortIfStale = () => { if (stale()) controller.abort(); };
    abortIfStale();
    try {
    const encoderContext = captureOutputEncoderContext(capturedSource, formatValue,
      dimensionsRequiredForFormat(formatValue, capturedSource) ? { width, height } : null, { onProgress: () => {} });
    let baseContext = Object.freeze({ ...encoderContext, selectedFrame: frameIndex });
    if (pendingFps && frames.length > 1) {
      const fpsOptions = formatValue === 'gif' ? { minDelayMs: 20, maxDelayMs: 655350 } : { minDelayMs: 1, maxDelayMs: 3600000 };
      const delayMs = outputFpsToDelayMs(Number(fpsInput.value), fpsOptions);
      const fpsFrames = baseContext.frames.map((frame) => ({ ...frame, delayMs }));
      const source = { ...baseContext.source, mediaSource: { ...baseContext.source.mediaSource, frames: fpsFrames } };
      baseContext = Object.freeze({ ...baseContext, source, frames: fpsFrames, playbackRate: 1 });
    }
    const snapshot = Object.freeze({ format: formatValue, filename: nextFilename });
    let outputInfo = null;
      const preview = await runReadonlyPreview(snapshot, async () => {
        const result = await createOutputBlob(baseContext, controller);
        abortIfStale();
        if (controller.signal.aborted) throw new DOMException('プレビューを中止しました。', 'AbortError');
        outputInfo = result.metadata ? { width: result.metadata.width, height: result.metadata.height, durationSeconds: result.metadata.durationSeconds } : null;
        return result.blob;
      }, controller.signal);
      return { ...preview, outputInfo };
    } finally { signal?.removeEventListener('abort', relayAbort); }
  },
  getMaterialState: materialState,
  captureRecovery: captureOutputRecovery, validateRecovery: validateOutputRecovery, restoreRecovery: restoreOutputRecovery,
  addFiles: addMaterialFiles,
  replaceFiles: replaceMaterialFiles,
  removeAsset: removeMaterial,
  selectAsset: selectMaterialAsset,
  undoRemove: undoMaterialRemoval,
  applyFps: applySelectedFps, applySize: applySelectedSize, generate: generateOutputItem,
}) });
renderOutputCapabilities();
refreshScaleLimits();
// Entry awaits restoration before revealing the workspace. The module still mounts once.
export const outputPageReady = mount();
