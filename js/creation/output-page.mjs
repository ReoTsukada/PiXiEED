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
import { boundedPreviewDimensions, createBoundedRasterPreview, fitOutputFrames, importOutputFiles, resolveRasterPreviewDimensions } from './output-import.mjs?rev=20261214-heic-import-1';
import { getEffectiveOutputFps, getOutputTiming, outputFpsToDelayMs } from './output-timing.mjs?rev=20261009-fps-1';
import { inferIntegerPixelScale, resizeRgbaNearest, shouldAutoSelectPixelOrigin, verifyPixelScaleClaim } from './output-render.mjs?rev=20261104-output-controller-1';
import { createOutputPreviewFit } from './output-preview-fit.mjs?rev=20261009-display-fit-5';
import { hasSiteReward, isSiteRewardPolicyEnabled, requireSiteReward } from '../ads/site-reward.mjs?rev=20261024-free-tools-1';
import { isRewardedOutputFormat, resolveOutputBatchSelection, triggerOutputBatchDownload, OUTPUT_FREE_BATCH_LIMIT, OUTPUT_REWARD_BATCH_LIMIT } from './output-reward-policy.mjs?rev=20261016-color-capability-1';
import { isIntegerStaticImageEnlargement, isRewardedStaticImageSize, resolveStaticImageMaxScale, STATIC_IMAGE_FREE_LONG_EDGE, STATIC_IMAGE_REWARD_LONG_EDGE } from './static-output-policy.mjs?rev=20261024-free-tools-1';
import { isAutoDrawingFilename, resolveOutputFilename } from './output-filename.mjs?rev=20261016-auto-dimensions-2';
import { socialOutputUrl } from '../social/tool-handoff.mjs?rev=20261211-compact-social-handoff-1';
import { describeOutputMaterialState, replaceOutputMaterialSource, outputMaterialSelectionAfterRemoval } from './output-material-state.mjs?rev=20261101-direct-material-1';
import { runReadonlyPreview, readonlyPreviewBounds } from './conversion-readonly-preview.mjs?rev=20261105-video-size-1';
import { validateVideoOutputSize } from './video-output-size.mjs?rev=20261105-video-size-1';
import { MAX_PIXEL_IMAGE_EDGE, MAX_PIXEL_IMAGE_PIXELS } from '../pixel-scale.mjs';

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
}

function audioBufferSource() {
  const source = selectedMusicSource();
  return source?.kind === 'audio-buffer' ? source : null;
}

function updateMusicPlayControl() {
  if (!musicTotalPlaysControl) return;
  const musicSources = availableMusicSources();
  const musicSource = selectedMusicSource();
  const hasMusic = Boolean(musicSource);
  const hasVideoFormat = isVideoFormat() && Boolean(chooseAudioVideoMimeType());
  const songSeconds = musicDurationSeconds(musicSource);
  const musicViaWav = Boolean(musicSource?.song && activeSource?.kind !== 'audio-video');
  const maximumSeconds = musicViaWav ? 118.8 : 120;
  const maximumPlays = songSeconds > 0 ? Math.max(1, Math.min(8, Math.floor(maximumSeconds / songSeconds))) : 8;
  const visible = hasMusic && hasVideoFormat;
  if (musicSourceSelect) {
    musicSourceSelect.replaceChildren();
    for (const source of musicSources) {
      const option = document.createElement('option'); option.value = source.id;
      option.textContent = source.label || (source.kind === 'audio-buffer' ? '読み込んだ音声' : '曲の音声');
      musicSourceSelect.append(option);
    }
    musicSourceSelect.value = musicSource?.id || '';
    musicSourceField.hidden = !visible || musicSources.length < 2;
    musicSourceSelect.disabled = mediaWritePending || itemWritePending || Boolean(generationController) || Boolean(importController) || !visible;
  }
  if (musicTotalPlaysField) musicTotalPlaysField.hidden = !visible;
  musicTotalPlaysControl.hidden = !visible;
  if (musicTotalPlaysHelp) musicTotalPlaysHelp.hidden = !visible;
  if (audioSettings) audioSettings.hidden = !visible;
  musicTotalPlaysControl.disabled = mediaWritePending || itemWritePending || Boolean(generationController) || Boolean(importController) || !visible;
  for (const option of [...musicTotalPlaysControl.options]) option.disabled = Number(option.value) > maximumPlays;
  const selectedPlays = Math.max(1, Math.min(maximumPlays, Number(mediaSettings.musicTotalPlays) || 1));
  if (hasMusic) {
    mediaSettings.musicSourceId = musicSource.id;
    musicTotalPlaysControl.value = String(selectedPlays);
    audioDetails.textContent = [musicSource.label, songSeconds > 0 ? `${songSeconds.toFixed(2)}秒` : ''].filter(Boolean).join(' · ');
  }
}

function outputMime(formatValue) {
  if (isNativeAudioFormat(formatValue)) return listAudioOutputFormats().find(choice => choice.value === formatValue && choice.available)?.mimeType.split(';')[0] || '';
  return ({ png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', gif: 'image/gif', apng: 'image/apng', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm' })[formatValue] || '';
}

async function renderSongAudioSource(source, totalPlays, signal) {
  if (!source?.song) throw new TypeError('音楽素材を読み込めません。');
  const { renderAudioWav } = await import('./audio-export.mjs?rev=20261024-free-tools-1');
  if (signal?.aborted) throw new DOMException('動画の作成を中止しました。', 'AbortError');
  const rendered = await renderAudioWav(source.song, { loops: totalPlays });
  if (signal?.aborted) throw new DOMException('動画の作成を中止しました。', 'AbortError');
  const AudioContextImpl = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContextImpl) throw new Error('このブラウザーでは音楽を動画に合成できません。画像と曲の元データは保持されています。');
  const context = new AudioContextImpl();
  try {
    const decoded = await context.decodeAudioData(await rendered.blob.arrayBuffer());
    const frames = Math.min(decoded.length, Math.ceil(rendered.seconds * decoded.sampleRate));
    return {
      sampleRate: decoded.sampleRate,
      durationSeconds: frames / decoded.sampleRate,
      channels: Array.from({ length: Math.min(2, decoded.numberOfChannels) }, (_, channel) => decoded.getChannelData(channel).slice(0, frames))
    };
  } finally { if (context.state !== 'closed') { try { await context.close(); } catch {} } }
}

function setActiveItem(item) {
  const previousFileUrl = fileUrl;
  const previousSourceUrl = sourceUrl;
  activeItem = item;
  setPreviewZoom(1);
  const foundSource = mediaSources.find((source) => source.id === item.sourceId);
  activeSource = foundSource || (record.materialInputState ? null : mediaSources[0] || null);
  record.mime = item.mime; record.extension = item.extension; record.filename = item.filename; record.blob = item.blob;
  item.metadata = { ...(record.metadata || {}), ...(item.metadata || {}) };
  record.currentMetadata = item.metadata;
  jpegQuality.value = String(item.metadata?.jpegQuality || 90);
  jpegQualityValue.value = `${jpegQuality.value}%`;
  jpegQualityValue.textContent = `${jpegQuality.value}%`;
  record.mediaSource = activeSource?.mediaSource || (activeSource?.kind === 'rgba-frames' ? activeSource.mediaSource : null) || null;
  currentBlob = item.blob;
  fileUrl = URL.createObjectURL(item.blob);
  if (previousFileUrl && previousFileUrl !== previousSourceUrl) URL.revokeObjectURL(previousFileUrl);
  if (previousSourceUrl) URL.revokeObjectURL(previousSourceUrl);
  sourceUrl = URL.createObjectURL(record.sourceBlob);
  pageTitle.textContent = record.title || '出力ファイル';
  format.textContent = displayFormat(record);
  fileExtension.textContent = record.extension.toUpperCase();
  extension.textContent = `.${item.extension}`;
  filename.value = outputBaseName(item.filename, item.extension);
  filename.setAttribute('aria-label', `ファイル名（.${item.extension}は固定）`);
  returnLink.href = record.returnUrl;
  displayMetadata(record, item.blob, item.metadata?.outputWidth || item.metadata?.width, item.metadata?.outputHeight || item.metadata?.height);
  setMedia(record);
  syncFilename();
  updateSocialDraftLink();
  updateSettingsSummaries();
}

function renderOutputItems() {
  outputItemsList.replaceChildren();
  for (const id of selectedOutputIds) if (!outputItems.some((item) => item.id === id)) selectedOutputIds.delete(id);
  for (const item of outputItems) {
    let url = generatedDownloadUrls.get(item.id);
    if (!url || item.__urlBlob !== item.blob) {
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(item.blob); generatedDownloadUrls.set(item.id, url); item.__urlBlob = item.blob;
    }
    const row = document.createElement('div'); row.className = 'output-item'; row.setAttribute('role', 'listitem'); row.setAttribute('aria-current', String(item.id === activeItem?.id));
    const select = document.createElement('button'); select.type = 'button'; select.className = 'output-item__select'; select.setAttribute('aria-label', `編集: ${item.filename}`);
    select.disabled = Boolean(itemWritePending || mediaWritePending || generationController);
    const type = document.createElement('strong'); type.textContent = item.extension.toUpperCase();
    const name = document.createElement('span'); name.textContent = item.filename;
    select.append(type, name); select.addEventListener('click', () => activateItem(item.id));
    const includeLabel = document.createElement('label'); includeLabel.className = 'output-item__include';
    const include = document.createElement('input'); include.type = 'checkbox'; include.checked = selectedOutputIds.has(item.id);
    include.setAttribute('aria-label', `まとめて保存に含める: ${item.filename}`);
    include.addEventListener('change', () => {
      if (include.checked) selectedOutputIds.add(item.id); else selectedOutputIds.delete(item.id);
      renderBatchSaveState();
    });
    includeLabel.append(include, document.createTextNode('一括'));
    const save = document.createElement('a'); save.className = 'output-item__download'; save.href = url; save.download = item.filename; save.textContent = '保存'; save.setAttribute('aria-label', `${item.filename}をダウンロード`);
    save.addEventListener('click', () => { status.textContent = 'ダウンロードを開始しました。完了はブラウザーの保存先で確認してください。'; trackSave(item); });
    row.append(select, includeLabel, save); outputItemsList.append(row);
  }
  deleteOutputItem.disabled = itemWritePending || mediaWritePending || Boolean(generationController) || outputItems.length <= 1;
  copyOutputItem.disabled = itemWritePending || mediaWritePending || Boolean(generationController) || outputItems.length >= 12;
  addOutputItem.disabled = itemWritePending || mediaWritePending || Boolean(generationController) || outputItems.length >= 12;
  renderBatchSaveState();
  updateSettingsSummaries();
}

import {syncSpriteOutput} from './output-sprites.mjs?rev=phase11-1';
function fillSourceAndFormatControls({ preferredFormat = activeItem?.extension } = {}) {
  syncSpriteOutput(activeSource,$('#output-file-settings'),()=>activeSource);
  sourceSelect.replaceChildren();
  for (const source of mediaSources) {
    const option = document.createElement('option'); option.value = source.id; option.textContent = source.label; sourceSelect.append(option);
  }
  sourceSelect.value = activeSource?.id || '';
  sourceSelect.hidden = mediaSources.length <= 1;
  sourceLabel.hidden = mediaSources.length <= 1;
  const formats = sourceFormats(activeSource);
  formatSelect.replaceChildren();
  for (const [value, label] of formats) {
    const option = document.createElement('option'); option.value = value; option.textContent = `${label}（.${value}）`; formatSelect.append(option);
  }
  if (activeSource?.kind === 'audio-buffer') {
    for (const choice of listAudioOutputFormats().filter(choice => !choice.available)) {
      const option = document.createElement('option'); option.value = choice.value; option.disabled = true; option.textContent = `${choice.label}（非対応）`; option.title = choice.reason; formatSelect.append(option);
    }
  }
  formatSelect.value = formats.some(([value]) => value === preferredFormat) ? preferredFormat : formats[0]?.[0] || '';
  formatButton.textContent = `.${formatSelect.value || activeItem?.extension || ''} ⌄`;
  formatButton.hidden = formats.length <= 1;
  createVideoButton.hidden = !isVideoFormat();
  formatHelp.hidden = formats.length <= 1;
  addOutputItem.hidden = formats.length === 0;
  copyOutputItem.hidden = formats.length === 0;
  deleteOutputItem.hidden = formats.length === 0;
  updateFormatSettings();
  formatPicker.hidden = true;
  formatButton.setAttribute('aria-expanded', 'false');
  updateMusicPlayControl();
  updateSequenceControls();
  const previewOnly = Boolean(record?.metadata?.previewOnly || activeItem?.metadata?.previewOnly);
  if (previewOnly) {
    formatButton.hidden = true; formatSelect.disabled = true; formatPicker.hidden = true;
    addOutputItem.hidden = copyOutputItem.hidden = deleteOutputItem.hidden = true;
    applySettings.disabled = true; scaleSettings.hidden = true; animationSettings.hidden = audioSettings.hidden = true;
    createVideoButton.hidden = true;
  }
  updateSettingsSummaries();
}

function frameDuration(frames) { return getOutputTiming(frames, { format: 'video' }).sourceDurationMs; }

function effectiveFrameDelay(frame, formatValue = formatSelect.value, rate = Number(mediaSettings.playbackRate) || 1) {
  const target = formatValue === 'gif' ? 'gif' : formatValue === 'apng' ? 'apng' : 'video';
  return getOutputTiming([frame], { format: target, playbackRate: rate }).previewDelaysMs[0];
}

function stopTimelinePreview() {
  if (timelineTimer !== null) clearTimeout(timelineTimer);
  timelineTimer = null;
  timelinePlay.setAttribute('aria-pressed', 'false');
  timelinePlay.textContent = 'コマ送りを再生';
}

function paintTimelineFrame(index) {
  const frames = sourceFrames();
  if (!frames.length) return;
  timelineFrameIndex = Math.max(0, Math.min(frames.length - 1, index));
  const frame = frames[timelineFrameIndex];
  const dimensions = boundedPreviewDimensions(frame.width, frame.height);
  const previewFrame = dimensions.width === frame.width && dimensions.height === frame.height
    ? frame : resizeRgbaNearest(frame, dimensions.width, dimensions.height, { maxEdge: 1536, maxPixels: 2_000_000 });
  setPreviewSourceDimensions(timelineCanvas, frame.width, frame.height);
  timelineCanvas.width = previewFrame.width; timelineCanvas.height = previewFrame.height;
  const context = timelineCanvas.getContext('2d');
  context?.putImageData(new ImageData(new Uint8ClampedArray(previewFrame.data), previewFrame.width, previewFrame.height), 0, 0);
}

