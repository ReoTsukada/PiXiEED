import { ANIMATION_MAX_DIMENSION } from './animation-core.mjs?rev=20261116-normal-release-2';
import { mountToolHeaderControls } from '../tool-header-controls.mjs?rev=20261111-output-offerwall-1&nav=20261016-tool-operations-1';
import { mountProjectWorkspace } from './project-workspace.mjs?rev=20261128-gallery-three-rows-1';
import { createCameraPlacementMapping, createCameraPlacementRenderer, drawCameraPlacementBoundary, sampleCameraFrameToPlacement, cameraPlacementOverlaySize, planCameraPlacementMemory } from './camera-placement-preview.mjs?rev=20261210-camera-placement-overlay-16px-1';

// Scope the original camera styles rather than maintaining a second, reduced camera UI.
function scopedRules(rules) {
  const prefix = 'body.creation-suite[data-creation-mode="camera"]';
  function selectors(value) {
    const parts = []; let start = 0, depth = 0;
    for (let i = 0; i < value.length; i++) {
      if ('(['.includes(value[i])) depth++;
      if (')]'.includes(value[i])) depth--;
      if (value[i] === ',' && depth === 0) { parts.push(value.slice(start, i)); start = i + 1; }
    }
    parts.push(value.slice(start));
    return parts.map(part => {
      const selector = part.trim();
      return /^(?:html|body|:root)(?=$|[\s.:#\[])/.test(selector)
        ? selector.replace(/^(?:html|body|:root)/, prefix) : `${prefix} ${selector}`;
    }).join(',');
  }
  return [...rules].map(rule => {
    if (rule.type === CSSRule.STYLE_RULE) {
      // The standalone camera's page resets do not own the shared Draw shell.
      if (rule.selectorText === ':root') {
        const variables = [...rule.style].filter(name => name.startsWith('--')).map(name => `${name}:${rule.style.getPropertyValue(name)};`).join('');
        return `${prefix}{${variables}}`;
      }
      if (['*', 'html, body', 'body', 'button, a', ':focus-visible'].includes(rule.selectorText)) return '';
      return `${selectors(rule.selectorText)}{${rule.style.cssText}}`;
    }
    if (rule.type === CSSRule.KEYFRAMES_RULE) return rule.cssText;
    if (rule.cssRules) return `${rule.cssText.slice(0, rule.cssText.indexOf('{'))}{${scopedRules(rule.cssRules)}}`;
    return rule.cssText;
  }).join('\n');
}

/** Full camera engine and controls occupy the Draw shell's stage, dock, header and shutter slot. */
export async function mountCreationCamera({ scope, board, dock, nav, draw, getAudio, onReturn, onNavigate, onProjectSettings, onProjectStatus, isActive, isCurrent = isActive, initialPointer = null }) {
  const existingNodes = new Set(document.querySelectorAll('*'));
  const bodyClasses = new Set(document.body.classList);
  const transferReady = document.body.getAttribute('data-tool-transfer-ready');
  let style = null, observer = null, controlStateObserver = null, instance = null, workspace = null;
  try {
  if (scope?.disposed || !isCurrent()) throw new Error('カメラモードが終了しました。');
  const assertCurrent = () => { if (scope?.disposed || !isCurrent()) throw new Error('カメラモードが終了しました。'); };
  // All three assets are mandatory for the explicitly selected camera. Start
  // their downloads together, while retaining scoped cancellation and errors.
  const settle = promise => promise.then(value => ({ value }), error => ({ error }));
  const readAsset = async (url, message) => {
    const response = await fetch(url, { signal:scope.signal });
    assertCurrent();
    if (!response.ok) throw new Error(message);
    const value = await response.text(); assertCurrent(); return value;
  };
  const prepared = async promise => {
    const result = await promise; assertCurrent();
    if (result.error) throw result.error;
    return result.value;
  };
  const markupLoad = settle(readAsset('/pixel-camera.html', '撮影の操作を読み込めません。'));
  const stylesheetLoad = settle(readAsset('/css/pixel-lens-camera.css?rev=20261006-camera-upload-1', '撮影の表示を読み込めません。'));
  const appLoad = settle(import('../pixel-lens/app.mjs?rev=20261207-selection-camera-layout-1'));
  const markup = await prepared(markupLoad);
  const template = new DOMParser().parseFromString(markup, 'text/html');
  const surface = template.querySelector('#pixelStudio'), controls = surface?.querySelector('.lc-bottom'), shutter = template.querySelector('#capture');
  if (!surface || !controls || !shutter) throw new Error('撮影の操作が不足しています。');
  // The retained camera lives inside an already bounded stage. Keep the start
  // instruction separate from optional device help, rather than inheriting a
  // whole-page error card and reserving the outer header/navigation twice.
  const welcomeCopy = surface.querySelector('.lc-fallback-copy');
  const welcomeTitle = welcomeCopy.querySelector('h2');
  welcomeTitle.textContent = 'カメラを開始';
  const deviceHelp = document.createElement('details'); deviceHelp.className = 'creation-camera-device-help';
  const deviceHelpSummary = document.createElement('summary'); deviceHelpSummary.textContent = 'カメラを使えないとき';
  deviceHelp.append(deviceHelpSummary);
  for (const paragraph of [...welcomeCopy.querySelectorAll('p:not(#cameraUnavailableReason)')]) deviceHelp.append(paragraph);
  const fileHint = document.createElement('p'); fileHint.className = 'creation-camera-file-hint';
  fileHint.textContent = '画像は下の「ファイル」から読み込めます。';
  welcomeCopy.append(fileHint, deviceHelp);
  const stylesheet = await prepared(stylesheetLoad);
  style = document.createElement('style'); style.media = 'not all'; style.textContent = stylesheet;
  document.head.append(style);
  const scoped = scopedRules(style.sheet.cssRules);
  // Add a small, explicit set of visual cues to the remaining text-first
  // camera actions. Keep their words and accessible names: these actions can
  // be unfamiliar on touch screens, so the glyph supplements the label.
  const cameraActionIcons = `
    body.creation-suite[data-creation-mode="camera"] :is(#cameraChooseImage,#cameraFallbackChoose)::before,
    body.creation-suite[data-creation-mode="camera"] #useCameraImage::before { content:""; display:inline-block; flex:0 0 18px; width:18px; height:18px; margin-inline-end:6px; background:currentColor; vertical-align:middle; -webkit-mask:center/contain no-repeat; mask:center/contain no-repeat; }
    body.creation-suite[data-creation-mode="camera"] :is(#cameraChooseImage,#cameraFallbackChoose)::before { -webkit-mask-image:url('/assets/icons/pixieed/artwork.svg'); mask-image:url('/assets/icons/pixieed/artwork.svg'); }
    body.creation-suite[data-creation-mode="camera"] #useCameraImage::before { -webkit-mask-image:url('/assets/icons/pixieed/confirm.svg'); mask-image:url('/assets/icons/pixieed/confirm.svg'); }
    body.creation-suite[data-creation-mode="camera"] :is(#paletteDone,#regionMergeUndo,#regionMergeCancel,#toolbarContextMore,#cameraSaveDialog form[method="dialog"] button) { display:inline-flex; align-items:center; justify-content:center; gap:6px; }
    body.creation-suite[data-creation-mode="camera"] :is(#paletteDone,#regionMergeUndo,#regionMergeCancel,#toolbarContextMore,#cameraSaveDialog form[method="dialog"] button)::before { content:""; display:inline-block; flex:0 0 18px; width:18px; height:18px; background:currentColor; -webkit-mask:center/contain no-repeat; mask:center/contain no-repeat; }
    body.creation-suite[data-creation-mode="camera"] #paletteDone::before { -webkit-mask-image:url('/assets/icons/pixieed/confirm.svg'); mask-image:url('/assets/icons/pixieed/confirm.svg'); }
    body.creation-suite[data-creation-mode="camera"] #regionMergeUndo::before { -webkit-mask-image:url('/assets/icons/pixieed/undo.svg'); mask-image:url('/assets/icons/pixieed/undo.svg'); }
    body.creation-suite[data-creation-mode="camera"] #regionMergeCancel::before,
    body.creation-suite[data-creation-mode="camera"] #cameraSaveDialog form[method="dialog"] button::before { -webkit-mask-image:url('/assets/icons/pixieed/close.svg'); mask-image:url('/assets/icons/pixieed/close.svg'); }
    body.creation-suite[data-creation-mode="camera"] #toolbarContextMore::before { -webkit-mask-image:url('/assets/icons/pixieed/menu.svg'); mask-image:url('/assets/icons/pixieed/menu.svg'); }
    body.creation-suite #camera-layout-toggle { font-size:0 !important; gap:0 !important; }
    body.creation-suite #camera-layout-toggle::before { content:""; display:block; width:24px; height:24px; background:currentColor; -webkit-mask:center/contain no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M4%209V4h5%20M15%204h5v5%20M20%2015v5h-5%20M9%2020H4v-5' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"); mask:center/contain no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M4%209V4h5%20M15%204h5v5%20M20%2015v5h-5%20M9%2020H4v-5' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"); }
    body.creation-suite[data-creation-mode="camera"][data-camera-layout="large"] .creation-camera-controls .creation-control-button,
    body.creation-suite[data-creation-mode="camera"][data-camera-layout="large"] .app-tabs #capture { background:rgba(38,51,61,.76) !important; border-color:#ffffff70 !important; -webkit-backdrop-filter:blur(7px); backdrop-filter:blur(7px); box-shadow:0 2px 9px #0005; }
    body.creation-suite[data-creation-mode="camera"][data-camera-layout="large"] .creation-camera-controls :is(.lc-toolbar,.lc-settings-wrap) { background:rgba(32,42,51,.38) !important; border-color:#ffffff38 !important; -webkit-backdrop-filter:blur(8px); backdrop-filter:blur(8px); }
  `;
  // These Draw controls are mounted lazily after mode ownership is recorded.
  // Scope their visibility to camera so retained Draw/Audio tools stay intact.
  style.textContent = `${scoped}\n${cameraActionIcons}\nbody.creation-suite[data-creation-mode="camera"] :is(.draw-feature-actions, #main > .draw-size) { display:none !important; }\nbody.creation-suite[data-creation-mode="camera"] #pixelStudio[data-mode="idle"] :is(.lc-settings-wrap,#toolbar) { display:block !important; visibility:visible !important; }\nbody.creation-suite[data-creation-mode="camera"] #pixelStudio[data-mode="idle"] #toolbar { display:flex !important; }\nbody.creation-suite[data-creation-mode="camera"]:has(#pixelStudio[data-mode="idle"]) .draw-control-dock { height:120px !important; min-height:120px !important; }`;
  style.media = 'all';
  document.head.insertBefore(style, document.querySelector('link[href*="/css/creation-modes.css?rev=20261210-bottom-nav-fixed-1"]'));
  surface.dataset.modeOwner = 'camera';
  const imageStatus = template.querySelector('#cameraImageStatus'), saveDialog = template.querySelector('#cameraSaveDialog');
  if (imageStatus) imageStatus.dataset.modeOwner = 'camera';
  if (saveDialog) saveDialog.dataset.modeOwner = 'camera';
  board.closest('#main').append(surface, imageStatus, saveDialog);
  // Portal the original camera controls into the actual shared operation dock.
  // Retain .lc and mirror state attributes for its existing contextual selectors.
  const controlHost = document.createElement('div'); controlHost.className = 'lc creation-camera-controls'; controlHost.dataset.modeOwner = 'camera';
  controlHost.append(controls); dock.append(controlHost);
  controls.classList.add('creation-editor__controls');
  for (const node of controls.querySelectorAll('button[data-tool]')) node.classList.add('creation-control-button');
  const mirrorControlState = () => {
    for (const key of Object.keys(controlHost.dataset)) if (!Object.hasOwn(surface.dataset, key)) delete controlHost.dataset[key];
    Object.assign(controlHost.dataset, surface.dataset);
    const title = surface.dataset.error === 'true' ? 'カメラを開始できません' : 'カメラを開始';
    if (welcomeTitle.textContent !== title) welcomeTitle.textContent = title;
  };
  controlStateObserver = new MutationObserver(() => { mirrorControlState(); syncCaptureProjectState(); }); controlStateObserver.observe(surface, { attributes: true });
  mirrorControlState();
  shutter.dataset.modeOwner = 'camera';
  nav.insertBefore(shutter, nav.children[2]);
  const cameraStage = surface.querySelector('#stage');
  const placementOverlay = document.createElement('canvas'); placementOverlay.id = 'cameraPlacementOverlay';
  placementOverlay.setAttribute('aria-hidden', 'true'); placementOverlay.hidden = true;
  surface.querySelector('#captureFrame').append(placementOverlay);
  let resultPreviewObserver = null, resultPreviewBox = null, resultPreviewCanvas = null, resultPlacementOverlay = null, originalPreviewPosition = '';
  const placementStatus = document.createElement('p'); placementStatus.id = 'creation-camera-placement';
  placementStatus.className = 'creation-camera-placement'; placementStatus.setAttribute('role', 'status'); placementStatus.setAttribute('aria-live', 'polite');
  placementStatus.textContent = '作品への配置先を確認しています。'; cameraStage.append(placementStatus);
  let placementSnapshot = null, placementMapping = null, placementRenderer = null;
  let placementErrorMessage = '';
  const discardResultPreview = () => {
    resultPlacementOverlay?.remove(); resultPlacementOverlay = null;
    if (resultPreviewBox) resultPreviewBox.style.position = originalPreviewPosition;
    resultPreviewBox = resultPreviewCanvas = null; originalPreviewPosition = '';
  };
  const mirrorResultBoundary = () => {
    if (!resultPlacementOverlay) return;
    const visible = Boolean(placementMapping?.mask && !placementOverlay.hidden);
    if (!visible) { resultPlacementOverlay.hidden = true; return; }
    if (resultPlacementOverlay.width !== placementOverlay.width || resultPlacementOverlay.height !== placementOverlay.height) {
      resultPlacementOverlay.width = placementOverlay.width; resultPlacementOverlay.height = placementOverlay.height;
    }
    const context = resultPlacementOverlay.getContext('2d');
    context.clearRect(0, 0, resultPlacementOverlay.width, resultPlacementOverlay.height);
    context.drawImage(placementOverlay, 0, 0);
    resultPlacementOverlay.hidden = false;
  };
  const mirrorResultFrame = (frame, pixels = frame.data) => {
    if (!resultPreviewCanvas?.isConnected || !frame?.width || !frame?.height || !pixels) return;
    if (resultPreviewCanvas.width !== frame.width || resultPreviewCanvas.height !== frame.height) {
      resultPreviewCanvas.width = frame.width; resultPreviewCanvas.height = frame.height;
    }
    const context = resultPreviewCanvas.getContext('2d');
    context.putImageData(new ImageData(pixels, frame.width, frame.height), 0, 0);
  };
  const syncResultPreview = () => {
    if (scope?.disposed || document.body.dataset.toolResultOpen !== 'camera-result') { discardResultPreview(); return; }
    const section = document.querySelector('section[data-tool-result-view="camera-result"]');
    const canvas = section?.querySelector('canvas.px-tool-result__preview');
    const box = canvas?.closest('.px-tool-result__picture');
    if (!canvas || !box) { discardResultPreview(); return; }
    if (box !== resultPreviewBox) {
      discardResultPreview(); resultPreviewBox = box; resultPreviewCanvas = canvas;
      const actionGroup = section.querySelector('.px-tool-result__action-group');
      if (actionGroup) actionGroup.scrollTop = 0;
      originalPreviewPosition = box.style.position;
      box.style.position = 'relative';
      resultPlacementOverlay = document.createElement('canvas');
      resultPlacementOverlay.id = 'cameraPlacementResultOverlay';
      resultPlacementOverlay.setAttribute('aria-hidden', 'true');
      resultPlacementOverlay.hidden = true;
      box.append(resultPlacementOverlay);
    }
    instance?.repaintPreview?.();
    mirrorResultBoundary();
  };
  const clearPlacement = (message) => {
    placementSnapshot = placementMapping = placementRenderer = null;
    placementOverlay.width = placementOverlay.height = 1; placementOverlay.hidden = true;
    mirrorResultBoundary();
    if (placementStatus.textContent !== message) placementStatus.textContent = message;
  };
  const updatePlacement = ({ repaint = true, sourceWidth = null, sourceHeight = null } = {}) => {
    if (scope?.disposed) return;
    try {
      placementErrorMessage = '';
      const owner=draw.getTimeline();
      const memoryContext=instance?.getCameraFrameMemoryContext?.()||draw.getCameraMemoryContext?.();
      if(!memoryContext)throw new Error('作品の使用メモリを確認できません。');
      const budget=planCameraPlacementMemory({width:owner.width,height:owner.height,...memoryContext});
      if(!budget.allowed)throw new RangeError('配置プレビューの作業メモリ上限を超えます。作品は保持しています。');
      // Do not retain two full placement generations while rebuilding.
      placementSnapshot=placementMapping=placementRenderer=null;
      const snapshot = draw.cameraPlacementTarget(memoryContext);
      if (snapshot.supported === false || snapshot.width > ANIMATION_MAX_DIMENSION || snapshot.height > ANIMATION_MAX_DIMENSION) {
        placementSnapshot = snapshot; placementMapping = placementRenderer = null;
        placementOverlay.width = placementOverlay.height = 1; placementOverlay.hidden = true;
        mirrorResultBoundary();
        const message = `作品への配置プレビュー：${snapshot.description}。このサイズでは配置プレビューを表示できません。`;
        if (placementStatus.textContent !== message) placementStatus.textContent = message;
        return;
      }
      const mapping = createCameraPlacementMapping({ sourceWidth:sourceWidth || snapshot.width, sourceHeight:sourceHeight || snapshot.height, width:snapshot.width, height:snapshot.height,
        bounds:{ x:0, y:0, width:snapshot.width, height:snapshot.height }, cells:snapshot.cells, mask:snapshot.mask,memoryContext:snapshot.memoryContext });
      const renderer = createCameraPlacementRenderer(snapshot, mapping);
      placementSnapshot = snapshot; placementMapping = mapping; placementRenderer = renderer;
      const overlaySize=mapping.mask?cameraPlacementOverlaySize(snapshot.width,snapshot.height):{width:1,height:1};
      if (placementOverlay.width !== overlaySize.width || placementOverlay.height !== overlaySize.height) {
        placementOverlay.width = overlaySize.width; placementOverlay.height = overlaySize.height;
      }
      drawCameraPlacementBoundary(placementOverlay.getContext('2d'), mapping);
      placementOverlay.hidden = !mapping.mask;
      const lockNote = snapshot.activeLocked ? '選択レイヤーはロック中のため、作品画像を表示しています。'
        : snapshot.musicOnly && !snapshot.layerVisible ? '音楽レイヤーは非表示ですが、現在の音楽編集表示に合わせてプレビューしています。'
          : snapshot.layerVisible ? '' : '選択レイヤーは非表示のため、作品画像を表示しています。';
      const message = `作品への配置プレビュー：${snapshot.description}。${lockNote}`;
      if (placementStatus.textContent !== message) placementStatus.textContent = message;
      mirrorResultBoundary();
      if (repaint) instance?.repaintPreview?.();
    } catch (error) {
      clearPlacement(`作品への配置プレビューを更新できません。${error instanceof Error ? error.message : ''}`);
      instance?.repaintPreview?.();
    }
  };
  let entryArtwork = null;
  scope.add(() => entryArtwork?.remove());
  const renderPlacementFrame = frame => {
    if (!placementRenderer || !placementMapping) { mirrorResultFrame(frame); return frame.data; }
    if (placementMapping.sourceWidth !== frame.width || placementMapping.sourceHeight !== frame.height) updatePlacement({ repaint:false, sourceWidth:frame.width, sourceHeight:frame.height });
    if (!placementRenderer || !placementMapping) { mirrorResultFrame(frame); return frame.data; }
    try {
      const pixels = placementRenderer.render(frame, { paletteFixed:frame.paletteFixed === true });
      entryArtwork?.remove(); entryArtwork = null;
      mirrorResultFrame(frame, pixels);
      return pixels;
    } catch (error) {
      mirrorResultFrame(frame);
      throw new Error(`作品への配置プレビューを更新できません。${error instanceof Error ? error.message : ''}`);
    }
  };
  const reportPlacementError = error => {
    if (!error) return;
    const detail = error instanceof Error ? error.message : '配置プレビューを更新できません。';
    const message = `配置プレビューを表示できません。撮影画像は作品へ適用されていません。${detail}`;
    placementErrorMessage = message;
    if (placementStatus.textContent !== message) placementStatus.textContent = message;
  };
  const clearPlacementError = error => {
    if (error || !placementErrorMessage || !placementSnapshot) return;
    placementErrorMessage = '';
    const lockNote = placementSnapshot.activeLocked ? '選択レイヤーはロック中のため、作品画像を表示しています。'
      : placementSnapshot.musicOnly && !placementSnapshot.layerVisible ? '音楽レイヤーは非表示ですが、現在の音楽編集表示に合わせてプレビューしています。'
        : placementSnapshot.layerVisible ? '' : '選択レイヤーは非表示のため、作品画像を表示しています。';
    const message = placementSnapshot.description ? `作品への配置プレビュー：${placementSnapshot.description}。${lockNote}` : '作品への配置プレビューを表示しています。';
    if (placementStatus.textContent !== message) placementStatus.textContent = message;
  };
  let destination = 'draw';
  const applyButton = controls.querySelector('#useCameraImage');
  const postButton = controls.querySelector('#postCamera');
  const saveButton = controls.querySelector('#savePng');
  const resultActions = controls.querySelector('#resultControls');
  resultActions?.classList.add('creation-camera-result-actions');
  if (applyButton) {
    applyButton.textContent = '作品に使う';
    applyButton.setAttribute('aria-label', '撮影画像を作品に使う');
    applyButton.title = '撮影画像を作品に反映し、編集を続ける';
    applyButton.dataset.resultPriority = 'primary';
  }
  if (postButton) {
    postButton.setAttribute('aria-label', '撮影画像を地図に投稿');
    postButton.title = '撮影画像を地図に投稿する';
    postButton.dataset.resultPriority = 'secondary';
  }
  if (saveButton) {
    saveButton.dataset.resultPriority = 'secondary';
    saveButton.setAttribute('aria-label', '撮影画像をPNGで保存');
  }
  const targetSummary = document.createElement('p'); targetSummary.id = 'creation-camera-target';
  targetSummary.className = 'creation-camera-target';
  targetSummary.setAttribute('role', 'status');
  controls.querySelector('#resultControls').append(targetSummary);
  const projectStatus = document.createElement('p'); projectStatus.id = 'creation-camera-project-status';
  projectStatus.className = 'creation-camera-project-status'; projectStatus.setAttribute('role', 'status'); projectStatus.setAttribute('aria-live', 'polite');
  controls.querySelector('#resultControls').append(projectStatus);
  let cameraProjectState = 'none', appliedTimeline = null, lastCameraMode = surface.dataset.mode, captureEpoch = 0;
  let restoredCaptureExpected = new URLSearchParams(location.search).has('outputId');
  const cameraProjectCopy = {
    none: '',
    pending: '撮影画像は作品に未反映です。作品の保存には含まれず、出力は撮影画像単体です。',
    applied: '撮影画像を作品へ反映済みです。保存するのは現在の作品です。撮影画像単体の出力もできます。',
    undone: '撮影画像の反映は作品のUndoで取り消されています。作品は未反映の状態で保存され、出力は撮影画像単体です。',
    unknown: '現在の作品では撮影画像の反映状態が変わっています。保存対象は現在の作品です。撮影画像単体の出力もできます。'
  };
  const renderProjectStatus = () => {
    if (appliedTimeline) {
      let position = 'missing';
      try { position = draw.getTimelineHistoryPosition?.(appliedTimeline) || 'missing'; } catch {}
      cameraProjectState = position === 'current' || position === 'past' ? 'applied' : position === 'future' ? 'undone' : 'unknown';
    }
    const message = cameraProjectCopy[cameraProjectState] || cameraProjectCopy.unknown;
    if (projectStatus.textContent !== message) projectStatus.textContent = message;
    projectStatus.hidden = cameraProjectState === 'none';
    onProjectStatus?.({ type:cameraProjectState, timeline:appliedTimeline });
  };
  const syncCaptureProjectState = () => {
    const nextMode = surface.dataset.mode;
    if (nextMode === 'captured' && lastCameraMode !== 'captured') {
      captureEpoch++;
      cameraProjectState = restoredCaptureExpected ? 'unknown' : 'pending'; appliedTimeline = null;
      restoredCaptureExpected = false;
      onProjectStatus?.({ type:cameraProjectState === 'pending' ? 'captured' : 'unknown' }); renderProjectStatus();
    } else if (lastCameraMode === 'captured' && nextMode !== 'captured') {
      captureEpoch++; cameraProjectState = 'none'; appliedTimeline = null;
      onProjectStatus?.({ type:'idle' }); renderProjectStatus();
    }
    lastCameraMode = nextMode;
  };
  if (lastCameraMode === 'captured') { captureEpoch++; cameraProjectState = restoredCaptureExpected ? 'unknown' : 'pending'; restoredCaptureExpected = false; onProjectStatus?.({ type:cameraProjectState === 'pending' ? 'captured' : 'unknown' }); }
  renderProjectStatus();
  const recoveryActions = document.createElement('div');
  recoveryActions.className = 'creation-camera-recovery';
  recoveryActions.hidden = true;
  recoveryActions.setAttribute('role', 'group');
  recoveryActions.setAttribute('aria-label', '適用できない画像の次の操作');
  recoveryActions.style.cssText = 'display:none;flex-wrap:wrap;justify-content:center;gap:8px;width:100%;';
  controls.querySelector('#resultControls').append(recoveryActions);
  const clearApplyRecovery = () => { recoveryActions.replaceChildren(); recoveryActions.hidden = true; recoveryActions.style.display = 'none'; };
  const retakeWithSharedPalette = async () => {
    if (surface.dataset.mode === 'captured') shutter.click();
    const deadline = Date.now() + 15000;
    while (surface.dataset.mode !== 'live' && Date.now() < deadline && !scope?.disposed) {
      await new Promise(resolve => window.setTimeout(resolve, 80));
    }
    if (scope?.disposed || surface.dataset.mode !== 'live') {
      targetSummary.textContent = 'カメラを再開できませんでした。画像を選び直すか、ブラウザーのカメラ許可を確認してください。';
      return;
    }
    const fixedPalette = controlHost.querySelector('#cameraPaletteFixed');
    if (!fixedPalette || fixedPalette.disabled) {
      targetSummary.textContent = '共有パレットを利用できません。共通設定を確認するか、画像を選び直してください。';
      return;
    }
    fixedPalette.checked = true;
    fixedPalette.dispatchEvent(new Event('change', { bubbles: true }));
    targetSummary.textContent = '共有パレット固定にしました。プレビュー更新後、中央のボタンで撮影してください。';
    clearApplyRecovery();
  };
  const showApplyRecovery = (error) => {
    clearApplyRecovery();
    const addAction = (label, handler) => {
      const button = document.createElement('button');
      button.type = 'button'; button.setAttribute('aria-label', label); button.title = label;
      button.style.cssText = 'display:inline-flex;align-items:center;justify-content:flex-start;gap:8px;min-height:44px;max-width:100%;padding:8px 12px;border:1px solid rgba(255,255,255,.3);border-radius:10px;background:#263744;color:#fff;font:inherit;font-size:13px;font-weight:700;cursor:pointer;';
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox', '0 0 24 24'); icon.setAttribute('width', '18'); icon.setAttribute('height', '18'); icon.setAttribute('aria-hidden', 'true'); icon.setAttribute('focusable', 'false');
      const iconPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const iconData = label.includes('固定') ? 'M12 3v18M5 8h14M7 8v8a5 5 0 0 0 10 0V8' : label.includes('設定') ? 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 12h2m12 0h2M12 4v2m0 12v2M6.3 6.3l1.4 1.4m8.6 8.6 1.4 1.4m0-11.4-1.4 1.4m-8.6 8.6-1.4 1.4' : label.includes('不透明') ? 'M4 5h16v14H4zM8 15l3-3 2 2 2-2 3 4' : 'M4 5h16v14H4zM8 14l3-3 5 5m-3-2 2-2 3 3M8 9h.01';
      iconPath.setAttribute('d', iconData); iconPath.setAttribute('fill', 'none'); iconPath.setAttribute('stroke', 'currentColor'); iconPath.setAttribute('stroke-width', '2'); iconPath.setAttribute('stroke-linecap', 'round'); iconPath.setAttribute('stroke-linejoin', 'round'); icon.append(iconPath);
      const caption = document.createElement('span'); caption.textContent = label; button.append(icon, caption);
      button.addEventListener('click', handler);
      recoveryActions.append(button);
    };
    if (error?.code === 'camera-palette-overflow') {
      addAction('共有パレット固定で撮り直す', () => { void retakeWithSharedPalette(); });
      addAction('共通パレット設定を開く', () => onProjectSettings?.());
      addAction('色数を減らした画像を選び直す', () => surface.querySelector('#cameraImageInput')?.click());
    } else if (error?.code === 'camera-partial-alpha') {
      addAction('不透明な画像を選び直す', () => surface.querySelector('#cameraImageInput')?.click());
    }
    recoveryActions.hidden = recoveryActions.childElementCount === 0;
    recoveryActions.style.display = recoveryActions.hidden ? 'none' : 'flex';
  };
  let targetEpoch = 0;
  const updateTarget = async () => {
    const epoch = ++targetEpoch;
    try {
      const snapshot = await draw.cameraTarget(instance?.getCameraFrameMemoryContext?.());
      if (epoch !== targetEpoch || scope?.disposed) return;
      clearApplyRecovery();
      applyButton.disabled = false;
      targetSummary.textContent = `適用先：${snapshot.description}`;
      applyButton.title = `${snapshot.description}へ適用。選択範囲外と他のレイヤー・フレームは保持し、画像と追加色を一緒にUndoできます。`;
    } catch (error) {
      if (epoch !== targetEpoch || scope?.disposed) return;
      applyButton.disabled = true; applyButton.title = error.message; targetSummary.textContent = error.message;
    }
  };
  const readProjectSettings = () => {
    const timeline = draw.getTimeline();
    const image = draw.getImage();
    return { width: image.width, height: image.height, palette: [...timeline.palette] };
  };
  let unsubscribeDraw = null;
  let selectionCameraView = null;
  resultPreviewObserver = new MutationObserver(syncResultPreview);
  resultPreviewObserver.observe(document.body, { attributes:true, attributeFilter:['data-tool-result-open'] });
  syncResultPreview();
  const beforeHeader = new Set(document.querySelectorAll('.px-tool-header-slot,.project-bar'));
  const { mountPixelLensMode } = await prepared(appLoad);
  assertCurrent();
  if (isActive()) updatePlacement({ repaint:false });
  instance = await mountPixelLensMode({ autoStart: false, isActive, draw, integratedShared: true, onProjectSettings,
    onPreviewFrame:renderPlacementFrame, onPreviewError:error => error ? reportPlacementError(error) : clearPlacementError(error),
    initialProjectSettings: readProjectSettings(),
    mountWorkspace: options => {
      workspace = mountProjectWorkspace({ ...options, root: surface, idPrefix: 'camera-', routePointer: false, initialPointer, isActive, onNavigate });
      return workspace;
    },
    onUseImage: async image => {
      if (!isActive() || !image) return;
      const attemptEpoch = captureEpoch;
      let applied = false;
      try {
      // Resolve the active frame, layer, selection, and palette at apply time for every entry path.
      // Retire live placement buffers before allocating the final apply snapshot.
      clearPlacement('撮影画像を作品に適用しています。');
      const snapshot = await draw.cameraTarget(instance?.getCameraFrameMemoryContext?.());
      const target = snapshot.target;
      const currentImage = draw.getImage();
      if (image.width !== currentImage.width || image.height !== currentImage.height) {
        throw new Error('描画設定が変わりました。カメラを撮り直してください。');
      }
      const mapping = createCameraPlacementMapping({ sourceWidth:image.width, sourceHeight:image.height, width:target.width, height:target.height,
        bounds:{ x:0, y:0, width:target.width, height:target.height }, cells:target.cells, mask:target.mask, includeBoundary:false,memoryContext:target.memoryContext });
      const selected = sampleCameraFrameToPlacement(image, mapping);
      if(!isActive()||attemptEpoch!==captureEpoch)throw new Error('撮影状態が変わりました。画像は適用されていません。');
      const outcome=await draw.applyCameraRgba(snapshot, selected, { paletteFixed: image.paletteFixed === true });
      if(outcome?.applied===false)throw new Error('撮影画像を適用できませんでした。作品は変更していません。');
      applied = true;
      // Shared palette updates may retire the camera preview during the commit.
      // Keep the successful artwork application visible without attributing it
      // to a newer captured image.
      if (attemptEpoch === captureEpoch || cameraProjectState === 'none') { appliedTimeline = draw.getTimeline(); cameraProjectState = 'applied'; renderProjectStatus(); }
      instance.closeResult(); await onReturn(destination);
      } catch (error) {
        // The camera's stage notice sits behind its completed-image view.
        // Keep an apply failure readable alongside the preserved result controls.
        if (!applied && attemptEpoch === captureEpoch) { cameraProjectState = 'pending'; onProjectStatus?.({ type:'apply-failed' }); renderProjectStatus(); }
        targetSummary.textContent = error.message;
        showApplyRecovery(error);
        throw error;
      }
    }
  });
  assertCurrent();
  restoredCaptureExpected = false;
  surface.querySelector('.lc-back')?.remove();
  unsubscribeDraw = draw.subscribe(() => {
    try { instance.syncProjectSettings(readProjectSettings()); } catch {}
    renderProjectStatus();
    if (isActive()) { updateSelectionCameraView(); updatePlacement(); }
    if (isActive()) void updateTarget();
  });
  const headerControlGroup = mountToolHeaderControls(document, { scope, selectors: ['#cameraChooseImage', '#flipCamera'] });
  const cameraLayoutToggle = document.querySelector('#camera-layout-toggle');
  const cameraLayoutToggleMarker = cameraLayoutToggle ? document.createComment('camera-layout-header-return') : null;
  if (cameraLayoutToggle) {
    cameraLayoutToggle.before(cameraLayoutToggleMarker);
    cameraLayoutToggle.classList.add('px-tool-header-control');
    cameraLayoutToggle.dataset.modeOwner = 'camera';
  }
  const cameraLayoutHeaderSlot = document.createElement('div');
  cameraLayoutHeaderSlot.className = 'px-tool-header-slot camera-layout-header-slot';
  cameraLayoutHeaderSlot.dataset.modeOwner = 'camera';
  cameraLayoutHeaderSlot.append(cameraLayoutToggle);
  (headerControlGroup || document.querySelector('.px-tool-header-controls'))?.append(cameraLayoutHeaderSlot);
  const cameraLayoutToggleLabelObserver = new MutationObserver(() => {
    if (cameraLayoutToggle?.title) cameraLayoutToggle.setAttribute('aria-label', cameraLayoutToggle.title);
  });
  if (cameraLayoutToggle) cameraLayoutToggleLabelObserver.observe(cameraLayoutToggle, { attributes:true, attributeFilter:['title'] });
  const headerControls = [...document.querySelectorAll('.px-tool-header-slot,.project-bar')].filter(node => !beforeHeader.has(node));
  const extraNodes = [imageStatus, saveDialog].filter(Boolean);
  for (const node of headerControls) node.dataset.modeOwner = 'camera';
  const setInteractive = (enabled) => {
    surface.inert = !enabled; controlHost.inert = !enabled; shutter.inert = !enabled;
    for (const node of [...headerControls, ...extraNodes]) node.inert = !enabled;
    const dialog = extraNodes.find(node => node.matches('dialog'));
    if (!enabled && dialog?.open) dialog.close();
  };
  let enterEpoch = 0;
  let startOnEntryResume = false;
  const stage = surface.querySelector('#stage');
  function updateSelectionCameraView() {
    if (!selectionCameraView || !entryArtwork) return;
    const { sourceCanvas } = selectionCameraView;
    const width = Math.max(1, sourceCanvas.width), height = Math.max(1, sourceCanvas.height);
    if (entryArtwork.width !== width || entryArtwork.height !== height) {
      entryArtwork.width = width; entryArtwork.height = height;
    }
    const context = entryArtwork.getContext('2d');
    context.clearRect(0, 0, width, height);
    context.drawImage(sourceCanvas, 0, 0, width, height);
    const boardRect = board.getBoundingClientRect();
    const sourceRect = sourceCanvas.getBoundingClientRect();
    let x = sourceRect.width ? sourceRect.left - boardRect.left - board.clientLeft : 0;
    let y = sourceRect.height ? sourceRect.top - boardRect.top - board.clientTop : 0;
    let displayWidth = sourceRect.width, displayHeight = sourceRect.height;
    if (!displayWidth || !displayHeight) {
      const aspect = width / height;
      const maxWidth = Math.min(board.clientWidth, window.innerHeight * .68, 560);
      const maxHeight = board.clientHeight;
      displayWidth = Math.min(maxWidth, maxHeight * aspect);
      displayHeight = displayWidth / aspect;
      x = (board.clientWidth - displayWidth) / 2;
      y = (board.clientHeight - displayHeight) / 2;
    }
    for (const [key, value] of Object.entries({ x, y, width:displayWidth, height:displayHeight })) {
      stage.style.setProperty('--selection-camera-' + key, `${value}px`);
    }
  }
  const setLayout = layout => {
    const value = layout === 'large' ? 'large' : 'draw';
    surface.dataset.cameraLayout = value;
    stage.dataset.cameraLayout = value;
    document.body.dataset.cameraLayout = value;
    fit();
    return value;
  };
  function fit() {
    if (!isActive()) return;
    // Draw layout follows the live canvas bounds. Large layout extends into the
    // existing control dock, using the same editor frame without moving Draw.
    const rect = board.getBoundingClientRect();
    const dockRect = dock.getBoundingClientRect();
    const height = stage.dataset.cameraLayout === 'large'
      ? Math.max(board.clientHeight, dockRect.bottom - rect.top)
      : board.clientHeight;
    stage.style.left = `${rect.left + board.clientLeft}px`; stage.style.top = `${rect.top + board.clientTop}px`;
    stage.style.width = `${board.clientWidth}px`; stage.style.height = `${height}px`;
    updateSelectionCameraView();
  }
  observer = new ResizeObserver(fit); observer.observe(board); observer.observe(dock);
  if (scope?.disposed || !isCurrent()) throw new Error('カメラモードが終了しました。');
  instance.closeResult(); instance.suspend(); setInteractive(false);
  scope.listen(window, 'resize', fit);
  scope.add(() => { enterEpoch++; setInteractive(false); unsubscribeDraw?.(); observer?.disconnect(); controlStateObserver?.disconnect(); resultPreviewObserver?.disconnect(); cameraLayoutToggleLabelObserver.disconnect(); if (cameraLayoutToggle && cameraLayoutToggleMarker?.isConnected) cameraLayoutToggleMarker.replaceWith(cameraLayoutToggle); else cameraLayoutToggle?.remove(); cameraLayoutToggle?.classList.remove('px-tool-header-control'); if (cameraLayoutToggle) delete cameraLayoutToggle.dataset.modeOwner; cameraLayoutHeaderSlot.remove(); delete document.body.dataset.cameraLayout; discardResultPreview(); controlHost.remove(); instance?.dispose(); style?.remove(); });
  return {
    surface, controls, controlHost, shutter, headerControls, extraNodes, workspace: instance.workspace,
    setLayout,
    getLayout: () => stage.dataset.cameraLayout || 'draw',
    async enter(from = 'draw', selectionView = null, { direct = false } = {}) {
      setLayout(direct ? 'large' : 'draw');
      entryArtwork?.remove(); entryArtwork = null;
      stage.toggleAttribute('data-selection-camera', Boolean(selectionView));
      selectionCameraView = selectionView;
      if (selectionView) {
        const { artwork } = selectionView;
        artwork.className = 'selection-camera-artwork';
        artwork.setAttribute('aria-hidden', 'true');
        stage.append(artwork); entryArtwork = artwork;
        updateSelectionCameraView();
      }
      const epoch = ++enterEpoch;
      destination = from;
      await updateTarget();
      if (epoch !== enterEpoch || !isCurrent()) return;
      updatePlacement();
      applyButton.textContent = from === 'draw' ? '描画へ適用' : '音楽へ適用';
      // Opening camera mode is the start action, including the shared /draw/
      // route. Wait until resume owns the active UI; the camera engine guards
      // retained images, pending permission requests and explicit error retries.
      startOnEntryResume = true;
    },
    suspend() { enterEpoch++; startOnEntryResume = false; setInteractive(false); instance.closeResult(); instance.suspend(); },
    closeResult: () => instance.closeResult(),
    resume() {
      if (!isActive() || scope?.disposed) return;
      setInteractive(true); fit(); instance.resume();
      if (startOnEntryResume) {
        startOnEntryResume = false;
        instance.startCameraFromWorkspaceEntry?.();
      }
    },
    get destination() { return destination; }
  };
  } catch (error) {
    try { instance?.dispose?.(); } catch {}
    try { observer?.disconnect(); } catch {}
    try { controlStateObserver?.disconnect(); } catch {}
    try { resultPreviewObserver?.disconnect(); discardResultPreview(); } catch {}
    try { style?.remove(); } catch {}
    try { workspace?.dispose?.(); } catch {}
    const added = [...document.querySelectorAll('*')].filter(node => !existingNodes.has(node));
    const addedSet = new Set(added);
    for (const node of added.reverse()) if (!addedSet.has(node.parentElement)) node.remove();
    for (const name of ['project-workspace-ready', 'pxd-ready']) if (!bodyClasses.has(name)) document.body.classList.remove(name);
    if (transferReady === null) document.body.removeAttribute('data-tool-transfer-ready');
    else document.body.setAttribute('data-tool-transfer-ready', transferReady);
    throw error;
  }
}