function playTimelineNext() {
  const frames = sourceFrames();
  if (frames.length < 2) return;
  const rate = Number(mediaSettings.playbackRate) || 1;
  timelineFrameIndex += 1;
  if (timelineFrameIndex >= frames.length) {
    const loops = Number(mediaSettings.totalPlays) || 0;
    const currentLoops = Number(timelinePlay.dataset.loop || 0) + 1;
    timelinePlay.dataset.loop = String(currentLoops);
    if (loops > 0 && currentLoops >= loops) { stopTimelinePreview(); timelinePlay.dataset.loop = '0'; return; }
    timelineFrameIndex = 0;
  }
  paintTimelineFrame(timelineFrameIndex);
  const delay = effectiveFrameDelay(frames[timelineFrameIndex], formatSelect.value, rate);
  timelineTimer = setTimeout(playTimelineNext, delay);
}

function updateSequenceControls() {
  const frames = sourceFrames();
  const isSequence = frames.length > 1;
  const formatValue = formatSelect.value;
  sequenceSettings.hidden = !isSequence || !['gif', 'apng', 'mp4', 'webm'].includes(formatValue);
  const settingsDisabled = mediaWritePending || itemWritePending || Boolean(generationController) || Boolean(importController);
  fpsInput.disabled = settingsDisabled || !isSequence;
  applyFps.disabled = settingsDisabled || !isSequence;
  if (!isSequence) { animationSettings.hidden = activeItem?.extension !== 'gif' && activeItem?.extension !== 'apng'; updateSettingsSummaries(); return; }
  animationSettings.hidden = false;
  const targetFormat = formatValue === 'gif' ? 'gif' : formatValue === 'apng' ? 'apng' : 'video';
  const fps = getEffectiveOutputFps(frames, { format: targetFormat, playbackRate: Number(mediaSettings.playbackRate) || 1 });
  const fpsText = fps === null ? '' : Number(fps.toPrecision(8)).toString();
  fpsInput.value = fpsText;
  fpsCurrent.textContent = fps === null ? '可変' : `現在 ${fpsText} FPS`;
  fpsInput.min = String(targetFormat === 'gif' ? 1000 / 655350 : 1000 / 3600000);
  fpsInput.max = String(targetFormat === 'gif' ? 50 : 1000);
  fpsHelp.textContent = fps === null
    ? 'この素材は可変FPSです。数値を全コマに適用すると統一できます。'
    : targetFormat === 'gif'
      ? 'GIFは20〜655,350msを10ms単位で記録します。'
      : targetFormat === 'video'
        ? '動画の映像コマは最大60fpsで記録します。短いコマは記録間隔で近似されます。音声は元の速度で再生します。'
        : 'APNGは1ms以上のコマ時間で記録します。';
  const animatedFormat = ['gif', 'apng'].includes(formatValue);
  loopField.hidden = !animatedFormat;
  const loopValue = Number(mediaSettings.totalPlays ?? activeSource?.mediaSource?.totalPlays ?? activeSource?.mediaSource?.loopCount ?? 0);
  for (const option of [...loopCount.options]) if (option.dataset.original === 'true') option.remove();
  if (![0, 1, 2, 3].includes(loopValue)) {
    const option = new Option(`元ファイルと同じ（${loopValue === 0 ? '無限' : `${loopValue}回`}）`, String(loopValue)); option.dataset.original = 'true'; loopCount.add(option, 0);
  }
  loopCount.value = String(loopValue);
  const rate = Number(mediaSettings.playbackRate) || 1;
  const onePassSeconds = getOutputTiming(frames, { format: ['gif', 'apng'].includes(formatValue) ? formatValue : 'video', playbackRate: rate }).durationMs / 1000;
  const musicSource = ['mp4', 'webm'].includes(formatValue) ? selectedMusicSource() : null;
  const musicPlays = Math.max(1, Math.min(8, Number(mediaSettings.musicTotalPlays) || 1));
  const videoDuration = musicSource ? musicDurationSeconds(musicSource) * musicPlays : onePassSeconds;
  sequenceSummary.textContent = musicSource
    ? `1巡 ${onePassSeconds.toFixed(2)}秒 · 動画は音楽${musicPlays}回の終わり（約${videoDuration.toFixed(2)}秒）で終了。映像FPSを変えても音楽の速度と音程は変わりません。動画は最大60fpsで記録するため、短いコマはブラウザーの記録間隔で近似されます。`
    : ['mp4', 'webm'].includes(formatValue)
      ? `1巡 ${onePassSeconds.toFixed(2)}秒 · 動画は1巡で終了します。最大60fpsで記録するため、短いコマはブラウザーの記録間隔で近似されます。`
      : formatValue === 'gif'
        ? `1巡 ${onePassSeconds.toFixed(2)}秒 · GIFは20〜655,350msを10ms単位で書き出します。`
        : `1巡 ${onePassSeconds.toFixed(2)}秒 · APNGは1ms以上のコマ時間で書き出します。`;
  animationDetails.textContent = `${frames.length}コマ · 1巡 ${onePassSeconds.toFixed(2)}秒 · 画面操作でプレビューできます。`;
  timelinePlay.hidden = !(activeSource?.id.startsWith('local-images') && isSequence && ['png', 'jpeg', 'svg'].includes(activeItem?.extension));
  timelineCanvas.hidden = timelinePlay.hidden;
  if (!timelineCanvas.hidden) {
    image.hidden = true;
    paintTimelineFrame(timelineFrameIndex);
  }
  updateSettingsSummaries();
}

function renderAssets() {
  for (const url of assetPreviewUrls) URL.revokeObjectURL(url);
  assetPreviewUrls = [];
  assetsList.replaceChildren();
  const controlsDisabled = mediaWritePending || Boolean(generationController) || Boolean(importController);
  addAssetsButton.disabled = controlsDisabled;
  const imageSources = mediaSources.filter((source) => source.kind === 'rgba-frames' && source.id.startsWith('local-images'));
  const audioSources = mediaSources.filter((source) => source.kind === 'audio-buffer');
  const videoSources = mediaSources.filter((source) => source.kind === 'video-source');
  const localAssets = [...imageSources, ...audioSources, ...videoSources];
  assetsSection.hidden = !localAssets.length && !record?.materialInputState;
  if (!localAssets.length) {
    if (record?.materialInputState) assetsNote.textContent = '素材がありません。追加して出力を作成できます。保存済みの出力ファイルはそのまま利用できます。';
    return;
  }
  for (const source of imageSources) {
    const frames = source.mediaSource.frames;
    frames.forEach((frame, index) => {
      const row = document.createElement('div'); row.className = 'output-asset-row';
      const name = document.createElement('span'); name.className = 'output-asset-row__name'; name.textContent = frame.name || `${source.label} · ${index + 1}`;
      const controls = document.createElement('div'); controls.className = 'output-asset-row__controls';
      const move = (delta) => {
        const nextIndex = index + delta; if (nextIndex < 0 || nextIndex >= frames.length) return;
        const nextFrames = frames.slice(); [nextFrames[index], nextFrames[nextIndex]] = [nextFrames[nextIndex], nextFrames[index]];
        void persistMediaSources(mediaSources.map((item) => item.id === source.id ? { ...item, mediaSource: { ...item.mediaSource, frames: nextFrames } } : item));
      };
      const up = document.createElement('button'); up.type = 'button'; up.textContent = '↑'; up.setAttribute('aria-label', `${name.textContent}を前へ`); up.disabled = index === 0;
      const down = document.createElement('button'); down.type = 'button'; down.textContent = '↓'; down.setAttribute('aria-label', `${name.textContent}を後ろへ`); down.disabled = index === frames.length - 1;
      up.disabled ||= controlsDisabled; down.disabled ||= controlsDisabled;
      up.addEventListener('click', () => move(-1)); down.addEventListener('click', () => move(1)); controls.append(up, down);
      if (frames.length > 1) {
        const duration = document.createElement('input'); duration.type = 'number'; duration.min = String(1000 / 3600000); duration.max = '1000'; duration.step = 'any'; duration.value = String(Number((1000 / (frame.delayMs || 500)).toPrecision(12))); duration.inputMode = 'decimal';
        duration.dataset.currentFps = duration.value;
        duration.setAttribute('aria-label', `${name.textContent}のFPS`);
        duration.disabled = controlsDisabled;
        duration.addEventListener('change', () => {
          const fps = Number(duration.value);
          if (fps === Number(duration.dataset.currentFps)) return;
          let delayMs;
          try { delayMs = outputFpsToDelayMs(fps); }
          catch { status.textContent = 'FPSは0.000278〜1000の範囲で指定してください。'; renderAssets(); return; }
          const nextFrames = frames.map((entry, i) => i === index ? { ...entry, delayMs } : entry);
          void persistMediaSources(mediaSources.map((item) => item.id === source.id ? { ...item, mediaSource: { ...item.mediaSource, frames: nextFrames } } : item));
        });
        controls.append(duration);
      }
      const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '削除'; remove.setAttribute('aria-label', `${name.textContent}を削除`); remove.disabled = frames.length <= 1;
      remove.disabled ||= controlsDisabled;
      remove.addEventListener('click', () => {
        if (frames.length <= 1) return;
        const nextFrames = frames.filter((_, i) => i !== index);
        void persistMediaSources(mediaSources.map((item) => item.id === source.id ? { ...item, label: `画像 (${nextFrames.length}コマ)`, mediaSource: { ...item.mediaSource, frames: nextFrames } } : item));
      });
      controls.append(remove); row.append(name, controls); assetsList.append(row);
    });
  }
  for (const source of audioSources) {
    const row = document.createElement('div'); row.className = 'output-asset-row';
    const name = document.createElement('span'); name.className = 'output-asset-row__name'; name.textContent = `${source.label} · ${source.durationSeconds.toFixed(1)}秒 · ${source.channels.length === 1 ? 'モノラル' : 'ステレオ'} ${source.sampleRate}Hz`;
    const controls = document.createElement('div'); controls.className = 'output-asset-row__controls';
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '削除'; remove.setAttribute('aria-label', `${source.label}を削除`);
    remove.disabled = outputItems.some((item) => item.sourceId === source.id);
    remove.disabled ||= controlsDisabled;
    remove.addEventListener('click', () => void persistMediaSources(mediaSources.filter((item) => item.id !== source.id)));
    const replace = document.createElement('button'); replace.type = 'button'; replace.textContent = '置き換え'; replace.setAttribute('aria-label', `${source.label}を別の音声に置き換え`); replace.disabled = controlsDisabled;
    replace.addEventListener('click', () => replacementInput.click());
    controls.append(remove, replace); row.append(name, controls); assetsList.append(row);
  }
  for (const source of videoSources) {
    const row = document.createElement('div'); row.className = 'output-asset-row';
    const name = document.createElement('span'); name.className = 'output-asset-row__name'; name.textContent = `${source.label} · ${source.durationSeconds.toFixed(1)}秒 · ${source.width}×${source.height}`;
    const sourceVideo = document.createElement('video'); sourceVideo.className = 'output-asset-row__video-preview'; sourceVideo.controls = true; sourceVideo.playsInline = true; sourceVideo.preload = 'metadata'; sourceVideo.setAttribute('aria-label', `${source.label}の動画プレビュー`);
    const previewUrl = URL.createObjectURL(source.blob); assetPreviewUrls.push(previewUrl); sourceVideo.src = previewUrl;
    const controls = document.createElement('div'); controls.className = 'output-asset-row__controls';
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '削除'; remove.setAttribute('aria-label', `${source.label}を削除`);
    remove.disabled = controlsDisabled || outputItems.some((item) => item.sourceId === source.id);
    remove.addEventListener('click', () => void persistMediaSources(mediaSources.filter((item) => item.id !== source.id)));
    controls.append(remove); row.append(name, sourceVideo, controls); assetsList.append(row);
  }
  const frames = imageSources.reduce((all, source) => [...all, ...source.mediaSource.frames], []);
  assetsNote.textContent = frames.length > 1 ? `↑↓で順番を変更 · 各コマのFPSを編集 · 合計 ${((frameDuration(frames) / 1000) / (Number(mediaSettings.playbackRate) || 1)).toFixed(2)}秒` : '画像は元の縦横比を保って読み込みました。';
}

const MATERIAL_SETTING_SELECTORS = [
  '#output-format-select', '#output-filename', '#output-width', '#output-height', '#output-scale', '#output-aspect-lock',
  '#output-fps', '#output-fps-preset', '#output-loop-count', '#output-music-source', '#output-music-total-plays',
  '#output-jpeg-background', '#output-jpeg-quality', '#output-png-background-mode', '#output-png-background',
  '#output-gif-background-mode', '#output-gif-background', '#output-still-frame',
];

function captureMaterialSettings() {
  return {
    itemId: activeItem?.id || '', sourceId: activeSource?.id || '',
    values: new Map(MATERIAL_SETTING_SELECTORS.map((selector) => {
      const element = $(selector); return [selector, element ? { value: element.value, checked: element.type === 'checkbox' ? element.checked : undefined } : null];
    })),
  };
}

function restoreMaterialSettings(snapshot) {
  if (!snapshot || snapshot.itemId !== activeItem?.id || snapshot.sourceId !== activeSource?.id) return false;
  const formatValue = snapshot.values.get('#output-format-select')?.value;
  if ([...formatSelect.options].some((option) => option.value === formatValue && !option.disabled)) formatSelect.value = formatValue;
  updateFormatSettings(); updateMusicPlayControl();
  for (const [selector, saved] of snapshot.values) {
    if (!saved || selector === '#output-format-select') continue;
    const element = $(selector); if (!element) continue;
    if (element.tagName === 'SELECT') {
      if ([...element.options].some((option) => option.value === saved.value && !option.disabled)) element.value = saved.value;
      continue;
    }
    if (element.type === 'checkbox') { element.checked = saved.checked; continue; }
    // Keep even an invalid pending number visible; normal save validation explains it.
    element.value = saved.value;
  }
  formatButton.textContent = `.${formatSelect.value || activeItem?.extension || ''} ⌄`;
  createVideoButton.hidden = !isVideoFormat();
  jpegQualityValue.value = `${jpegQuality.value}%`; jpegQualityValue.textContent = `${jpegQuality.value}%`;
  updateFormatSettings(); updateSettingsSummaries();
  return true;
}

async function persistMediaSources(nextSources, nextSettings = mediaSettings, { mutation = 'materials' } = {}) {
  if (!record || mediaWritePending || itemWritePending || generationController) {
    status.textContent = '別の出力処理中です。終わってからもう一度操作してください。';
    return false;
  }
  const editableSettings = captureMaterialSettings();
  mediaWritePending = true; renderAssets();
  try {
    const saved = await trackPending(saveToolOutputMedia(record.id, nextSources, nextSettings, { expectedRevision: record.revision || 0 }));
    materialUndoTicket = null;
    mediaSources = saved.mediaSources; mediaSettings = saved.mediaSettings;
    record.revision = saved.revision;
    activeSource = mediaSources.find((source) => source.id === activeSource?.id) || mediaSources[0] || null;
    record.mediaSources = mediaSources; record.mediaSettings = mediaSettings; record.mediaSource = activeSource?.mediaSource || null;
    record.materialInputState = mediaSources.length ? 'present' : 'empty';
    fillSourceAndFormatControls({ preferredFormat: editableSettings.values.get('#output-format-select')?.value || activeItem?.extension });
    renderAssets(); updateSequenceControls(); updateMusicPlayControl();
    if (activeSource) await selectMaterialAsset(activeSource.id, { settings: editableSettings, notify: false });
    status.textContent = '素材の並びと設定を保存しました。出力ファイルは次の作成時に反映します。';
    main.dispatchEvent(new CustomEvent('pixieed:materials', { bubbles: true, detail: { changed: true, mutation, status: status.textContent } }));
    return true;
  } catch (error) {
    status.textContent = error?.message || '素材設定を保存できませんでした。前の設定はそのままです。';
    return false;
  } finally { mediaWritePending = false; renderAssets(); }
}

function sourcesFromImport(imported) {
  const sources = [];
  if (imported.frames.length) sources.push({ id: 'local-images', label: `画像 (${imported.frames.length}コマ)`, kind: 'rgba-frames', mediaSource: { kind: 'rgba-frames', width: imported.frames[0].width, height: imported.frames[0].height, frames: imported.frames, totalPlays: imported.totalPlays ?? 1 } });
  if (imported.audio) sources.push({ id: 'local-audio', label: imported.audio.name, kind: 'audio-buffer', sampleRate: imported.audio.sampleRate, durationSeconds: imported.audio.durationSeconds, channels: imported.audio.channels });
  if (imported.video) sources.push({ id: 'local-video', label: imported.video.name, kind: 'video-source', blob: imported.video.blob, mime: imported.video.mime, width: imported.video.width, height: imported.video.height, durationSeconds: imported.video.durationSeconds });
  return sources;
}

async function hydrateStagedOutputInPlace(staged, controller, targetStatus) {
  const stagedUrl = new URL(staged.url, location.href);
  stagedUrl.searchParams.set('view', 'advanced');
  try {
    const nextRecord = await readToolOutput(staged.id);
    if (controller.signal.aborted || pageDisposed || importController !== controller) return false;
    const hydrated = await hydrateOutputRecord(nextRecord, {
      isCurrent: () => !controller.signal.aborted && !pageDisposed && importController === controller,
    });
    if (!hydrated || controller.signal.aborted || pageDisposed || importController !== controller) return false;
    const recovery = main.querySelector?.('[data-sc-unified-recovery]');
    if (recovery) { recovery.replaceChildren(); recovery.hidden = true; }
    replaceOutputEntry(stagedUrl.href);
    targetStatus.textContent = 'ファイルを読み込み、出力素材に追加しました。';
    main.dispatchEvent(new CustomEvent('pixieed:materials', { bubbles: true, detail: { changed: true, mutation: 'import', status: targetStatus.textContent } }));
    return true;
  } catch {
    if (controller.signal.aborted || pageDisposed || importController !== controller) return false;
    showStagedOutputResume(stagedUrl, targetStatus);
    return false;
  }
}

function showStagedOutputResume(stagedUrl, targetStatus) {
  targetStatus = main.querySelector?.('[data-sc-unified-recovery]') || (record ? status : targetStatus);
  targetStatus.hidden = false;
  targetStatus.textContent = '素材は端末内に保存されましたが、この画面には読み込めませんでした。編集内容は保持されています。';
  const resume = document.createElement('a');
  resume.href = stagedUrl.href; resume.textContent = '保存した素材を開く'; resume.target = '_blank'; resume.rel = 'noopener';
  targetStatus.append(' ', resume);
}

async function completeStagedOutputImport(staged, controller, targetStatus) {
  if (main.dataset.unifiedInput === 'true') return hydrateStagedOutputInPlace(staged, controller, targetStatus);
  targetStatus.textContent = '端末内に素材を保持しました。出力ページを開いています…';
  location.assign(staged.url);
  return false;
}

async function handleImport(files, { replaceAudio = false, replaceSourceId = '' } = {}) {
  if (importController) return false;
  const selected = [...(files || [])]; if (!selected.length) return false;
  let committed = false;
  const controller = new AbortController(); importController = controller;
  if (record) renderAssets();
  const targetStatus = record ? status : importStatus;
  targetStatus.textContent = 'ファイルを端末内で読み込んでいます…';
  importProgress.hidden = Boolean(record); importProgress.value = 0;
  if (record) { generationProgress.hidden = false; generationProgress.value = 0; cancelGeneration.hidden = false; }
  cancelImport.hidden = false; startChoose.disabled = true; addAssetsButton.disabled = true;
  try {
    const imported = await importOutputFiles(selected, { signal: controller.signal, onProgress: ({ current, total, name, frameProgress, framesDone, framesTotal }) => {
      const portion = Number.isFinite(frameProgress) ? (current - 1 + frameProgress) / total : current / total;
      const progress = Math.round(portion * 100); importProgress.value = progress; generationProgress.value = progress;
      targetStatus.textContent = Number.isFinite(frameProgress)
        ? `${name}のコマを読み込み中（${framesDone}/${framesTotal}）…`
        : `${name}を読み込み中（${current}/${total}）…`;
    } });
    if (controller.signal.aborted || pageDisposed) return false;
    if (imported.previewOnly && record) throw new Error('この画像はプレビュー専用のため、既存の出力素材には追加できません。現在の出力は保持されています。');
    const resizeNotice = imported.resizedImageCount
      ? ` 大きな静止画像${imported.resizedImageCount}件は、ドット絵カメラの上限（各辺${MAX_PIXEL_IMAGE_EDGE}px・最大${MAX_PIXEL_IMAGE_PIXELS.toLocaleString('ja-JP')}画素）に合わせて縮小しました。`
      : '';
    const newSources = sourcesFromImport(imported);
    if (record) {
      let next = [...mediaSources];
      if (replaceSourceId) {
        next = replaceOutputMaterialSource(next, newSources, replaceSourceId, selected.length);
      } else if (replaceAudio) {
        const existingAudio = audioBufferSource();
        const replacement = newSources.find((source) => source.kind === 'audio-buffer');
        if (!existingAudio || selected.length !== 1 || !replacement || imported.frames.length) throw new Error('置き換えには音声ファイルを1つだけ選んでください。画像や既存素材は変更していません。');
        next = replaceOutputMaterialSource(next, newSources, existingAudio.id, selected.length);
      }
      if (!replaceAudio && !replaceSourceId) {
        if (imported.audio && audioBufferSource()) {
          throw new Error('音声素材は1つまでです。音声素材の「置き換え」から新しい音声を選んでください。');
        }
        const appendedImages = newSources.find((source) => source.kind === 'rgba-frames');
        const existingImages = next.find((source) => source.kind === 'rgba-frames' && source.id === 'local-images');
        if (appendedImages && existingImages) {
          const frames = fitOutputFrames([...existingImages.mediaSource.frames, ...appendedImages.mediaSource.frames]);
          const merged = { ...existingImages, label: `画像 (${frames.length}コマ)`, mediaSource: { ...existingImages.mediaSource, width: frames[0].width, height: frames[0].height, frames } };
          next = next.map((source) => source.id === existingImages.id ? merged : source);
        }
        const additions = newSources.filter((source) => !(appendedImages && existingImages && source === appendedImages));
        for (const source of additions) {
          if (next.some((item) => item.id === source.id)) source.id = `${source.id}-${createItemId().slice(0, 8)}`;
          next.push(source);
        }
      }
      if (next.length > 8) throw new RangeError('素材は8種類まで追加できます。不要な素材を削除してください。');
      if (!(await persistMediaSources(next))) throw new Error('素材を端末内に保存できませんでした。元の素材と出力はそのままです。');
      committed = true;
      if (replaceAudio) {
        const refreshed = await generateOutputItem({ sourceId: audioBufferSource()?.id, formatValue: 'wav' });
        if (refreshed) targetStatus.textContent = '音声を置き換え、新しいWAVをプレビューできる状態にしました。';
      } else if (replaceSourceId) targetStatus.textContent = '選択した素材を置き換えました。出力項目はそのまま保持され、次の作成時に新しい素材を反映します。' + resizeNotice;
      else targetStatus.textContent = `${selected.length}個のファイルを追加しました。素材の順番と表示時間を調整できます。` + resizeNotice;
      updateSequenceControls(); renderAssets();
    } else {
      let initialBlob; let initialFilename; let metadataValue = {};
      if (imported.previewOnly) {
        initialBlob = imported.previewOnly.file;
        const suffix = imported.previewOnly.mime === 'image/jpeg' ? 'jpeg' : 'png';
        const sourceName = String(imported.previewOnly.file.name || `original.${suffix}`).split(/[\\/]/).pop();
        const stem = sourceName.replace(/\.[a-z0-9]{1,8}$/i, '') || 'original';
        initialFilename = `${stem}.${suffix}`;
        metadataValue = { width: imported.previewOnly.width, height: imported.previewOnly.height, previewOnly: true,
          description: 'プレビューのみ。編集・変換はできません。原本ファイルを保存できます。' };
      } else if (imported.frames.length) {
        initialBlob = await canvasRaster(imported.frames[0], 'image/png');
        initialFilename = 'pixieed-image.png';
        metadataValue = { width: imported.frames[0].width, height: imported.frames[0].height, frameCount: imported.frames.length };
      } else if (imported.video?.poster) {
        initialBlob = await canvasRaster(imported.video.poster, 'image/png');
        initialFilename = 'pixieed-video-preview.png';
        metadataValue = { width: imported.video.width, height: imported.video.height, durationSeconds: imported.video.durationSeconds, description: '動画の最初の映像コマをプレビューしています。' };
      } else {
        const { encodeImportedAudioWav } = await import('./audio-export.mjs?rev=20261024-free-tools-1');
        if (controller.signal.aborted) throw new DOMException('素材の読み込みを中止しました。', 'AbortError');
        initialBlob = await encodeImportedAudioWav(newSources.find((source) => source.kind === 'audio-buffer'), {
          signal: controller.signal,
          onProgress: (progress) => { const value = 70 + Math.round(progress * 30); importProgress.value = value; targetStatus.textContent = `WAVを書き出しています（${value - 70}%）…`; }
        });
        initialFilename = 'pixieed-audio.wav';
        metadataValue = { durationSeconds: imported.audio.durationSeconds, sampleRate: imported.audio.sampleRate };
      }
      const staged = await stageToolOutput({ blob: initialBlob, filename: initialFilename, returnUrl: '/output/', metadata: metadataValue, mediaSources: newSources, mediaSettings: { playbackRate: 1, totalPlays: imported.totalPlays ?? 1, musicTotalPlays: 1 }, title: '変換・書き出し', source: 'この端末の素材' });
      if (pageDisposed || importController !== controller) return false;
      if (controller.signal.aborted) {
        if (main.dataset.unifiedInput === 'true') showStagedOutputResume(new URL(staged.url, location.href), targetStatus);
        return false;
      }
      committed = await completeStagedOutputImport(staged, controller, targetStatus);
      if (committed) {
        if (resizeNotice) targetStatus.textContent += resizeNotice;
        return true;
      }
    }
  } catch (error) {
    if (error?.name !== 'AbortError') targetStatus.textContent = error?.message || 'ファイルを読み込めませんでした。元の出力と素材はそのままです。';
    else targetStatus.textContent = '読み込みを中止しました。選択前の素材と出力は保持されています。';
  } finally {
    if (importController === controller) importController = null;
    importProgress.hidden = true; cancelImport.hidden = true; startChoose.disabled = false; addAssetsButton.disabled = false; fileInput.value = ''; replacementInput.value = '';
    if (record) { generationProgress.hidden = true; cancelGeneration.hidden = true; }
    if (record) renderAssets();
    if (committed) main.dispatchEvent(new CustomEvent('pixieed:input-files', { bubbles: true, detail: { files: selected } }));
  }
  return committed;
}

async function persistOutputItems(nextItems, { duringGeneration = false } = {}) {
  if (itemWritePending || mediaWritePending || (generationController && !duringGeneration)) throw new Error('別の出力を保存しています。少し待ってからもう一度お試しください。');
  itemWritePending = true; renderOutputItems();
  try {
    const saved = await trackPending(saveToolOutputItems(record.id, nextItems, { expectedRevision: record.revision || 0 }));
    outputItems = saved.items; record.revision = saved.revision;
    activeItem = outputItems.find((item) => item.id === activeItem?.id) || outputItems[0];
    return outputItems;
  } finally { itemWritePending = false; renderOutputItems(); }
}

async function activateItem(id) {
  const item = outputItems.find((candidate) => candidate.id === id);
  if (!item || item === activeItem) return;
  setActiveItem(item); fillSourceAndFormatControls({ preferredFormat: item.extension }); renderOutputItems();
}

function displayMetadata(entry, blob = currentBlob, width = entry.metadata?.width, height = entry.metadata?.height) {
  const values = [];
  const itemMetadata = { ...entry.metadata, ...entry.currentMetadata };
  if (width && height) values.push(`${width} × ${height}px`);
  if (['image/gif', 'image/apng'].includes(entry.mime) && entry.mediaSource?.frames?.length > 1) values.push(`${entry.mediaSource.frames.length}フレーム`);
  if (itemMetadata.durationSeconds) values.push(`${itemMetadata.durationIsApproximate ? '約' : ''}${Number(Number(itemMetadata.durationSeconds).toFixed(3))}秒`);
  if (blob) values.push(`${(blob.size / (1024 * 1024)).toFixed(blob.size < 1024 * 1024 ? 2 : 1)} MB`);
  metadata.textContent = values.join(' · ');
}

function syncFilename() {
  if (!record || !fileUrl) return;
  const safeName = currentFilename();
  filename.value = outputBaseName(safeName, record.extension);
  download.href = fileUrl;
  download.download = safeName;
}

function trackSave(item) {
  const params = outputExportEventParams(item);
  void import('../site-analytics.mjs?rev=20261017-analytics-integrity-1').then(({ trackSiteEvent }) => {
    trackSiteEvent('file_export', params);
  }).catch(() => { /* Analytics never blocks a local preview or download. */ });
}

function setBusy(busy, canCancel = false) {
  const previewOnly = Boolean(record?.metadata?.previewOnly || activeItem?.metadata?.previewOnly);
  applySettings.disabled = busy || previewOnly;
  scaleInput.disabled = busy;
  for (const button of presets.querySelectorAll('button')) button.disabled = busy;
  widthInput.disabled = busy;
  heightInput.disabled = busy;
  aspectLock.disabled = busy;
  sourceSelect.disabled = busy;
  formatSelect.disabled = busy || previewOnly;
  createVideoButton.disabled = busy;
  createAudioButton.disabled = busy;
  stillFrameSelect.disabled = busy;
  gifBackgroundMode.disabled = busy;
  gifBackgroundColor.disabled = busy;
  addOutputItem.disabled = busy || outputItems.length >= 12;
  copyOutputItem.disabled = busy || outputItems.length >= 12;
  deleteOutputItem.disabled = busy || outputItems.length <= 1;
  cancelSettings.hidden = !busy || !canCancel;
  cancelSettings.disabled = false;
  cancelGeneration.hidden = !busy || !canCancel;
  cancelGeneration.disabled = false;
  generationProgress.hidden = !busy;
  if (busy) generationProgress.value = 0;
  scaleSettings.setAttribute('aria-busy', String(busy));
  jpegQuality.disabled = busy;
  pngBackgroundMode.disabled = busy;
  pngBackgroundColor.disabled = busy;
  renderAssets();
}

function updateSocialDraftLink() {
  const socialUrl = socialOutputUrl(record?.id);
  let socialLaunch = false;
  try { socialLaunch = new URL(record.returnUrl, location.origin).searchParams.get('social') === '1'; } catch {}
  socialDraftLink.hidden = !socialUrl || !socialLaunch || !String(record?.sourceBlob?.type || '').toLowerCase().startsWith('audio/');
  if (socialUrl) socialDraftLink.href = socialUrl;
}

function setCurrentBlob(blob, { width = null, height = null, animated = false } = {}) {
  const previous = fileUrl;
  currentBlob = blob;
  fileUrl = URL.createObjectURL(blob);
  download.href = fileUrl;
  if (record.mime.startsWith('image/')) {
    if (animated) {
      animationStopped = false;
      animationToggle.textContent = 'アニメーションを停止';
      animationToggle.setAttribute('aria-pressed', 'false');
      animationToggle.hidden = true;
    }
  } else if (record.mime.startsWith('audio/')) audio.src = fileUrl;
  else if (record.mime.startsWith('video/')) video.src = fileUrl;
  updateSocialDraftLink();
  if (previous && previous !== sourceUrl) URL.revokeObjectURL(previous);
  displayMetadata(record, blob, width, height);
  updatePreviewControls();
}

async function canvasRaster(frame, mime, quality = 0.9) {
  const canvas = document.createElement('canvas'); canvas.width = frame.width; canvas.height = frame.height;
  try {
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) throw new Error('画像のプレビューを準備できません。');
    context.putImageData(new ImageData(new Uint8ClampedArray(frame.data), frame.width, frame.height), 0, 0);
    return await new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('画像を書き出せませんでした。')), mime, ['image/jpeg', 'image/webp'].includes(mime) ? quality : undefined));
  } finally { canvas.width = canvas.height = 1; }
}

function captureOutputEncoderContext(source, formatValue, dimensions, { onProgress = (progress) => { generationProgress.value = Math.round(progress * 100); } } = {}) {
  const mediaSource = source?.mediaSource;
  const frames = source?.kind === 'rgba-frames' || source?.kind === 'legacy-image' ? [...(mediaSource?.frames || [])]
    : source?.kind === 'audio-video' && source.image ? [source.image] : [];
  return Object.freeze({
    source: source ? { ...source, ...(mediaSource ? { mediaSource: { ...mediaSource, ...(frames.length ? { frames } : {}) } } : {}) } : source,
    frames,
    format: formatValue, dimensions: dimensions ? Object.freeze({ ...dimensions }) : null,
    playbackRate: Number(mediaSettings.playbackRate) || 1,
    totalPlays: mediaSettings.totalPlays ?? mediaSource?.totalPlays ?? mediaSource?.loopCount ?? 0,
    selectedFrame: Math.max(0, Math.min(Math.max(0, frames.length - 1), Number(stillFrameSelect.value) || 0)),
    jpegBackground: $('#output-jpeg-background')?.value || '#ffffff',
    pngBackground: pngBackgroundMode.value === 'color' ? pngBackgroundColor.value : 'transparent',
    gifBackground: gifBackgroundMode.value === 'color' ? gifBackgroundColor.value : 'transparent',
    quality: Number(jpegQuality.value) / 100,
    selectedMusic: selectedMusicSource(), importedAudio: audioBufferSource(),
    mimeChoice: chooseAudioVideoMimeType(),
    musicTotalPlays: Math.max(1, Math.min(8, Number(mediaSettings.musicTotalPlays) || 1)),
    onProgress,
  });
}

async function createOutputBlob(context, controller) {
  const { source, format: formatValue, dimensions, frames: capturedFrames, playbackRate, totalPlays, selectedFrame,
    jpegBackground, pngBackground, gifBackground, quality, selectedMusic, importedAudio: capturedAudio,
    mimeChoice, musicTotalPlays: totalMusicPlays, onProgress } = context;
  if ((source?.kind === 'rgba-frames' || source?.kind === 'legacy-image') && !['mp4', 'webm'].includes(formatValue)) {
    const originalFrames = capturedFrames || source.mediaSource?.frames || [];
    const rate = playbackRate;
    const timing = getOutputTiming(originalFrames, { format: formatValue === 'gif' ? 'gif' : 'apng', playbackRate: rate });
    if (formatValue === 'gif' && timing.frameDelaysMs.some((delay) => delay > 655350)) throw new RangeError('GIFのコマ時間は20〜655,350msです。APNGを選ぶか、再生速度を上げてください。');
    const frames = originalFrames.map((frame, index) => ({ ...frame, delayMs: timing.frameDelaysMs[index] }));
    if (!Array.isArray(frames) || !frames.length) throw new Error('画像の元データを確認できません。');
    return { blob: await encodeOutput({ format: formatValue, frames: isStaticOutputFormat(formatValue) ? [frames[selectedFrame]] : frames, width: dimensions?.width || null, height: dimensions?.height || null,
      background: jpegBackground, pngBackground, gifBackground, quality, totalPlays }, { encodeRaster: canvasRaster, signal: controller.signal, onProgress }), metadata: {} };
  }
  if (source?.kind === 'audio-song' && formatValue === 'wav') {
    const { renderAudioWav } = await import('./audio-export.mjs?rev=20261024-free-tools-1');
    if (controller.signal.aborted) throw new DOMException('出力の作成を中止しました。', 'AbortError');
    const result = await renderAudioWav(source.song);
    return { blob: result.blob, metadata: { durationSeconds: result.seconds, sampleRate: 44100, loops: result.loops } };
  }
  if (source?.kind === 'audio-buffer' && formatValue !== 'wav') {
    const formatChoice = listAudioOutputFormats().find(choice => choice.value === formatValue && choice.available);
    if (!formatChoice) throw new Error('このブラウザーでは選択した音声形式を生成できません。');
    const { encodeNativeAudio } = await import('./output-audio-encode.mjs?rev=20261024-free-tools-1');
    const result = await encodeNativeAudio(source, { formatChoice, signal: controller.signal, onProgress });
    return { blob: result.blob, metadata: { durationSeconds: result.seconds, durationIsApproximate: true, sourceSeconds: result.sourceSeconds, paddingSeconds: result.paddingSeconds, sampleRate: source.sampleRate, description: '音の欠落を避けるため先頭40ms・末尾80msの無音を加えています。圧縮による余白や長さの差があるため、厳密な長さはWAVを選んでください。' } };
  }
  if (source?.kind === 'audio-buffer' && formatValue === 'wav') {
    const { encodeImportedAudioWav } = await import('./audio-export.mjs?rev=20261024-free-tools-1');
    if (controller.signal.aborted) throw new DOMException('出力の作成を中止しました。', 'AbortError');
    const blob = await encodeImportedAudioWav(source, { signal: controller.signal, onProgress });
    return { blob, metadata: { durationSeconds: source.durationSeconds, sampleRate: source.sampleRate } };
  }
  if (['rgba-frames', 'video-source'].includes(source?.kind) && ['mp4', 'webm'].includes(formatValue)) {
    const selectedMusic = context.selectedMusic;
    const audioSource = capturedAudio;
    const rate = playbackRate;
    const frames = source.kind === 'rgba-frames' ? source.mediaSource.frames : [];
    if (!mimeChoice || mimeChoice.extension !== formatValue) throw new Error('このブラウザーが実際に作成できる動画形式と選択内容が一致しません。画像と音声の元データは保持されています。');
    const outputSize = validateVideoOutputSize(dimensions, { mimeType: mimeChoice.mimeType });
    let videoSource = null; let videoUrl = null;
    let result;
    try {
      if (source.kind === 'video-source') {
        videoUrl = URL.createObjectURL(source.blob); videoSource = document.createElement('video');
        videoSource.muted = true; videoSource.defaultMuted = true; videoSource.playsInline = true; videoSource.preload = 'auto'; videoSource.src = videoUrl;
        await new Promise((resolve, reject) => {
          const finish = (error) => { videoSource.removeEventListener('loadeddata', ready); videoSource.removeEventListener('error', failed); controller.signal.removeEventListener('abort', aborted); error ? reject(error) : resolve(); };
          const ready = () => finish(); const failed = () => finish(new Error('動画の映像コマを読み込めませんでした。元の動画は保持されています。'));
          const aborted = () => finish(new DOMException('動画の作成を中止しました。', 'AbortError'));
          videoSource.addEventListener('loadeddata', ready, { once: true }); videoSource.addEventListener('error', failed, { once: true }); controller.signal.addEventListener('abort', aborted, { once: true });
          videoSource.load(); if (videoSource.readyState >= 2) ready();
        });
      }
      const { renderOutputVideo } = await import('./output-video.mjs?rev=20261105-video-size-1');
      if (controller.signal.aborted) throw new DOMException('動画の作成を中止しました。', 'AbortError');
      if (!audioSource && selectedMusic?.song) {
        const renderedMusic = await renderSongAudioSource(selectedMusic, totalMusicPlays, controller.signal);
        result = await renderOutputVideo(frames, { audioSource: renderedMusic, videoSource, playbackRate: rate, mimeChoice, outputSize, signal: controller.signal, onProgress });
      } else {
        result = await renderOutputVideo(frames, { audioSource, audioTotalPlays: audioSource ? totalMusicPlays : 1, videoSource, playbackRate: rate, mimeChoice, outputSize, signal: controller.signal, onProgress });
      }
    } finally { if (videoSource) { videoSource.pause(); videoSource.removeAttribute('src'); videoSource.load(); } if (videoUrl) URL.revokeObjectURL(videoUrl); }
    const hasMusic = Boolean(audioSource || selectedMusic?.song);
    if (result.extension !== formatValue || result.blob.type.split(';', 1)[0] !== outputMime(formatValue) || (hasMusic && !result.hasAudio)) throw new Error('動画の形式または音声トラックを確認できません。元の素材はそのまま保存できます。');
    return { blob: result.blob, metadata: { durationSeconds: result.seconds, width: result.width, height: result.height, outputWidth: result.width, outputHeight: result.height, ...(hasMusic ? { description: `元動画の音声は含めず、音楽を${totalMusicPlays}回、元の速度と音程で再生し、終わりに動画を終了します。` } : { description: '画像または動画の映像を元の速度で記録しました。元動画の音声は含みません。' }) } };
  }
  if (source?.kind === 'audio-video' && ['mp4', 'webm'].includes(formatValue)) {
    const frame = source.image;
    const selectedMusic = context.selectedMusic;
    const musicTotalPlays = totalMusicPlays;
    const outputSize = validateVideoOutputSize(dimensions, { mimeType: context.mimeChoice?.mimeType });
    let result;
    if (selectedMusic?.song) {
      const { renderAudioVideo } = await import('./audio-video.mjs?rev=20261105-video-size-1');
      if (controller.signal.aborted) throw new DOMException('動画の作成を中止しました。', 'AbortError');
      result = await renderAudioVideo(selectedMusic.song, { width: frame.width, height: frame.height, rgba: frame.data }, { totalPlays: musicTotalPlays, outputSize, signal: controller.signal });
    } else if (selectedMusic?.kind === 'audio-buffer') {
      if (!mimeChoice || mimeChoice.extension !== formatValue) throw new Error('このブラウザーが実際に作成できる動画形式と選択内容が一致しません。画像と音楽の元データは保持されています。');
      const { renderOutputVideo } = await import('./output-video.mjs?rev=20261105-video-size-1');
      if (controller.signal.aborted) throw new DOMException('動画の作成を中止しました。', 'AbortError');
      result = await renderOutputVideo([{ width: frame.width, height: frame.height, data: frame.data, delayMs: 100 }], {
        audioSource: selectedMusic, audioTotalPlays: musicTotalPlays, mimeChoice, outputSize,
        signal: controller.signal,
        onProgress
      });
    } else throw new Error('動画に重ねる音楽を選べません。画像と音楽の元データは保持されています。');
    if (result.extension !== formatValue || result.blob.type.split(';')[0] !== outputMime(formatValue) || !result.hasAudio) throw new Error('動画の形式または音声トラックを確認できません。元の項目はそのまま保存できます。');
    return { blob: result.blob, metadata: { durationSeconds: result.seconds, width: result.width, height: result.height, outputWidth: result.width, outputHeight: result.height, description: `音楽は${musicTotalPlays}回、元の速度と音程で再生します。` } };
  }
  if (source?.kind === 'legacy-file' && source.blob && source.extension === formatValue) return { blob: source.blob, metadata: {} };
  throw new Error('この素材では選択した形式を書き出せません。');
}

function isStaticOutputFormat(formatValue) { return ['png', 'jpeg', 'webp', 'svg'].includes(String(formatValue || '').toLowerCase()); }
function isAnimatedOutputFormat(formatValue) { return ['gif', 'apng'].includes(String(formatValue || '').toLowerCase()); }
function dimensionsRequiredForFormat(formatValue, source) {
  return ['rgba-frames', 'legacy-image', 'audio-video'].includes(source?.kind);
}

function outputSourceOriginalSize(sourceId, frames) {
  if (rasterProfile && rasterProfile.sourceId === sourceId && rasterProfile.width > 0 && rasterProfile.height > 0) {
    return { width: rasterProfile.width, height: rasterProfile.height };
  }
  if (activeItem && (activeItem.sourceId === sourceId || rasterProfile?.sourceId === sourceId)) {
    const current = rasterOutputDimensions(activeItem);
    if (current.width > 0 && current.height > 0) return current;
  }
  return frames[0] || { width: 0, height: 0 };
}

function rewardedStaticSize(width, height, sourceId = activeSource?.id) {
  if (!isStaticOutputFormat(formatSelect.value)) return false;
  const original = outputSourceOriginalSize(sourceId, sourceFrames());
  return isRewardedStaticImageSize(width, height, {
    policyEnabled: outputRewardEnabled(), sourceWidth: original.width, sourceHeight: original.height
  });
}

async function generateOutputItem({ sourceId = sourceSelect.value, formatValue = formatSelect.value, dimensions = null, preservePrevious = false, autoPixelOrigin = false, staticEntitledAtStart = null, pixelOriginChoice = null } = {}) {
  if (!record || !activeItem || generationController || mediaWritePending || itemWritePending) return false;
  if (isRewardedOutputFormat(formatValue) && !canUseOutputReward('output.advanced-format')) {
    status.textContent = 'この形式を作成できません。元の出力項目と素材は保持されています。';
    return false;
  }
  if (record.metadata?.previewOnly || activeItem.metadata?.previewOnly) {
    status.textContent = 'この画像はプレビュー専用です。編集・変換はできません。原本ファイルを保存できます。';
    return false;
  }
  const source = mediaSources.find((item) => item.id === sourceId);
  if (!source || !sourceFormats(source).some(([value]) => value === formatValue)) { status.textContent = 'この素材では選べない形式です。'; return false; }
  const formats = sourceFormats(source);
  const extensionValue = formatValue;
  const framesForSource = sourceFrames(source);
  let outputDimensions = dimensions;
  if (!outputDimensions && framesForSource.length) {
    if ((source.id === activeItem.sourceId || rasterProfile?.sourceId === source.id) && Number(widthInput.value) > 0 && Number(heightInput.value) > 0) {
      outputDimensions = { width: Number(widthInput.value), height: Number(heightInput.value) };
    } else {
      const pixelLimit = isAnimatedOutputFormat(extensionValue) ? MAX_GIF_INPUT_PIXELS : MAX_IMAGE_PIXELS;
      const maxScale = Math.max(1, Math.min(Math.floor(MAX_IMAGE_EDGE / Math.max(framesForSource[0].width, framesForSource[0].height)),
        Math.floor(Math.sqrt(pixelLimit / (framesForSource[0].width * framesForSource[0].height * (isAnimatedOutputFormat(extensionValue) ? framesForSource.length : 1))))));
      const scale = Math.max(1, Math.min(maxScale, Math.round(Number(record.metadata?.defaultScale) || 1)));
      outputDimensions = { width: framesForSource[0].width * scale, height: framesForSource[0].height * scale };
    }
  }
  const originalStaticSize = outputSourceOriginalSize(sourceId, framesForSource);
  if (outputDimensions) {
    try { outputDimensions = validateOutputDimensions({ ...outputDimensions, format: extensionValue, frameCount: framesForSource.length,
      requiresIntegerEnlargement: isStaticOutputFormat(extensionValue), originalSize: originalStaticSize,
      isIntegerEnlargement: isStaticOutputFormat(extensionValue) ? isIntegerStaticImageEnlargement : null, maxEdge: MAX_IMAGE_EDGE, maxPixels: MAX_IMAGE_PIXELS }); }
    catch (error) { status.textContent = error.message; updateDimensionNotice(); return false; }
  }
  const needsStaticReward = isStaticOutputFormat(extensionValue) && outputDimensions
    && isRewardedStaticImageSize(outputDimensions.width, outputDimensions.height, {
      policyEnabled: outputRewardEnabled(), sourceWidth: originalStaticSize.width, sourceHeight: originalStaticSize.height
    });
  if (needsStaticReward && staticEntitledAtStart !== true && !canUseOutputReward('output.static-image-upscale')) {
    status.textContent = `${outputScaleRewardLabel}を作成できません。現在の出力と元の素材は保持されています。`;
    return false;
  }
  const previousItem = activeItem;
  if (preservePrevious && outputItems.length >= 12) { status.textContent = '出力項目が上限のため、新しいサイズは作成できません。元のファイルはそのままです。'; return false; }
  const epoch = ++generationEpoch;
  const controller = new AbortController(); generationController = controller;
  setBusy(true, true); addOutputItem.disabled = true; copyOutputItem.disabled = true; deleteOutputItem.disabled = true;
  status.textContent = isNativeAudioFormat(extensionValue) ? '音声を作成しています。音声の長さ程度の時間がかかります…' : isVideoFormat(extensionValue) ? '動画を作成しています。画面を開いたままお待ちください…' : '出力を作成しています…';
  let completed = false;
  try {
    const generatedOutput = typeof captureOutputEncoderContext === 'function'
      ? await createOutputBlob(captureOutputEncoderContext(source, extensionValue, outputDimensions), controller)
      : await createOutputBlob(source, extensionValue, outputDimensions, controller);
    const blob = generatedOutput.blob;
    if (controller.signal.aborted || pageDisposed || epoch !== generationEpoch) return;
    const frames = sourceFrames(source);
    const outputWidth = generatedOutput.metadata.outputWidth || outputDimensions?.width || frames[0]?.width;
    const outputHeight = generatedOutput.metadata.outputHeight || outputDimensions?.height || frames[0]?.height;
    const baseName = filename.value || outputBaseName(previousItem.filename, previousItem.extension);
    const autoDrawingName = source.id === previousItem.sourceId && isAutoDrawingFilename({
      source: record.source, filename: previousItem.filename, metadata: previousItem.metadata, extension: previousItem.extension
    });
    const nextFilename = sanitizeOutputFilename(resolveOutputFilename({
      autoName: autoDrawingName, metadata: previousItem.metadata, width: outputWidth, height: outputHeight,
      extension: extensionValue, baseName, autoPixelOrigin
    }), extensionValue);
    const animatedOutput = ['gif', 'apng'].includes(extensionValue);
    const metadataValue = {
      ...(frames[0] ? { width: frames[0].width, height: frames[0].height } : {}),
      ...(outputDimensions ? { outputWidth: outputDimensions.width, outputHeight: outputDimensions.height } : {}),
      ...((pixelOriginChoice || previousItem.metadata?.pixelOriginChoice) ? { pixelOriginChoice: pixelOriginChoice || previousItem.metadata.pixelOriginChoice } : {}),
      ...(previousItem.metadata?.userFilename === true ? { userFilename: true } : {}),
      ...(isStaticOutputFormat(extensionValue) ? { staticFrameIndex: Number(stillFrameSelect.value) || 0 } : {}),
      ...(['jpeg', 'webp'].includes(extensionValue) ? { jpegQuality: Number(jpegQuality.value) || 90 } : {}),
      ...(animatedOutput && frames.length > 1 ? { frameCount: frames.length, durationSeconds: getOutputTiming(frames, { format: extensionValue, playbackRate: 1 }).durationMs / 1000, totalPlays: mediaSettings.totalPlays ?? source.mediaSource?.totalPlays ?? source.mediaSource?.loopCount ?? 0 } : {}),
      ...generatedOutput.metadata
    };
    const updated = { ...previousItem, ...(autoPixelOrigin ? { id: createItemId() } : {}), sourceId: source.id, mime: outputMime(extensionValue), extension: extensionValue, filename: nextFilename, blob, metadata: metadataValue };
    const nextItems = autoPixelOrigin ? [...outputItems, updated] : outputItems.map((item) => item.id === previousItem.id ? updated : item);
    const savedItems = await persistOutputItems(nextItems, { duringGeneration: true });
    if (controller.signal.aborted || pageDisposed || epoch !== generationEpoch) return;
    outputItems = savedItems;
    activeItem = outputItems.find((item) => item.id === updated.id) || outputItems[0];
    if (autoPixelOrigin) { originRestoreItemId = previousItem.id; originResizeActiveItemId = updated.id; }
    activeSource = source;
    record.mime = activeItem.mime; record.extension = activeItem.extension; record.filename = activeItem.filename; record.blob = activeItem.blob;
    record.currentMetadata = activeItem.metadata; record.mediaSource = source.mediaSource || null;
    currentScale = outputDimensions?.width && frames[0] && outputDimensions.width % frames[0].width === 0 ? outputDimensions.width / frames[0].width : 1;
    setCurrentBlob(activeItem.blob, { width: outputWidth, height: outputHeight, animated: frames.length > 1 && ['gif', 'apng'].includes(extensionValue) });
    setMedia(record);
    updateMusicPlayControl();
    format.textContent = displayFormat(record); extension.textContent = `.${activeItem.extension}`; filename.value = outputBaseName(activeItem.filename, activeItem.extension);
    filename.setAttribute('aria-label', `ファイル名（.${activeItem.extension}は固定）`);
    // Consumers check this link before clicking it. Publish its committed name
    // with the new Blob instead of waiting for the legacy click handler.
    syncFilename();
    fillSourceAndFormatControls({ preferredFormat: activeItem.extension });
    renderOutputItems(); displayMetadata(record, activeItem.blob, outputWidth, outputHeight);
    status.textContent = `${formats.find(([value]) => value === extensionValue)?.[1] || extensionValue.toUpperCase()}を端末内に準備しました。ダウンロードを開始できます。`;
    completed = true;
  } catch (error) {
    if (error?.name === 'AbortError') status.textContent = '作成を中止しました。前の出力と素材はそのまま保存できます。';
    else status.textContent = error?.message || '出力を作成できませんでした。前の項目はそのまま保存できます。';
    fillSourceAndFormatControls({ preferredFormat: extensionValue });
    // Keep the failed settings editable while the previous file remains downloadable.
    formatButton.textContent = `.${previousItem.extension} ⌄`;
    formatPicker.hidden = false;
    formatButton.setAttribute('aria-expanded', 'true');
  } finally {
    if (generationController === controller) generationController = null;
    if (!pageDisposed) setBusy(false);
    renderOutputItems();
  }
  return completed;
}

async function addOutput(copy = false) {
  if (!activeItem || outputItems.length >= 12 || generationController || mediaWritePending || itemWritePending) return;
  const item = { ...activeItem, id: createItemId(), filename: activeItem.filename, metadata: { ...activeItem.metadata } };
  const next = [...outputItems, item];
  try {
    await persistOutputItems(next);
    activeItem = outputItems.at(-1); setActiveItem(activeItem);
    fillSourceAndFormatControls({ preferredFormat: activeItem.extension }); renderOutputItems();
    status.textContent = copy ? '出力項目を複製しました。名前や形式を個別に変更できます。' : '出力項目を追加しました。素材・形式・名前を個別に設定できます。';
  } catch (error) { status.textContent = error?.message || '出力項目を保存できませんでした。前の項目はそのままです。'; }
}

async function removeActiveOutput() {
  if (outputItems.length <= 1 || !activeItem || generationController || mediaWritePending || itemWritePending) return;
  const id = activeItem.id; const next = outputItems.filter((item) => item.id !== id);
  try {
    await persistOutputItems(next);
    const url = generatedDownloadUrls.get(id); if (url) URL.revokeObjectURL(url); generatedDownloadUrls.delete(id);
    activeItem = outputItems[0]; setActiveItem(activeItem); fillSourceAndFormatControls({ preferredFormat: activeItem.extension }); renderOutputItems();
    status.textContent = '出力項目を削除しました。元の素材は保持されています。';
  } catch (error) { status.textContent = error?.message || '項目を削除できませんでした。出力内容は保持されています。'; }
}

async function prepareGifPoster(blob) {
  if (blob.size > 64 * 1024 * 1024) return;
  const epoch = previewEpoch;
  const itemId = activeItem?.id;
  const sourceId = activeSource?.id;
  const dimensions = rasterOutputDimensions();
  if (!dimensions.width || !dimensions.height) return;
  try {
    const poster = await createBoundedRasterPreview(blob, {
      ...dimensions, maxEdge: 1024, maxPixels: 1_000_000,
      resizeQuality: hasPixelArtEvidence() ? 'pixelated' : 'high'
    });
    if (pageDisposed || epoch !== previewEpoch || itemId !== activeItem?.id || sourceId !== activeSource?.id) return;
    if (posterUrl) URL.revokeObjectURL(posterUrl);
    posterUrl = URL.createObjectURL(poster);
    animationToggle.hidden = false;
  } catch (error) {
    if (!pageDisposed && epoch === previewEpoch && itemId === activeItem?.id && sourceId === activeSource?.id) {
      status.textContent = `${error?.message || '停止用プレビューを準備できませんでした。'} アニメーション再生と元ファイルの保存は利用できます。`;
    }
  }
}

function setupScaleInput({ width, height, startScale, startWidth, startHeight, kind, frameCount = 1 }) {
  const totalPixels = width * height * frameCount;
  const pixelLimit = kind === 'gif' ? MAX_GIF_INPUT_PIXELS : MAX_IMAGE_PIXELS;
  const physicalScale = Math.max(1, Math.min(Math.floor(MAX_IMAGE_EDGE / Math.max(width, height)), Math.floor(Math.sqrt(pixelLimit / totalPixels))));
  if (kind === 'gif') maxScale = physicalScale;
  else {
    const policyScale = resolveStaticImageMaxScale(width, height, {
      policyEnabled: outputRewardEnabled(), entitled: hasSiteReward(), sourceWidth: width, sourceHeight: height,
      maxEdge: MAX_IMAGE_EDGE, maxPixels: pixelLimit
    });
    // Keep a pre-existing larger rendition visible and selectable after expiry.
    maxScale = Math.min(physicalScale, Math.max(policyScale, Math.round(startScale || 1)));
  }
  currentScale = Math.max(1, Math.min(maxScale, Math.round(startScale || 1)));
  scaleInput.min = '1'; scaleInput.max = String(maxScale); scaleInput.value = String(currentScale);
  widthInput.min = heightInput.min = '1'; widthInput.max = heightInput.max = String(Math.max(MAX_IMAGE_EDGE, Math.round(startWidth || 0), Math.round(startHeight || 0)));
  widthInput.value = String(Math.max(1, Math.round(startWidth || width * currentScale)));
  heightInput.value = String(Math.max(1, Math.round(startHeight || height * currentScale)));
  scaleSettings.hidden = false;
  aspectLock.checked = record?.currentMetadata?.aspectLocked !== false;
  scaleNote.textContent = kind === 'png'
    ? 'ピクセルの輪郭と透明部分を保ちます。'
    : '全フレームと再生時間を保ちます。';
  scaleInput.disabled = maxScale <= 1;
  applySettings.disabled = false;
  buildScalePresets(width, height, kind, frameCount);
  updateScaleSummary(width, height, kind, frameCount);
}

function refreshScaleLimits() {
  if (!record || scaleSettings.hidden || !pngBaseSize) return;
  const frames = sourceFrames();
  if (!frames.length) return;
  const width = pngBaseSize.width; const height = pngBaseSize.height;
  const startWidth = Number(widthInput.value) || width;
  const startHeight = Number(heightInput.value) || height;
  const animated = isAnimatedOutputFormat(formatSelect.value);
  setupScaleInput({ width, height, startScale: startWidth / width, startWidth, startHeight,
    kind: animated ? 'gif' : 'png', frameCount: animated ? frames.length : 1 });
}

function buildScalePresets(width, height, kind, frameCount = 1) {
  presets.replaceChildren();
  const candidates = [1, 2, 4, currentScale, maxScale].filter((value, index, values) => values.indexOf(value) === index && value >= 1 && value <= maxScale);
  if (maxScale < 4 && !candidates.includes(maxScale)) candidates.push(maxScale);
  for (const scale of candidates) {
    if (outputDimensionGuidance({ format: formatSelect.value, width: width * scale, height: height * scale, frameCount })) continue;
    const button = document.createElement('button');
    button.className = 'output-preset'; button.type = 'button'; button.dataset.scale = String(scale);
    button.setAttribute('aria-pressed', 'false');
    const heading = document.createElement('strong'); heading.textContent = scale === currentScale && scale > 8 ? '元の書き出し' : `${scale}倍`;
    const dimensions = document.createElement('span'); dimensions.textContent = `${width * scale} × ${height * scale}px`;
    button.append(heading, dimensions);
    button.addEventListener('click', () => {
      if (applySettings.disabled) return;
      if (rewardedStaticSize(width * scale, height * scale) && !canUseOutputReward('output.static-image-upscale')) {
        status.textContent = `${outputScaleRewardLabel}を作成できません。表示中の出力は変更していません。`;
        return;
      }
      scaleInput.value = String(scale);
      widthInput.value = String(width * scale); heightInput.value = String(height * scale);
      updateScaleSummary(width, height, kind, frameCount);
      void applySelectedSize();
    });
    presets.append(button);
  }
  updatePresetSelection(width, height);
}

function updatePresetSelection(width, height) {
  const outWidth = Number(widthInput.value); const outHeight = Number(heightInput.value);
  const scale = outWidth / width;
  const isPreset = Number.isInteger(scale) && outHeight === height * scale;
  scaleInput.value = isPreset ? String(scale) : '';
  for (const button of presets.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(isPreset && Number(button.dataset.scale) === scale));
  }
}

function updateDimensionNotice() {
  const issue = outputDimensionGuidance({ format: formatSelect.value, width: Number(widthInput.value), height: Number(heightInput.value), frameCount: sourceFrames().length });
  dimensionNotice.hidden = !issue; dimensionNotice.textContent = issue?.message || '';
  dimensionNotice.dataset.summary = issue?.summary || '';
  for (const field of [widthInput, heightInput]) field.setAttribute('aria-invalid', String(Boolean(issue)));
  return issue;
}

function updateScaleSummary(width, height, kind, frameCount = 1) {
  const requested = Math.max(1, Math.min(maxScale, Math.round(Number(scaleInput.value) || currentScale || 1)));
  const outWidth = Math.max(1, Math.round(Number(widthInput.value) || width * requested));
  const outHeight = Math.max(1, Math.round(Number(heightInput.value) || height * requested));
  const uniformScale = outWidth / width === outHeight / height && Number.isInteger(outWidth / width) && outWidth / width >= 1;
  sizeSummary.textContent = `${width} × ${height}px → ${outWidth} × ${outHeight}px${uniformScale ? ` · ${outWidth / width}倍` : ''}`;
  updatePresetSelection(width, height);
  updateDimensionNotice();
  updateSettingsSummaries();
  if (kind === 'gif' && record?.mediaSource?.frames?.length) {
    const seconds = getOutputTiming(record.mediaSource.frames, { format: 'gif' }).durationMs / 1000;
    animationDetails.textContent = `${frameCount}フレーム · ${seconds.toFixed(1)}秒 · ループ再生`;
  }
}

async function readPngMetadata(blob) {
  if (blob.size > 10 * 1024 * 1024) return null;
  try { return inspectPixelPng(new Uint8Array(await blob.arrayBuffer())).metadata || null; }
  catch { return null; }
}

function sameFrameSize(frames, width, height) {
  return Number.isSafeInteger(width) && Number.isSafeInteger(height)
    && frames.length > 0 && frames.every((frame) => frame.width === width && frame.height === height);
}

async function resolveRasterOrigin(entry, frames, actualSize, signal, onProgress) {
  if (!frames.length) return { status: 'skip', reason: 'no-frames' };
  // JPEG encoding can introduce edge noise after the original frame source was captured.
  if (entry.mime === 'image/jpeg') return { status: 'skip', reason: 'lossy-output' };
  const embedded = entry.mime === 'image/png' ? await readPngMetadata(entry.sourceBlob) : null;
  const transport = entry.metadata || {};
  const claims = [];
  if (embedded) claims.push({ ...embedded, source: 'png-metadata', verified: true });
  if (Number.isSafeInteger(transport.width) && Number.isSafeInteger(transport.height)) {
    claims.push({ width: transport.width, height: transport.height, scale: Math.max(1, Math.round(transport.defaultScale || 1)), source: 'handoff-metadata', verified: false });
  }
  for (const claim of claims) {
    if (actualSize.width !== claim.width * claim.scale || actualSize.height !== claim.height * claim.scale) continue;
    if (sameFrameSize(frames, claim.width, claim.height)) {
      const sourceGrid = await inferIntegerPixelScale(frames, { signal, onProgress });
      if (sourceGrid.status === 'detected') return {
        ...sourceGrid,
        scale: sourceGrid.scale * claim.scale,
        source: claim.source
      };
      return { status: 'verified', width: claim.width, height: claim.height, scale: 1, source: claim.source, preferredScale: claim.scale };
    }
    const claimed = await verifyPixelScaleClaim(frames, claim, { signal });
    if (claimed.status === 'verified') {
      const maximal = await inferIntegerPixelScale(frames, { signal, onProgress });
      return maximal.status === 'detected' ? { ...maximal, source: claim.source } : { ...claimed, source: claim.source, preferredScale: claim.scale };
    }
  }
  const sourceSize = frames[0];
  const outputScaleX = actualSize.width / sourceSize.width;
  const outputScaleY = actualSize.height / sourceSize.height;
  if (!Number.isSafeInteger(outputScaleX) || outputScaleX < 1 || outputScaleX !== outputScaleY) {
    return { status: 'skip', reason: 'frame-size-mismatch' };
  }
  const sourceGrid = await inferIntegerPixelScale(frames, { signal, onProgress });
  if (sourceGrid.status !== 'detected') return sourceGrid;
  const scale = sourceGrid.scale * outputScaleX;
  return {
    status: 'detected',
    scale,
    width: sourceGrid.width,
    height: sourceGrid.height,
    confidence: 'pixel-evidence'
  };
}

function updateOriginMessage(detection, isAutoOutput = false) {
  originHint.hidden = true;
  originRestore.hidden = true;
  if (detection?.status === 'candidate') {
    originHint.textContent = `整数倍のまとまり（${detection.scale}倍）がありますが、単純な形のため原寸とは断定できません。サイズは変更していません。`;
    originHint.hidden = false;
  } else if (detection?.status === 'detected' && detection.confidence === 'pixel-evidence') {
    originHint.textContent = `画素ブロックが一致する最小格子は${detection.width} × ${detection.height}pxです（${detection.scale}倍）。制作時の原寸とは限りません。元画像は保持しています。`;
    originHint.hidden = false;
  } else if (detection?.status === 'verified') {
    originHint.textContent = `PiXiEEDの寸法情報から${detection.preferredScale || detection.scale}倍の出力を確認しました。元のフレームは保持しています。`;
    originHint.hidden = false;
  }
  if (isAutoOutput && originRestoreItemId && activeItem?.id === originResizeActiveItemId) {
    originRestore.hidden = false;
  }
}

async function prepareRasterSettings(entry, frames, { autoResize = true } = {}) {
  rasterSettingsController?.abort();
  const controller = new AbortController(); rasterSettingsController = controller;
  const epoch = ++rasterSettingsEpoch;
  const sourceId = activeSource?.id;
  const itemId = activeItem?.id;
  if (controller.signal.aborted || epoch !== rasterSettingsEpoch || sourceId !== activeSource?.id || itemId !== activeItem?.id) return;
  const actualSize = rasterOutputDimensions(entry);
  const detection = activeSource?.id.startsWith('local-images') ? { status: 'skip', reason: 'local-file-conversion' } : await resolveRasterOrigin(entry, frames, actualSize, controller.signal, (progress) => {
    if (!controller.signal.aborted && epoch === rasterSettingsEpoch) {
      status.textContent = `画素ブロックを確認中（コマ${progress.frameIndex + 1}/${progress.frameCount}、${progress.rowsDone}/${progress.rowsTotal}行）…`;
    }
  }).catch((error) => {
    if (error?.name === 'AbortError') return { status: 'skip', reason: 'cancelled' };
    return { status: 'skip', reason: 'inference-error' };
  });
  if (controller.signal.aborted || epoch !== rasterSettingsEpoch || sourceId !== activeSource?.id || itemId !== activeItem?.id) return;
  if (status.textContent.startsWith('画素ブロックを確認中')) status.textContent = '';
  const trusted = detection.status === 'verified';
  const reduced = detection.status === 'detected';
  const canUseOrigin = trusted || reduced;
  const width = canUseOrigin ? detection.width : frames[0].width;
  const height = canUseOrigin ? detection.height : frames[0].height;
  const declaredScale = trusted ? detection.preferredScale : 1;
  const sameSourceItem = activeItem?.sourceId === sourceId;
  const visibleSize = rasterOutputDimensions(entry);
  const visibleWidth = visibleSize.width || frames[0].width;
  const visibleHeight = visibleSize.height || frames[0].height;
  const existingOutputWidth = sameSourceItem ? visibleWidth : frames[0].width;
  const existingOutputHeight = sameSourceItem ? visibleHeight : frames[0].height;
  const savedWidth = sameSourceItem && entry.currentMetadata?.outputWidth > 0 ? entry.currentMetadata.outputWidth : 0;
  const savedHeight = sameSourceItem && entry.currentMetadata?.outputHeight > 0 ? entry.currentMetadata.outputHeight : 0;
  const startWidth = savedWidth || (canUseOrigin ? width : width * declaredScale);
  const startHeight = savedHeight || (canUseOrigin ? height : height * declaredScale);
  rasterProfile = { sourceId, width, height, status: detection.status, preferredScale: declaredScale, canUseOrigin };
  pngBaseSize = { width, height };
  const selectedOutputIsAnimated = isAnimatedOutputFormat(formatSelect.value);
  setupScaleInput({ width, height, startScale: startWidth / width, startWidth, startHeight,
    kind: selectedOutputIsAnimated ? 'gif' : 'png', frameCount: selectedOutputIsAnimated ? frames.length : 1 });
  scaleNote.textContent = canUseOrigin
    ? '原寸候補を基準に設定しました。表示倍率とは別に出力サイズを変更できます。'
    : '元フレームを保持したまま、出力サイズだけを変更できます。';
  updateScaleSummary(width, height, frames.length > 1 ? 'gif' : 'png', frames.length);
  const pixelEvidence = reduced || trusted;
  for (const node of [image, timelineCanvas]) node.dataset.pixelArt = String(pixelEvidence);
  const animatedPreview = frames.length > 1 && ['image/gif', 'image/apng'].includes(activeItem?.mime);
  if (animatedPreview) void prepareGifPoster(entry.blob);
  else if (timelineCanvas.hidden && pixelEvidence && activeItem?.mime?.startsWith('image/') && activeItem.mime !== 'image/svg+xml') {
    const dimensions = rasterOutputDimensions(entry);
    void showRasterPreview(entry.blob, { ...dimensions, pixelArt: true });
  }
  const currentWidth = existingOutputWidth || frames[0].width;
  const currentHeight = existingOutputHeight || frames[0].height;
  const needsAutoResize = autoResize && sameSourceItem && pixelEvidence && (currentWidth > width || currentHeight > height)
    && (currentWidth !== width || currentHeight !== height);
  const shouldAutoSelectOrigin = shouldAutoSelectPixelOrigin({
    selection: activeItem?.metadata?.pixelOriginChoice || record.currentMetadata?.pixelOriginChoice,
    needsAutoResize
  });
  const matchingOutput = outputItems.find((item) => item.id !== activeItem?.id && item.sourceId === sourceId
    && Number(item.metadata?.outputWidth) === width && Number(item.metadata?.outputHeight) === height
    && item.extension === activeItem?.extension);
  if (matchingOutput && shouldAutoSelectOrigin) {
    originRestoreItemId = activeItem.id;
    originResizeActiveItemId = matchingOutput.id;
    updateOriginMessage(detection, true);
    setActiveItem(matchingOutput); fillSourceAndFormatControls({ preferredFormat: matchingOutput.extension }); renderOutputItems();
    return;
  }
  updateOriginMessage(detection, activeItem?.id === originResizeActiveItemId);
  if (shouldAutoSelectOrigin && !matchingOutput) {
    if (outputItems.length >= 12) {
      status.textContent = '原寸候補は見つかりましたが、出力項目が上限です。元のファイルはそのまま保存できます。';
      return;
    }
    originRestoreItemId = activeItem.id;
    status.textContent = '整数倍の拡大を確認しました。元のファイルを残し、原寸候補の出力を準備しています…';
    await generateOutputItem({ sourceId, formatValue: activeItem.extension, dimensions: { width, height }, preservePrevious: true, autoPixelOrigin: true });
  }
}

function targetDimensions() {
  const requiresIntegerEnlargement = isStaticOutputFormat(formatSelect.value);
  return validateOutputDimensions({ width: widthInput.value, height: heightInput.value, format: formatSelect.value,
    frameCount: sourceFrames().length, requiresIntegerEnlargement,
    isIntegerEnlargement: requiresIntegerEnlargement ? isIntegerStaticImageEnlargement : null,
    originalSize: requiresIntegerEnlargement ? outputSourceOriginalSize(activeSource?.id, sourceFrames()) : null,
    maxEdge: MAX_IMAGE_EDGE, maxPixels: MAX_IMAGE_PIXELS });
}

async function applySelectedSize() {
  if (!record || applySettings.disabled) return;
  let dimensions;
  try { dimensions = targetDimensions(); }
  catch (error) { status.textContent = error?.message || '出力サイズを確認してください。'; return; }
  const hasRewardUpscale = rewardedStaticSize(dimensions.width, dimensions.height);
  if (hasRewardUpscale && !canUseOutputReward('output.static-image-upscale')) {
    status.textContent = `${outputScaleRewardLabel}を作成できません。現在の出力と元の素材は保持されています。`;
    return;
  }
  return generateOutputItem({ dimensions, staticEntitledAtStart: outputRewardEnabled() && hasSiteReward(), pixelOriginChoice: 'custom' });
}

function displayFormat(entry) {
  if (entry.mime === 'image/png') return 'PNG画像';
  if (entry.mime === 'image/jpeg') return 'JPEG画像';
  if (entry.mime === 'image/webp') return 'WebP画像';
  if (entry.mime.startsWith('audio/') && entry.mime !== 'audio/wav') return `${entry.extension.toUpperCase()}音声`;
  if (entry.mime === 'image/svg+xml') return 'SVGベクター画像';
  if (entry.mime === 'image/gif') return 'GIFアニメーション';
  if (entry.mime === 'image/apng') return 'APNGアニメーション';
  if (entry.mime === 'audio/wav') return 'WAV音声';
  if (entry.mime === 'video/mp4') return 'MP4動画';
  if (entry.mime === 'video/webm') return 'WebM動画';
  return `${entry.extension.toUpperCase()}ファイル`;
}

function setMedia(entry) {
  const mediaEpoch = ++previewMediaEpoch;
  materialPreviewController?.abort(); materialPreviewController = null;
  if (materialPreviewUrl) { URL.revokeObjectURL(materialPreviewUrl); materialPreviewUrl = null; }
  materialPreviewActive = false;
  const type = entry.mime;
  releaseRasterPreview();
  if (posterUrl) URL.revokeObjectURL(posterUrl);
  posterUrl = null;
  animationStopped = false;
  rasterProfile = null;
  animationToggle.hidden = true;
  animationToggle.textContent = 'アニメーションを停止';
  animationToggle.setAttribute('aria-pressed', 'false');
  image.hidden = audio.hidden = video.hidden = fileCard.hidden = true;
  image.onload = null;
  image.onerror = null;
  timelineCanvas.hidden = true; timelinePlay.hidden = true; stopTimelinePreview();
  scaleSettings.hidden = animationSettings.hidden = audioSettings.hidden = true;
  originHint.hidden = originRestore.hidden = true;
  rasterSettingsController?.abort();
  if (type.startsWith('image/')) {
    image.onerror = () => {
      if (pageDisposed || mediaEpoch !== previewMediaEpoch) return;
      image.hidden = true;
      fileExtension.textContent = (activeItem?.extension || record?.extension || 'file').toUpperCase();
      fileTitle.textContent = 'プレビューを表示できませんでした';
      fileDescription.textContent = 'ブラウザーが画像を表示できませんでした。画像の形式やサイズを確認し、必要なら小さくして再度お試しください。元ファイルはダウンロードできます。';
      fileCard.hidden = false;
      status.textContent = 'プレビューに失敗しました。元ファイルはダウンロードできます。';
      updatePreviewControls();
    };
    fileExtension.textContent = (activeItem?.extension || record?.extension || 'file').toUpperCase();
    fileTitle.textContent = 'プレビューを準備しています';
    fileDescription.textContent = '少しお待ちください。';
    fileCard.hidden = false;
    const frames = sourceFrames(activeSource);
    const useTimeline = activeSource?.id.startsWith('local-images') && frames.length > 1 && !['image/gif', 'image/apng'].includes(type) && !Number.isInteger(activeItem?.metadata?.staticFrameIndex);
    const dimensions = rasterOutputDimensions(entry);
    const animated = frames.length > 1 && ['image/gif', 'image/apng'].includes(type);
    setPreviewSourceDimensions(image, dimensions.width, dimensions.height);
    image.style.width = 'auto';
    image.style.height = 'auto';
    image.onload = () => { displayMetadata(record, currentBlob, dimensions.width || image.naturalWidth, dimensions.height || image.naturalHeight); updatePreviewControls(); };
    image.dataset.pixelArt = String(hasPixelArtEvidence());
    image.hidden = true;
    if (type === 'image/svg+xml') {
      image.src = fileUrl;
      image.hidden = false;
      fileCard.hidden = true;
    } else if (!useTimeline) {
      void showRasterPreview(entry.blob, {
        ...dimensions,
        animated: animated || ['image/gif', 'image/apng'].includes(type),
        pixelArt: hasPixelArtEvidence()
      });
    }
    if (useTimeline) { fileCard.hidden = true; timelineCanvas.hidden = false; timelinePlay.hidden = false; paintTimelineFrame(0); }
    image.alt = `${entry.title || '作品'}の${['image/gif', 'image/apng'].includes(type) ? 'アニメーション' : '画像'}プレビュー`;
    if (frames.length) {
      animationSettings.hidden = !animated;
      animationToggle.hidden = true;
      scaleSettings.hidden = false;
      void prepareRasterSettings(entry, frames);
    } else {
      scaleSettings.hidden = true;
      if (type === 'image/png') status.textContent = '画像の元ピクセルを読み込めないため、サイズ変更は使えません。元のファイルはそのまま保存できます。';
      animationSettings.hidden = true;
    }
    if (record.metadata?.previewOnly || activeItem?.metadata?.previewOnly) {
      status.textContent = 'プレビューのみ · 編集・変換はできません · 原本を保存できます。';
      scaleSettings.hidden = animationSettings.hidden = audioSettings.hidden = true;
      applySettings.disabled = true;
      image.alt = `${entry.title || entry.filename || '原本'}のプレビュー（編集・変換不可）`;
    }
  } else if (type.startsWith('audio/')) {
    audio.hidden = false; audio.src = fileUrl;
    fileCard.hidden = true;
    const itemMetadata = { ...entry.metadata, ...entry.currentMetadata };
    if (itemMetadata.sampleRate || itemMetadata.loops || activeSource?.kind === 'audio-song') {
      const rate = itemMetadata.sampleRate ? `${Number((itemMetadata.sampleRate / 1000).toFixed(2))}kHz` : '';
      const loops = itemMetadata.loops ? `${itemMetadata.loops}回ループ` : '';
      const channels = activeSource?.kind === 'audio-buffer' ? (activeSource.channels.length === 1 ? 'モノラル' : 'ステレオ') : 'ステレオ';
      audioDetails.textContent = [`${channels} · ${type === 'audio/wav' ? '16-bit PCM' : '圧縮音声'}`, rate, loops].filter(Boolean).join(' · ') || '曲をWAV音声に書き出しました。';
      audioSettings.hidden = false;
    }
  } else if (type.startsWith('video/')) {
    video.hidden = false; video.src = fileUrl;
    fileCard.hidden = true;
  } else {
    fileTitle.textContent = 'ファイルを準備しました';
    fileDescription.textContent = entry.metadata?.description || 'この形式はPiXiEED内でプレビューできません。';
    fileCard.hidden = false;
  }
  updatePreviewControls();
  updateSettingsSummaries();
  updateSequenceControls();
}

async function hydrateOutputRecord(nextRecord, { isCurrent = () => !pageDisposed } = {}) {
  let nextMediaSources = nextRecord.mediaSources || [];
  if (nextRecord.materialInputState !== 'empty' && !nextMediaSources.length && nextRecord.mediaSource) nextMediaSources = [{ id: 'legacy', label: '元の画像', kind: 'legacy-image', mediaSource: nextRecord.mediaSource }];
  if (nextRecord.materialInputState !== 'empty' && !nextMediaSources.length && !nextRecord.materialInputState && nextRecord.mime.startsWith('image/') && !nextRecord.metadata?.previewOnly) {
    let sourceUrlToRelease = null; let sourceCanvas = null;
    try {
      const original = new Image(); sourceUrlToRelease = URL.createObjectURL(nextRecord.sourceBlob); original.src = sourceUrlToRelease; await original.decode();
      if (!isCurrent()) return false;
      if (original.naturalWidth * original.naturalHeight <= MAX_IMAGE_PIXELS) {
        sourceCanvas = document.createElement('canvas'); sourceCanvas.width = original.naturalWidth; sourceCanvas.height = original.naturalHeight;
        const context = sourceCanvas.getContext('2d', { willReadFrequently: true }); context.drawImage(original, 0, 0);
        const pixels = context.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
        const mediaSource = { kind: 'rgba-frames', width: sourceCanvas.width, height: sourceCanvas.height, frames: [{ width: sourceCanvas.width, height: sourceCanvas.height, data: new Uint8Array(pixels.data) }], totalPlays: 1 };
        nextMediaSources = [{ id: 'legacy', label: '元の画像', kind: 'rgba-frames', mediaSource }];
      }
    } catch { /* Keep the original file downloadable when pixel decoding is unavailable. */ }
    finally { if (sourceCanvas) sourceCanvas.width = sourceCanvas.height = 1; if (sourceUrlToRelease) URL.revokeObjectURL(sourceUrlToRelease); }
  }
  if (!isCurrent()) return false;
  if (nextRecord.materialInputState !== 'empty' && !nextMediaSources.length) nextMediaSources = [{ id: 'legacy', label: nextRecord.source || '元のファイル', kind: 'legacy-file', blob: nextRecord.sourceBlob, mime: nextRecord.mime, extension: nextRecord.extension }];
  const importedTotalPlays = nextMediaSources.find((source) => source.mediaSource?.totalPlays !== undefined || source.mediaSource?.loopCount !== undefined)?.mediaSource?.totalPlays ?? nextMediaSources.find((source) => source.mediaSource?.loopCount !== undefined)?.mediaSource?.loopCount ?? 0;
  const nextMediaSettings = { playbackRate: nextRecord.mediaSettings?.playbackRate || 1, totalPlays: nextRecord.mediaSettings?.totalPlays ?? nextRecord.mediaSettings?.loopCount ?? importedTotalPlays, musicTotalPlays: Math.max(1, Math.min(8, Number(nextRecord.mediaSettings?.musicTotalPlays) || 1)), musicSourceId: nextRecord.mediaSettings?.musicSourceId || '' };
  const nextOutputItems = nextRecord.outputs?.length ? nextRecord.outputs : [{ id: 'default', sourceId: nextMediaSources[0]?.id || '', mime: nextRecord.mime, extension: nextRecord.extension, filename: nextRecord.filename, blob: nextRecord.blob, metadata: nextRecord.currentMetadata || {} }];
  const nextActiveItem = nextOutputItems[0];
  if (!nextActiveItem.sourceId && !nextRecord.materialInputState) nextActiveItem.sourceId = nextMediaSources[0]?.id || '';
  if (!isCurrent()) return false;
  record = nextRecord; mediaSources = nextMediaSources; mediaSettings = nextMediaSettings; outputItems = nextOutputItems; activeItem = nextActiveItem;
  // Preserve an explicit editor handoff context independently of translated UI copy.
  let editorHandoff = false;
  try { editorHandoff = /^\/(?:draw|audio|camera)\//.test(new URL(record.returnUrl, location.origin).pathname); } catch {}
  outputLayout.dataset.editorHandoff = String(editorHandoff);
  outputStart.hidden = true; outputLayout.hidden = false;
  pageTitle.textContent = record.title || '出力ファイル';
  intro.textContent = record.source
    ? `${record.source}からのファイルです。プレビューを表示しました。すぐに「ダウンロード」できます。`
    : 'プレビューを表示しました。すぐに「ダウンロード」できます。';
  returnLink.href = record.returnUrl;
  returnLink.textContent = new URL(record.returnUrl, location.origin).pathname === '/output/' ? '素材選択へ戻る' : '編集画面へ戻る';
  setActiveItem(activeItem); fillSourceAndFormatControls({ preferredFormat: activeItem.extension }); renderOutputItems();
  renderAssets(); updateSequenceControls();
  filename.setAttribute('aria-label', `ファイル名（.${activeItem.extension}は固定）`);
  // The outer startup signals readiness only after all output modules mount.
  return true;
}

async function mount() {
  const params = new URLSearchParams(outputEntrySearch());
  if (params.getAll('id').length === 0) {
    showStart();
    const freshConverterEntry = getToolStartRoute(location.pathname)?.id === 'convert'
      && isFreshToolStartRequest(location.href, history.state);
    if (!freshConverterEntry && !isOutputEntryPath(location.pathname)) notifyToolEntryReady(false);
    return;
  }
  if (params.getAll('id').length !== 1) { setError('出力IDが複数あります。ツール一覧から新しく開いてください。'); notifyToolEntryReady(false); return; }
  try {
    const nextRecord = await readToolOutput(params.get('id'));
    await hydrateOutputRecord(nextRecord);
  } catch (error) { setError(error?.message || '端末内の出力を開けませんでした。'); notifyToolEntryReady(false); }
}

startChoose.addEventListener('click', () => fileInput.click());
addAssetsButton.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => { void handleImport(fileInput.files); });
replacementInput.addEventListener('change', () => { void handleImport(replacementInput.files, { replaceAudio: true }); });
cancelImport.addEventListener('click', () => importController?.abort());
cancelGeneration.addEventListener('click', () => { generationController?.abort(); importController?.abort(); });
dropTarget.addEventListener('click', (event) => { if (event.target === dropTarget) fileInput.click(); });
dropTarget.addEventListener('dragover', (event) => { event.preventDefault(); dropTarget.classList.add('is-over'); });
dropTarget.addEventListener('dragleave', (event) => { if (!dropTarget.contains(event.relatedTarget)) dropTarget.classList.remove('is-over'); });
dropTarget.addEventListener('drop', (event) => { event.preventDefault(); dropTarget.classList.remove('is-over'); void handleImport(event.dataTransfer?.files); });
timelinePlay.addEventListener('click', () => {
  if (timelineTimer !== null) { stopTimelinePreview(); return; }
  if (sourceFrames().length < 2) return;
  timelineFrameIndex = 0; timelinePlay.dataset.loop = '0';
  timelinePlay.setAttribute('aria-pressed', 'true'); timelinePlay.textContent = 'コマ送りを停止';
  paintTimelineFrame(0);
  const delay = effectiveFrameDelay(sourceFrames()[0], formatSelect.value, Number(mediaSettings.playbackRate) || 1);
  timelineTimer = setTimeout(playTimelineNext, delay);
});
fpsPreset.addEventListener('change', () => { if (fpsPreset.value) fpsInput.value = fpsPreset.value; });
async function applySelectedFps() {
  if (mediaWritePending || generationController || importController || !activeSource) return false;
  const frames = sourceFrames();
  if (frames.length < 2) return false;
  const formatValue = formatSelect.value;
  const options = formatValue === 'gif' ? { minDelayMs: 20, maxDelayMs: 655350 } : { minDelayMs: 1, maxDelayMs: 3600000 };
  let delayMs;
  try { delayMs = outputFpsToDelayMs(Number(fpsInput.value), options); }
  catch { status.textContent = formatValue === 'gif' ? 'GIFに設定できるFPSは約0.00153〜50です。' : 'FPSは0.000278〜1000の範囲で指定してください。'; return; }
  const selectedSourceId = activeSource.id;
  const nextFrames = frames.map((frame) => ({ ...frame, delayMs }));
  return persistMediaSources(mediaSources.map((source) => source.id === selectedSourceId
    ? { ...source, mediaSource: { ...source.mediaSource, frames: nextFrames } }
    : source), { ...mediaSettings, playbackRate: 1 }, { mutation: 'settings' });
}
applyFps.addEventListener('click', () => { void applySelectedFps(); });
loopCount.addEventListener('change', () => { void persistMediaSources(mediaSources, { ...mediaSettings, totalPlays: Number(loopCount.value) }, { mutation: 'settings' }); });
musicTotalPlaysControl?.addEventListener('change', () => {
  const plays = Number(musicTotalPlaysControl.value);
  const maximum = Math.max(1, ...[...musicTotalPlaysControl.options].filter((option) => !option.disabled).map((option) => Number(option.value) || 1));
  if (!Number.isSafeInteger(plays) || plays < 1 || plays > maximum) { musicTotalPlaysControl.value = String(mediaSettings.musicTotalPlays || 1); return; }
  void persistMediaSources(mediaSources, { ...mediaSettings, musicTotalPlays: plays }, { mutation: 'settings' });
});
musicSourceSelect?.addEventListener('change', () => {
  const source = availableMusicSources().find((item) => item.id === musicSourceSelect.value);
  if (!source) { updateMusicPlayControl(); return; }
  void persistMediaSources(mediaSources, { ...mediaSettings, musicSourceId: source.id }, { mutation: 'settings' });
});
createAudioButton.addEventListener('click', () => { void generateOutputItem({ sourceId: sourceSelect.value, formatValue: formatSelect.value }); });
createVideoButton.addEventListener('click', () => { void generateOutputItem({ sourceId: sourceSelect.value, formatValue: formatSelect.value }); });
batchSave.addEventListener('click', () => {
  const policyEnabled = outputRewardEnabled();
  const entitledAtStart = selectedOutputIds.size > 1 ? (!policyEnabled || requireSiteReward('output.batch')) : !policyEnabled;
  const batch = resolveOutputBatchSelection(outputItems, selectedOutputIds, { policyEnabled, entitled: entitledAtStart });
  if (!batch.allowed) {
    status.textContent = batch.selected.length > OUTPUT_REWARD_BATCH_LIMIT
      ? `一度に保存できるのは${OUTPUT_REWARD_BATCH_LIMIT}項目です。選択を減らしてください。`
      : '一括保存は最大${OUTPUT_REWARD_BATCH_LIMIT}項目です。選択した作品と出力は保持されています。';
    return;
  }
  const started = triggerOutputBatchDownload(batch.selected, { urlForItem: (item) => generatedDownloadUrls.get(item.id) });
  status.textContent = started > 1
    ? `${started}項目のダウンロードを開始しました。ブラウザーが許可を尋ねた場合は、複数ファイルの保存を許可してください。`
    : 'ダウンロードを開始しました。完了はブラウザーの保存先で確認してください。';
  for (const item of batch.selected.slice(0, started)) trackSave(item);
});
returnGate = createConversionReturnGate({
  pending: () => pendingWrites,
  navigate: href => location.assign(href),
  isCurrent: () => !pageDisposed,
  reportFailure() { status.textContent = '保存の反映を確認できませんでした。この画面で設定を確認し、もう一度お試しください。'; },
});
returnLink.addEventListener('click', async (event) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || (!pendingWrites.size && !returnGate.pending)) return;
  event.preventDefault();
  try { await returnGate.request(returnLink.href); }
  catch { status.textContent = '戻れませんでした。この画面で出力と設定を確認してください。'; }
});
window.addEventListener('beforeunload', (event) => {
  if (!pendingWrites.size) return;
  event.preventDefault();
  event.returnValue = '';
});

filename.addEventListener('input', () => {
  if (activeItem) {
    activeItem.metadata = { ...activeItem.metadata, userFilename: true };
    record.currentMetadata = activeItem.metadata;
  }
  syncFilename();
});
filename.addEventListener('change', async () => {
  if (!record) return;
  try {
    const updated = { ...activeItem, filename: currentFilename(), metadata: { ...activeItem.metadata, userFilename: true } };
    await persistOutputItems(outputItems.map((item) => item.id === activeItem.id ? updated : item));
    record.filename = activeItem.filename; renderOutputItems();
  } catch { status.textContent = 'ファイル名を保持できませんでした。画面を閉じる前にもう一度入力してください。'; }
});
formatButton.addEventListener('click', () => {
  formatPicker.hidden = !formatPicker.hidden;
  formatButton.setAttribute('aria-expanded', String(!formatPicker.hidden));
  if (!formatPicker.hidden) formatSelect.focus();
});
sourceSelect.addEventListener('change', () => {
  const source = mediaSources.find((item) => item.id === sourceSelect.value);
  activeSource = source || activeSource;
  rasterProfile = null;
  record.mediaSource = activeSource?.mediaSource || null;
  const formats = sourceFormats(source);
  stopTimelinePreview();
  fillSourceAndFormatControls({ preferredFormat: activeItem?.extension });
  const nextFormat = formats.some(([value]) => value === activeItem?.extension) ? activeItem.extension : formats[0]?.[0];
  if (isNativeAudioFormat(nextFormat)) { createAudioButton.hidden = false; status.textContent = '音声作成ボタンを押すと変換を開始します。'; return; }
  if (isVideoFormat(nextFormat)) { createVideoButton.hidden = false; status.textContent = '動画を作成するには、作成ボタンを押してください。'; return; }
  const frames = sourceFrames(source);
  void (async () => {
    if (frames.length) await prepareRasterSettings(record, frames, { autoResize: false });
    if (source?.id !== activeSource?.id) return;
    await generateOutputItem({ sourceId: source?.id, formatValue: nextFormat });
  })();
});
formatSelect.addEventListener('change', () => {
  if (isRewardedOutputFormat(formatSelect.value) && !canUseOutputReward('output.advanced-format')) {
    formatSelect.value = activeItem?.extension || 'png';
    updateFormatSettings();
    createVideoButton.hidden = !isVideoFormat();
    updateMusicPlayControl();
    updateSequenceControls();
    status.textContent = 'この形式を作成できません。現在の出力はそのままです。';
    return;
  }
  updateFormatSettings();
  refreshScaleLimits();
  updateDimensionNotice();
  createVideoButton.hidden = !isVideoFormat();
  updateMusicPlayControl();
  updateSequenceControls();
  if (isNativeAudioFormat()) { status.textContent = '音声作成ボタンで変換を開始します。音声の長さ程度の時間がかかります。'; return; }
  if (isVideoFormat()) { status.textContent = '動画の作成には少し時間がかかります。「この設定で動画を作る」を押して開始してください。'; return; }
  void generateOutputItem({ sourceId: sourceSelect.value, formatValue: formatSelect.value });
});
stillFrameSelect.addEventListener('change', () => { void generateOutputItem({ sourceId: sourceSelect.value, formatValue: formatSelect.value }); });
for (const control of [gifBackgroundMode, gifBackgroundColor]) control.addEventListener('change', () => { updateFormatSettings(); if (formatSelect.value === 'gif') void generateOutputItem({ sourceId: sourceSelect.value, formatValue: 'gif' }); });
jpegSetting.addEventListener('change', () => {
  if (['jpeg', 'webp'].includes(formatSelect.value)) void generateOutputItem({ sourceId: sourceSelect.value, formatValue: formatSelect.value });
});
pngBackgroundMode.addEventListener('change', () => {
  updateFormatSettings();
  if (formatSelect.value === 'png') void generateOutputItem({ sourceId: sourceSelect.value, formatValue: formatSelect.value });
});
pngBackgroundColor.addEventListener('change', () => {
  if (formatSelect.value === 'png' && pngBackgroundMode.value === 'color') void generateOutputItem({ sourceId: sourceSelect.value, formatValue: formatSelect.value });
});
jpegQuality.addEventListener('input', () => { jpegQualityValue.value = `${jpegQuality.value}%`; jpegQualityValue.textContent = `${jpegQuality.value}%`; });
jpegQuality.addEventListener('change', () => {
  if (['jpeg', 'webp'].includes(formatSelect.value)) void generateOutputItem({ sourceId: sourceSelect.value, formatValue: formatSelect.value });
});
addOutputItem.addEventListener('click', () => { void addOutput(false); });
copyOutputItem.addEventListener('click', () => { void addOutput(true); });
deleteOutputItem.addEventListener('click', () => { void removeActiveOutput(); });
download.addEventListener('click', (event) => {
  if (!record || !fileUrl || !currentBlob) { event.preventDefault(); return; }
  syncFilename();
  status.textContent = 'ダウンロードを開始しました。完了はブラウザーの保存先で確認してください。';
  trackSave(activeItem);
});
viewFitButton.addEventListener('click', () => setPreviewZoom(1));
viewZoomOut.addEventListener('click', () => setPreviewZoom(previewZoom / 1.25));
viewZoomIn.addEventListener('click', () => setPreviewZoom(previewZoom * 1.25));
originRestore.addEventListener('click', async () => {
  const previous = outputItems.find((item) => item.id === originRestoreItemId);
  if (!previous) { originRestore.hidden = true; return; }
  rasterSettingsController?.abort();
  rasterSettingsEpoch += 1;
  const selected = { ...previous, metadata: { ...previous.metadata, pixelOriginChoice: 'original' } };
  try {
    await persistOutputItems(outputItems.map((item) => item.id === selected.id ? selected : item));
  } catch (error) {
    status.textContent = error?.message || '元のサイズを選択として保存できませんでした。出力は保持されています。';
    return;
  }
  originRestoreItemId = '';
  originResizeActiveItemId = '';
  const restored = outputItems.find((item) => item.id === selected.id) || selected;
  setActiveItem(restored);
  fillSourceAndFormatControls({ preferredFormat: restored.extension });
  renderOutputItems();
  status.textContent = '元のサイズの出力を選択しました。';
});
scaleInput.addEventListener('input', () => {
  if (!record) return;
  const frame = sourceFrames()[0]; const base = pngBaseSize || frame;
  const scale = Math.max(1, Math.min(maxScale, Math.round(Number(scaleInput.value) || 1)));
  if (base?.width && base?.height && rewardedStaticSize(base.width * scale, base.height * scale)
      && !canUseOutputReward('output.static-image-upscale')) {
    restoreScaleFieldDimensions(); scaleInput.value = String(currentScale);
    status.textContent = `${outputScaleRewardLabel}を作成できません。元のサイズと表示中の出力は保持されています。`;
    return;
  }
  const width = pngBaseSize?.width || frame?.width; const height = pngBaseSize?.height || frame?.height;
  if (!width || !height) return;
  widthInput.value = String(width * scale); heightInput.value = String(height * scale);
  updateScaleSummary(width, height, sourceFrames().length > 1 ? 'gif' : 'png', sourceFrames().length || 1);
});
function onDimensionInput(axis) {
  if (!record) return;
  const frame = sourceFrames()[0]; const width = pngBaseSize?.width || frame?.width; const height = pngBaseSize?.height || frame?.height;
  if (!width || !height) return;
  if (aspectLock.checked) {
    if (axis === 'width' && Number(widthInput.value) > 0) heightInput.value = String(Math.max(1, Math.round(Number(widthInput.value) * height / width)));
    if (axis === 'height' && Number(heightInput.value) > 0) widthInput.value = String(Math.max(1, Math.round(Number(heightInput.value) * width / height)));
  }
  updateScaleSummary(width, height, sourceFrames().length > 1 ? 'gif' : 'png', sourceFrames().length || 1);
}
widthInput.addEventListener('input', () => onDimensionInput('width'));
heightInput.addEventListener('input', () => onDimensionInput('height'));
function restoreScaleFieldDimensions() {
  const frame = sourceFrames()[0];
  const baseWidth = pngBaseSize?.width || frame?.width || 0;
  const baseHeight = pngBaseSize?.height || frame?.height || 0;
  if (!baseWidth || !baseHeight) return;
  const current = rasterOutputDimensions(activeItem);
  widthInput.value = String(current.width || baseWidth);
  heightInput.value = String(current.height || baseHeight);
  updateScaleSummary(baseWidth, baseHeight, sourceFrames().length > 1 ? 'gif' : 'png', sourceFrames().length || 1);
}
function gateManualScaleChange() {
  if (!record) return;
  if (rewardedStaticSize(Number(widthInput.value), Number(heightInput.value))
      && !canUseOutputReward('output.static-image-upscale')) {
    restoreScaleFieldDimensions();
    status.textContent = `${outputScaleRewardLabel}を設定できません。保存済みのサイズは変更していません。`;
  }
}
widthInput.addEventListener('change', gateManualScaleChange);
heightInput.addEventListener('change', gateManualScaleChange);
aspectLock.addEventListener('change', () => { if (aspectLock.checked) onDimensionInput('width'); });
applySettings.addEventListener('click', () => { void applySelectedSize(); });
cancelSettings.addEventListener('click', () => { generationController?.abort(); });
animationToggle.addEventListener('click', () => {
  if (!posterUrl || !['image/gif', 'image/apng'].includes(record?.mime)) return;
  animationStopped = !animationStopped;
  image.src = animationStopped ? posterUrl : fileUrl;
  animationToggle.textContent = animationStopped ? 'アニメーションを再生' : 'アニメーションを停止';
  animationToggle.setAttribute('aria-pressed', String(animationStopped));
});
function interruptNativeAudioGeneration() {
  if (generationController && isNativeAudioFormat()) generationController.abort();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) interruptNativeAudioGeneration(); });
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
