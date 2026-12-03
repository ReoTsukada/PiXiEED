import { createMusicVideoTimingPlan, sampleMusicVideoFrame } from './music-video-timing.mjs';
import { createDrawButtonContent } from './draw-button-content.mjs?rev=20261118-draw-button-label-1';
import { createAudioPlayer, createAudioSong, setAudioPixelPalette, setAudioPixel, AUDIO_PIXEL_PITCHES, AUDIO_INSTRUMENTS, AUDIO_PIXEL_TICKS, collectAudioEvents, getAudioColorInstrument } from './audio-core.mjs?rev=20261016-color-capability-1';
import { AUDIO_INSTRUMENT_GROUPS } from './audio-timbres.mjs?rev=20261005-audio-drums-1';
import { addDrawMusicSample, stampDrawMusicPattern, changeDrawMusicColor, changeDrawMusicTempo, describeDrawMusicProjection, usesLegacyMusicTiming, LEGACY_MUSIC_EDITOR_ROLE } from './draw-music-core.mjs?rev=20261116-normal-release-2';
import { readPxdAnimation, writePxdAnimation } from './pxd-animation.mjs?rev=20261116-normal-release-2';
import { composeAnimationFrameRgba } from './animation-core.mjs?rev=20261116-normal-release-2';
import { audioAnimationSequenceColumn } from './audio-animation.mjs?rev=20261116-normal-release-2';
import { documentRgba } from './draw-core.mjs?rev=20261116-normal-release-2';
import { audioSongImage, audioCellLink, readPxdAudioState, readPxdAudioLink, assertPxdAudioPixelCompatibility } from './pxd-draw-audio.mjs?rev=20261116-normal-release-2';
import { pxdImageRoles, putPxdImage, readPxdImage } from './pxd-project.mjs?rev=20261116-normal-release-2';
import { setPxdJson } from './pxd-codec.mjs';
import { mountToolHeaderControls } from '../tool-header-controls.mjs?rev=20261111-output-offerwall-1&nav=20261016-tool-operations-1';
import { sendToolOutputAfterSaving } from './output-handoff.mjs?rev=20261111-output-offerwall-1';
import { saveFile } from '../pixel-export.mjs?rev=20261111-output-offerwall-1';
import { AUDIO_BASIC_INSTRUMENT_IDS, AUDIO_FREE_COLORS, AUDIO_FREE_COLUMNS, AUDIO_REWARD_COLORS, AUDIO_REWARD_COLUMNS } from './audio-reward-policy.mjs?rev=20261116-normal-release-2';
import { isSiteRewardPolicyEnabled } from '../ads/site-reward.mjs?rev=20261024-free-tools-1';

const preparedLegacyProjects = new WeakSet();
const musicActionIcon = (paths) => `<svg class="draw-music-action-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths}</svg>`;

/** Prepare only legacy song-only imports; existing project image roles stay untouched. */
export async function prepareSharedMusicProject(project) {
  const song = readPxdAudioState(project);
  const legacySongOnly = Boolean(song && !readPxdAudioLink(project) && !pxdImageRoles(project).length);
  if (legacySongOnly) {
    assertPxdAudioPixelCompatibility(song);
    const prepared = setPxdJson(await putPxdImage(project, audioSongImage(song), 'audio'), 'audio/link.json', audioCellLink(song));
    preparedLegacyProjects.add(prepared);
    return prepared;
  }
  const link = readPxdAudioLink(project);
  if (song && usesLegacyMusicTiming(link, song) && link.legacyEditorRole === LEGACY_MUSIC_EDITOR_ROLE) {
    const animation = await readPxdAnimation(project, LEGACY_MUSIC_EDITOR_ROLE);
    const image = await readPxdImage(project, link.imageRole);
    if (animation?.frames.length === 1 && image) {
      const doc = composeAnimationFrameRgba(animation, animation.frames[0].id);
      const rgba = doc.rgba;
      // Keep the retained layers when they still compose to the legacy image.
      if (doc.width === image.width && doc.height === image.height && rgba.every((byte, index) => byte === image.rgba[index])) {
        const existingAudioAnimation = await readPxdAnimation(project, 'audio');
        if (existingAudioAnimation) return project;
        return writePxdAnimation(project, animation, { role: 'audio', posterFrameId: animation.frames[0].id });
      }
    }
  }
  return project;
}

/** Music is a consumer of the full Draw editor, never a second pixel editor. */
export async function mountDrawMusic({ draw, scope, nav, isActive, musicModel }) {
  let state = null, epoch = 0, videoController = null, exporting = false, positionFrame = 0;
  if (!musicModel?.getState) throw new TypeError('共有音楽データを読み込めません。');
  state = musicModel.getState();
  const settings = document.createElement('details'); settings.id = 'draw-music-settings'; settings.className = 'draw-music-settings';
  settings.innerHTML = `<summary>音楽</summary><div class="draw-music-panel" role="group" aria-label="音楽の設定">
    <label>曲のページ <select id="draw-music-page"></select></label>
    <div class="draw-music-pages"><button type="button" id="draw-music-page-add" aria-label="音楽ページを追加" title="音楽ページを追加">${musicActionIcon('<path d="M12 5v14M5 12h14"/>')}<span>追加</span></button><button type="button" id="draw-music-page-copy" aria-label="音楽ページを複製" title="音楽ページを複製">${musicActionIcon('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>')}<span>複製</span></button><button type="button" id="draw-music-page-before" aria-label="音楽ページを前へ" title="前へ"></button><button type="button" id="draw-music-page-after" aria-label="音楽ページを後へ" title="次へ"></button><button type="button" id="draw-music-page-delete" aria-label="音楽ページを削除" title="音楽ページを削除">${musicActionIcon('<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/>')}<span>削除</span></button></div>
    <label>BPM（音楽テンポ） <input id="draw-music-tempo" type="number" min="60" max="180" value="120"></label>
    <p id="draw-music-reward-limits" aria-live="polite"></p>
    <label>描く色の音 <select id="draw-music-instrument"><option value="">無音（未割当）</option></select></label>
    <button type="button" id="draw-music-preview" aria-label="この音を試聴" title="この音を試聴">${musicActionIcon('<path d="m8 5 11 7-11 7z"/>')}<span>この音を試聴</span></button>
    <label>保存時の再生回数 <select id="draw-music-loops"><option>1</option><option>2</option><option>4</option><option>8</option></select></label>
    <button type="button" id="draw-music-stop-loop" aria-label="このループの最後で停止" title="このループの最後で停止">${musicActionIcon('<path d="M5 6v5h5M5.8 10a7 7 0 1 1-.2 4M10 10h5v5h-5z"/>')}<span>このループの最後で停止</span></button>
    <label class="draw-music-check"><input type="checkbox" id="draw-music-output-layer">音楽レイヤーを絵として出力</label>
    <label class="draw-music-check"><input type="checkbox" id="draw-music-output-audio" checked>動画に音声を含める</label>
    <canvas id="draw-music-output-preview" class="draw-music-output-preview" aria-label="絵と音の動画プレビュー"></canvas>
    <button type="button" id="draw-music-sync-play" aria-label="絵と音を再生" title="絵と音を再生">${musicActionIcon('<path d="m8 5 11 7-11 7z"/>')}</button>
    <div style="position:relative;display:grid;gap:5px">
      <canvas id="draw-music-frame-marks" width="720" height="72" role="img" aria-label="映像のコマ" style="width:100%;height:48px;background:#243347;image-rendering:pixelated"></canvas>
      <input type="range" id="draw-music-sync-progress" value="0" min="0" max="1" step="0.001" aria-label="動画の再生位置">
      <canvas id="draw-music-beat-marks" width="720" height="72" role="img" aria-label="曲の拍と音符" style="width:100%;height:42px;background:#243347"></canvas>
      <span id="draw-music-sync-line" aria-hidden="true" style="position:absolute;top:0;bottom:0;left:0;border-left:2px solid #f6cf71;pointer-events:none"></span>
    </div>
    <output id="draw-music-sync-time"></output>
    <p id="draw-music-export-summary" aria-live="polite"></p>
    <button type="button" id="draw-music-wav" aria-label="音を保存（WAV）" title="音を保存（WAV）">${musicActionIcon('<path d="M9 18V5l12-2v13M9 18c0 1.1-1.3 2-3 2s-3-.9-3-2 1.3-2 3-2 3 .9 3 2zm12-2c0 1.1-1.3 2-3 2s-3-.9-3-2 1.3-2 3-2 3 .9 3 2zM12 21v-5"/>')}<span>音を保存（WAV）</span></button><button type="button" id="draw-music-video" aria-label="動画を保存" title="動画を保存">${musicActionIcon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>')}<span>動画を保存</span></button>
    <fieldset><legend>サンプル</legend><select id="draw-music-sample" aria-label="サンプルを選ぶ">
      <optgroup label="BGM"><option>明るいループ</option><option>静かなループ</option><option>冒険ループ</option><option>夜のグルーヴ</option><option>緊張・ボス戦</option></optgroup>
      <optgroup label="効果音"><option>ジャンプ</option><option>コイン</option><option>ヒット</option></optgroup>
    </select><button id="draw-music-sample-hear" type="button" aria-label="試聴" title="試聴">${musicActionIcon('<path d="m8 5 11 7-11 7z"/>')}</button>
    <button id="draw-music-sample-add" type="button" aria-label="サンプルを追加" title="サンプルを追加">${musicActionIcon('<path d="M12 5v14M5 12h14"/>')}</button>
    <p id="draw-music-sample-status" role="status">BGMは新しい音楽ページに追加し、作品のBPMで再生します。</p></fieldset>
    <p id="draw-music-timing">音楽レイヤーのページを順に演奏します。絵のコマとBPMは独立しています。透明は無音。</p>
    <p id="draw-music-color" aria-live="polite"></p><p id="draw-music-status" role="status" aria-live="polite"></p></div>`;
  createDrawButtonContent(settings.querySelector('#draw-music-page-before'), { icon: 'back', label: '前へ', doc: document });
  createDrawButtonContent(settings.querySelector('#draw-music-page-after'), { icon: 'forward', label: '次へ', doc: document });
  document.querySelector('#main').append(settings);
  mountToolHeaderControls(document, { scope, selectors: ['#draw-music-settings'] });
  const musicSlot = settings.closest('.px-tool-header-slot'), drawSettingsSlot = document.querySelector('#draw-settings-picker')?.closest('.px-tool-header-slot');
  if (musicSlot && drawSettingsSlot) drawSettingsSlot.before(musicSlot);
  const instrument = settings.querySelector('#draw-music-instrument'), tempo = settings.querySelector('#draw-music-tempo'), status = settings.querySelector('#draw-music-status');
  for (const { name, instruments } of AUDIO_INSTRUMENT_GROUPS) {
    const group = document.createElement('optgroup'); group.label = name;
    for (const voice of instruments) { const option = document.createElement('option'); option.value = voice.id; option.textContent = `${voice.name}${isSiteRewardPolicyEnabled() && !AUDIO_BASIC_INSTRUMENT_IDS.includes(voice.id) ? '（リワード）' : ''}`; group.append(option); }
    instrument.append(group);
  }
  const play = document.createElement('button'); play.type = 'button'; play.id = 'draw-music-play'; play.className = 'draw-playback-control';
  play.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="draw-play-icon" d="m6.5 5 11 7-11 7Z"/><path class="draw-stop-icon" d="M8 5v14M16 5v14"/></svg>'; play.setAttribute('aria-label', '音楽を再生'); nav.insertBefore(play, nav.children[2]);
  const feedback = document.createElement('div'); feedback.id = 'draw-music-feedback'; feedback.className = 'draw-music-feedback'; feedback.hidden = true;
  const transportStatus = document.createElement('p'); transportStatus.id = 'draw-music-transport-status'; transportStatus.className = 'draw-music-transport-status'; transportStatus.setAttribute('role', 'status'); transportStatus.setAttribute('aria-live', 'polite');
  const voiceCta = document.createElement('button'); voiceCta.type = 'button'; voiceCta.id = 'draw-music-voice-cta'; voiceCta.innerHTML = `${musicActionIcon('<path d="M9 18V5l12-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3Zm12-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3Z"/>')}<span>音色を設定</span>`; voiceCta.title = '音色を設定'; voiceCta.setAttribute('aria-label', '音色を設定'); voiceCta.hidden = true;
  const recoveryCta = document.createElement('button'); recoveryCta.type = 'button'; recoveryCta.id = 'draw-music-recovery-cta'; recoveryCta.innerHTML = `${musicActionIcon('<path d="M4 5h6l2 2h8v12H4zM8 12h8M8 16h5"/>')}<span>作品一覧を開く</span>`; recoveryCta.title = '作品一覧を開く'; recoveryCta.setAttribute('aria-label', '作品一覧を開く'); recoveryCta.hidden = true;
  const dismissFeedback = document.createElement('button'); dismissFeedback.type = 'button'; dismissFeedback.id = 'draw-music-feedback-dismiss'; dismissFeedback.innerHTML = `${musicActionIcon('<path d="M6 6 18 18M18 6 6 18"/>')}<span>閉じる</span>`; dismissFeedback.title = '音楽の案内を閉じる'; dismissFeedback.setAttribute('aria-label', '音楽の案内を閉じる');
  feedback.append(transportStatus, voiceCta, recoveryCta, dismissFeedback); nav.append(feedback);
  const position = document.createElement('span'); position.className = 'draw-music-position'; position.hidden = true; document.querySelector('.draw-board').append(position);
  let lastFeedbackMessage = '', feedbackDismissed = false;
  const say = (message, { voice = false, recovery = false } = {}) => {
    if (message !== lastFeedbackMessage) feedbackDismissed = false;
    lastFeedbackMessage = message;
    status.textContent = message;
    transportStatus.textContent = message;
    voiceCta.hidden = !voice;
    recoveryCta.hidden = !recovery || typeof draw.workspace?.openRecovery !== 'function';
    feedback.hidden = !message || feedbackDismissed;
  };
  scope.listen(dismissFeedback, 'click', () => { feedbackDismissed = true; feedback.hidden = true; });
  scope.listen(voiceCta, 'click', () => {
    if (draw.openAudioTimbre?.(undefined, play)) say('');
  });
  scope.listen(recoveryCta, 'click', () => {
    say('');
    Promise.resolve().then(() => draw.workspace.openRecovery()).catch(error => say(`原本を保持しています。作品一覧を開けませんでした：${error.message}`, { recovery: true }));
  });
  function updateTransport(playing, starting) {
    if (playing || starting) say('');
    const nextState = playing ? 'playing' : starting ? 'starting' : 'idle';
    if (play.dataset.state !== nextState) play.dataset.state = nextState;
    const label = playing || starting ? '音楽を停止' : '音楽を再生';
    if (play.getAttribute('aria-label') !== label) play.setAttribute('aria-label', label);
    const pressed = String(Boolean(playing)); if (play.getAttribute('aria-pressed') !== pressed) play.setAttribute('aria-pressed', pressed);
    if (!playing) { position.hidden = true; cancelAnimationFrame(positionFrame); positionFrame = 0; }
  }
  const player = createAudioPlayer({ onStateChange: updateTransport }); updateTransport(false, false);
  let timbrePreviewPending = false, timbrePreviewActive = false, timbrePreviewTimer = 0, timbrePreviewToken = 0;
  function stopTimbrePreview() {
    timbrePreviewToken += 1; clearTimeout(timbrePreviewTimer); timbrePreviewTimer = 0;
    if (timbrePreviewPending || timbrePreviewActive) player.stop();
    timbrePreviewPending = false; timbrePreviewActive = false;
  }
  async function previewTimbre(instrumentId) {
    const voice = AUDIO_INSTRUMENTS.find(item => item.id === instrumentId); if (!voice) return false;
    stopTimbrePreview(); const token = ++timbrePreviewToken; timbrePreviewPending = true;
    player.stop();
    try {
      const started = await player.preview({ instrument: instrumentId, pitch: 60, velocity: 82, duration: 0.12 });
      if (token !== timbrePreviewToken || !started) return false;
      timbrePreviewPending = false; timbrePreviewActive = true;
      const duration = Math.max(0.12 + Number(voice.release || 0.12), Number(voice.drum?.duration || 0)) + 0.16;
      timbrePreviewTimer = window.setTimeout(() => { if (token === timbrePreviewToken) { timbrePreviewActive = false; timbrePreviewTimer = 0; } }, Math.ceil(duration * 1000));
      return true;
    } catch (error) { if (token === timbrePreviewToken) { timbrePreviewPending = false; timbrePreviewActive = false; } throw error; }
  }
  function timbreColorId(index, color = draw.getTimeline()?.palette?.[index]) {
    const value = typeof color === 'string' ? color.toLowerCase() : '';
    const fullyTransparent = value.length === 9 && value.endsWith('00');
    return Number.isInteger(index) && index >= 0 && value.startsWith('#') && !fullyTransparent
      ? `rgba-${value.slice(1).padEnd(8, 'f')}` : null;
  }
  const timbreApi = Object.freeze({
    getAssignment(index, color) {
      const current = musicModel.getState(), colorId = timbreColorId(index, color);
      const slotId = colorId ? current?.link?.colorToSlot?.[colorId] : null;
      return slotId && current?.song ? getAudioColorInstrument(current.song, colorId, slotId) || null : null;
    },
    isReadOnly(index) { const color = draw.getTimeline()?.palette?.[index]; return musicModel.readOnly || !timbreColorId(index, color); },
    preview: previewTimbre, stopPreview: stopTimbrePreview,
    apply(index, color, instrumentId) {
      const colorId = timbreColorId(index, color); if (!colorId || musicModel.readOnly) throw new Error('この色の音色は現在変更できません。');
      const current = musicModel.getState(), slotId = instrumentId ? current?.link?.colorToSlot?.[colorId] || 'square' : null;
      state = musicModel.change(value => changeDrawMusicColor(value, { colorId, slotId, instrument: instrumentId || null }));
      refresh();
    }
  });
  function selectedColorId() {
    const timeline = draw.getTimeline(), index = draw.getEditorState().selectedColor, color = timeline.palette[index];
    return color ? `rgba-${color.slice(1).toLowerCase().padEnd(8, 'f')}` : null;
  }
  const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const setValue = (node, value) => { if (node.value !== String(value)) node.value = String(value); };
  const setChecked = (node, value) => { if (node.checked !== Boolean(value)) node.checked = Boolean(value); };
  const setDisabled = (node, value) => { if (node.disabled !== Boolean(value)) node.disabled = Boolean(value); };
  function refresh() {
    if (!state || !isActive()) return;
    setValue(tempo, state.song.tempo);
    setText(settings.querySelector('#draw-music-reward-limits'), isSiteRewardPolicyEnabled()
      ? `無料：共有画像${AUDIO_FREE_COLORS}色・${AUDIO_FREE_COLUMNS}列・基本4音色（矩形波、三角波、のこぎり波、ノイズ）。リワード有効中：共有画像${AUDIO_REWARD_COLORS}色・最大${AUDIO_REWARD_COLUMNS}列・追加音色。透明色と未使用色は色数に含みません。期限後も追加内容は保持され、再生・WAV・保存・バックアップは利用できます。`
      : `音楽：最大${AUDIO_REWARD_COLUMNS}列。矩形波、三角波、のこぎり波、ノイズなどの音色を選べます。`);
    setText(settings.querySelector('#draw-music-timing'), `${describeDrawMusicProjection(state)}。音楽レイヤーだけを演奏します。画像のコマ切替では曲は変わりません。透明は無音。`);
    const pages = settings.querySelector('#draw-music-page'), frames = state.musicAnimation?.frames || [];
    const pageOptions = frames.map((frame,index) => ({ id:String(frame.id), label:`ページ ${index+1}` }));
    const currentOptions = [...pages.options];
    if (currentOptions.length !== pageOptions.length || currentOptions.some((option,index) => option.value !== pageOptions[index].id || option.textContent !== pageOptions[index].label)) {
      pages.replaceChildren(...pageOptions.map(({ id, label }) => { const option = document.createElement('option'); option.value=id; option.textContent=label; return option; }));
    }
    setValue(pages, state.musicPageId || '');
    setDisabled(pages, musicModel.readOnly || exporting);
    const pageIndex=frames.findIndex(frame=>frame.id===state.musicPageId);
    for (const action of ['add','copy','before','after','delete']) setDisabled(settings.querySelector(`#draw-music-page-${action}`), musicModel.readOnly || exporting || (action==='delete'&&frames.length<2) || (action==='before'&&pageIndex<1) || (action==='after'&&pageIndex>=frames.length-1));
    const preferences = draw.getOutputPreferences?.() || { includeMusic: false, includeAudio: true, loops: 1 };
    setChecked(settings.querySelector('#draw-music-output-layer'), preferences.includeMusic);
    setChecked(settings.querySelector('#draw-music-output-audio'), preferences.includeAudio);
    setValue(settings.querySelector('#draw-music-loops'), preferences.loops);
    renderOutputPreview();
    for(const id of ['#draw-music-output-layer','#draw-music-output-audio','#draw-music-loops']) setDisabled(settings.querySelector(id), exporting);
    if (musicModel.error) say(`${musicModel.error} 原本と音楽データは保持しています。`, { recovery: true });
    const id = selectedColorId(), slot = id ? state.link?.colorToSlot?.[id] : null;
    setValue(instrument, slot ? getAudioColorInstrument(state.song, id, slot) : '');
    setDisabled(instrument, musicModel.readOnly || !id || id.endsWith('00'));
    setDisabled(settings.querySelector('#draw-music-preview'), !instrument.value || instrument.disabled);
    setText(settings.querySelector('#draw-music-color'), id ? `${id.slice(5)}：${instrument.selectedOptions[0]?.textContent || '無音'}` : '透明：無音');
    for (const swatch of document.querySelectorAll('#draw-palette [data-color-index]')) {
      const index = Number(swatch.dataset.colorIndex), color = draw.getTimeline().palette[index];
      const key = color ? `rgba-${color.slice(1).toLowerCase().padEnd(8, 'f')}` : null;
      const slotId = key ? state.link?.colorToSlot?.[key] : null;
      const voice = slotId ? AUDIO_INSTRUMENTS.find(item => item.id === getAudioColorInstrument(state.song, key, slotId)) : null;
      const label = index < 0 ? '透明・無音' : `色 ${index + 1}・${voice?.name || '未割当。音色タブで設定できます'}`;
      const assigned = String(Boolean(voice));
      if (swatch.dataset.musicAssigned !== assigned) swatch.dataset.musicAssigned = assigned;
      if (swatch.title !== label) swatch.title = label;
      if (swatch.getAttribute('aria-label') !== label) swatch.setAttribute('aria-label', label);
    }
    for (const id of ['#draw-music-wav', '#draw-music-video']) setDisabled(settings.querySelector(id), exporting);
    draw.refreshAudioTimbrePanel?.();
  }
  function projected() {
    const next = musicModel.getState();
    if (!next) throw new TypeError('音楽状態を読み込んでいます。');
    return next;
  }
  function changed({ audioChanged = false } = {}) {
    if (audioChanged) { player.stop(); videoController?.abort(); epoch++; }
    state = musicModel.getState(); refresh();
  }
  scope.add(musicModel.subscribe(changed));
  scope.add(draw.subscribe(() => { state = musicModel.getState(); refresh(); }));
  function settingChange(change) {
    try { state=musicModel.change(change); refresh(); say('音の設定を変更しました。Undoで戻せます。'); }
    catch (error) { say(error.message); refresh(); }
  }
  const pageSelect=settings.querySelector('#draw-music-page');
  scope.listen(pageSelect,'change',()=>void musicModel.selectPage(pageSelect.value).catch(error=>say(error.message)));
  async function pageAction(action) {
    try {
      const current=projected(),index=current.musicAnimation.frames.findIndex(frame=>frame.id===current.musicPageId);
      if (action==='add'||action==='copy') await musicModel.addPage({copy:action==='copy'});
      else if(action==='delete') await musicModel.removePage(current.musicPageId);
      else await musicModel.movePage(current.musicPageId,index+(action==='before'?-1:1));
      state=projected();refresh();
    } catch(error){say(error.message);}
  }
  for(const action of ['add','copy','before','after','delete']) scope.listen(settings.querySelector(`#draw-music-page-${action}`),'click',()=>void pageAction(action));
  const artTimeline = () => draw.getArtTimeline?.() || draw.getTimeline();
  const artOutputFrame = (id, options) => draw.getArtOutputFrame ? draw.getArtOutputFrame(id, options) : draw.getOutputFrame(id, options);
  const syncButton = settings.querySelector('#draw-music-sync-play');
  const syncProgress = settings.querySelector('#draw-music-sync-progress');
  const syncTime = settings.querySelector('#draw-music-sync-time');
  let syncPreview = null;
  let previewMs = 0;
  let syncFrame = 0;
  function stopSyncPreview() {
    if (!syncPreview) return;
    syncPreview = null;
    cancelAnimationFrame(syncFrame);
    player.stop();
    syncButton.innerHTML = musicActionIcon('<path d="m8 5 11 7-11 7z"/>');
    syncButton.setAttribute('aria-label', '絵と音を再生');
    syncButton.title = '絵と音を再生';
    renderOutputPreview();
  }
  scope.listen(syncButton, 'click', async () => {
    if (syncPreview) { stopSyncPreview(); return; }
    if (exporting || !isActive()) return;
    stopTimbrePreview();
    try {
      state = projected();
      const timeline = artTimeline();
      if (!timeline?.frames.length) return;
      const preferences = draw.getOutputPreferences?.() || { includeAudio: true, loops: 1 };
      const song = state.song;
      const plan = createMusicVideoTimingPlan({ ...song, frames: timeline.frames, loops: preferences.loops });
      const startMs = previewMs;
      const loopMs = plan.musicDurationMs / plan.loops;
      const msPerTick = 60000 / plan.tempo / plan.ticksPerQuarter;
      const startTick = Math.min(song.loopTicks - 1, Math.floor((startMs % loopMs) / msPerTick));
      const session = { plan, song, timeline };
      syncPreview = session;
      syncButton.innerHTML = musicActionIcon('<rect x="6" y="6" width="12" height="12"/>');
      syncButton.setAttribute('aria-label', 'プレビューを停止');
      syncButton.title = 'プレビューを停止';
      const withAudio = Boolean(preferences.includeAudio);
      if (withAudio && !await player.play(song, { startTick })) {
        if (syncPreview === session) { stopSyncPreview(); say('プレビューする音符がありません。'); }
        return;
      }
      if (syncPreview !== session) return;
      const start = performance.now();
      let previousTick = startTick;
      let completedLoops = Math.floor(startMs / loopMs);
      function advance(now) {
        if (syncPreview !== session) return;
        if (!settings.open || !isActive() || artTimeline() !== timeline || state.song !== song || (withAudio && !player.isPlaying)) {
          stopSyncPreview(); return;
        }
        let elapsed = startMs + now - start;
        if (withAudio) {
          const tick = player.currentTick ?? previousTick;
          if (tick < previousTick) completedLoops++;
          previousTick = tick;
          elapsed = completedLoops * loopMs + tick * msPerTick;
        }
        const frame = sampleMusicVideoFrame(plan, elapsed);
        if (frame.ended) { previewMs = 0; stopSyncPreview(); return; }
        previewMs = elapsed;
        session.frameId = frame.frameId;
        syncProgress.value = elapsed / plan.musicDurationMs;
        const beat = Math.floor((elapsed % loopMs) / (60000 / plan.tempo));
        setText(syncTime, `${(elapsed / 1000).toFixed(1)}秒・コマ ${frame.frameIndex + 1}・${Math.floor(beat / 4) + 1}小節 ${beat % 4 + 1}拍`);
        renderOutputPreview();
        syncFrame = requestAnimationFrame(advance);
      }
      syncFrame = requestAnimationFrame(advance);
    } catch (error) {
      stopSyncPreview();
      say(error.message || '動画をプレビューできませんでした。');
    }
  });
  scope.listen(settings, 'toggle', () => { if (!settings.open) stopSyncPreview(); });
  scope.listen(document, 'visibilitychange', () => { if (document.hidden) stopSyncPreview(); });
  // Each bar specifies a bass root and independently voiced chord tones.
  const sampleStyles = [
    { bpm: 124, lead: 'square', chord: 'marimba', drum: 'drum-kick', roots: [48,45,41,43],
      chords: [[60,64,67],[60,64,69],[60,65,69],[59,62,67]],
      leads: [[72,76,79,76],[72,76,81,79],[77,76,72,69],[74,79,77,71]], steps: [0,4,8,12], rhythm: [0,8] },
    { bpm: 76, lead: 'piano-soft', chord: 'marimba', roots: [48,47,45,43],
      chords: [[60,64,67,71],[62,65,67,71],[60,64,67,69],[59,62,65,67]],
      leads: [[76,79,74],[74,71,72],[76,72,69],[74,71,67]], steps: [0,6,12], rhythm: [] },
    { bpm: 112, lead: 'square', chord: 'marimba', drum: 'drum-snare', roots: [45,41,48,43],
      chords: [[60,64,69],[60,65,69],[60,64,67],[59,62,67]],
      leads: [[69,72,76,74],[69,72,77,76],[72,76,79,81],[79,74,71,67]], steps: [0,3,8,14], rhythm: [4,12] },
    { bpm: 94, lead: 'electric-piano', chord: 'piano-soft', drum: 'drum-hat-closed', roots: [45,50,43,48],
      chords: [[60,64,67],[60,65,69],[59,62,65],[59,64,67]],
      leads: [[72,76,79],[77,74,72],[74,71,69],[72,76,71]], steps: [2,7,13], rhythm: [2,6,10,14] },
    { bpm: 150, lead: 'sawtooth', chord: 'marimba', drum: 'drum-kick', roots: [45,45,41,40],
      chords: [[60,64,69],[60,64,69],[60,65,69],[59,64,68]],
      leads: [[81,84,83,76],[81,84,88,83],[77,81,84,81],[80,83,76,80]], steps: [0,3,8,11], rhythm: [0,6,8,14] }
  ];
  const effects = [
    [[0,2,'square'],[1,1,'square'],[2,0,'square']],
    [[0,1,'triangle'],[1,0,'triangle'],[2,0,'triangle']],
    [[0,0,'noise'],[0,2,'triangle']]
  ];
  function arrangeSample(style) {
    const events = [];
    for (let bar = 0; bar < 4; bar++) {
      const start = bar * 16;
      const add = (step, pitch, duration, instrument, velocity) => events.push({ step: start + step, pitch, duration, instrument, velocity });
      const bassSteps = style.drum ? [0, 7, 10] : [0, 10];
      bassSteps.forEach((step, index) => add(step, style.roots[bar] - 12 + (index === 1 ? 7 : 0), index ? 3 : 6, 'triangle', 74));
      const chord = style.chords[bar];
      // Keep the melody above the chord, with a gap at the loop boundary.
      chord.forEach(pitch => {
        add(0, pitch - 12, 5, style.chord, 58);
        add(8, pitch - 12, 4, style.chord, 54);
      });
      style.leads[bar].forEach((pitch, index) => {
        const step = style.steps[index];
        add(step, pitch, Math.min(index === 0 ? 4 : 3, (style.steps[index + 1] ?? 16) - step), style.lead, 90);
      });
      style.rhythm.forEach(step => add(step, 27, 1, style.drum, 64));
    }
    return events;
  }
  function isEffect(index) { return index >= sampleStyles.length; }
  const samples = settings.querySelector('#draw-music-sample');
  const sampleStatus = settings.querySelector('#draw-music-sample-status');
  const samplePlayer = createAudioPlayer();
  let stamp = null;
  let sampleBusy = false;
  scope.add(() => { void samplePlayer.dispose(); });
  scope.listen(samples, 'change', () => {
    stamp = null; samplePlayer.stop();
    setText(sampleStatus, isEffect(samples.selectedIndex) ? '＋を押して、音楽キャンバスで位置を選びます。' : 'BGMは新しい音楽ページに追加します。');
  });
  scope.listen(settings.querySelector('#draw-music-sample-hear'), 'click', async () => {
    if (!isActive() || exporting) return;
    if (samplePlayer.isPlaying || samplePlayer.isStarting) { samplePlayer.stop(); return; }
    stopSyncPreview(); player.stop();
    try {
      const index = samples.selectedIndex;
      const style = sampleStyles[index];
      let demo = createAudioSong({ tempo: style?.bpm ?? state.song.tempo, loopTicks: AUDIO_PIXEL_TICKS * (style ? 64 : 16) });
      if (style) {
        const events = arrangeSample(style);
        const instruments = [...new Set(events.map(note => note.instrument))];
        instruments.forEach((instrument, i) => { demo = setAudioPixelPalette(demo, { slotId: demo.pixelPalette[i].slotId, instrument }); });
        demo.tracks = demo.tracks.map((track, i) => ({ ...track, clips: track.clips.map(clip => ({
          ...clip, notes: events.filter(note => note.instrument === instruments[i]).map((note, number) => ({
            noteId: track.trackId + '-' + number, pitch: note.pitch, velocity: note.velocity,
            startTick: note.step * AUDIO_PIXEL_TICKS, durationTicks: note.duration * AUDIO_PIXEL_TICKS
          }))
        })) }));
      } else {
        for (const [x,y,instrument] of effects[index - sampleStyles.length]) {
          demo = setAudioPixel(demo, { trackId: 'track-' + instrument, pitch: AUDIO_PIXEL_PITCHES[y], startTick: x * AUDIO_PIXEL_TICKS });
        }
      }
      if (await samplePlayer.play(demo)) samplePlayer.stopAfterCurrentLoop();
    } catch (error) { setText(sampleStatus, error.message); }
  });
  async function applySample(index, x, y) {
    if (sampleBusy || exporting || !isActive()) return;
    sampleBusy = true;
    try {
      stopSyncPreview(); player.stop(); samplePlayer.stop();
      state = await musicModel.applyPattern(current => isEffect(index)
        ? stampDrawMusicPattern(current, { notes: effects[index - sampleStyles.length], x, y, newPage: false })
        : addDrawMusicSample(current, arrangeSample(sampleStyles[index]), 64));
      stamp = null;
      setText(sampleStatus, '追加しました。Undoで戻せます。');
      if (isEffect(index) say('効果音を置きました。', { voice: true });
    } catch (error) {
      setText(sampleStatus, error.message);
      say(error.message, { voice: true });
    } finally { sampleBusy = false; }
  }
  scope.listen(settings.querySelector('#draw-music-sample-add'), 'click', () => {
    if (musicModel.readOnly || exporting || sampleBusy) return;
    if (!isEffect(samples.selectedIndex)) { void applySample(samples.selectedIndex, 0, 0); return; }
    stamp = samples.selectedIndex;
    settings.open = false;
    say('音楽キャンバスで効果音を置く位置を選んでください。Escで解除できます。', { voice: true });
  });
  scope.listen(document, 'keydown', event => { if (event.key === 'Escape') stamp = null; });
  scope.listen(document, 'pointerdown', event => {
    if (stamp === null || !isActive() || event.target.id !== 'draw-canvas' || !event.isPrimary || event.button !== 0) return;
    const rect = event.target.getBoundingClientRect();
    const { width, height } = state.musicAnimation || state.animation;
    event.preventDefault(); event.stopImmediatePropagation();
    void applySample(stamp, Math.floor((event.clientX - rect.left) * width / rect.width),
      Math.floor((event.clientY - rect.top) * height / rect.height));
  }, { capture: true });
  let renderedPreview = null;
  let renderedTracks = null;
  function renderTimelineTracks(timeline, plan, preferences) {
    const song = state.song;
    const key = [preferences.includeMusic, preferences.includeAudio, plan.loops].join(':');
    if (renderedTracks?.timeline === timeline && renderedTracks.song === song && renderedTracks.key === key) return;

    const film = settings.querySelector('#draw-music-frame-marks');
    const filmContext = film.getContext('2d');
    const notes = settings.querySelector('#draw-music-beat-marks');
    const noteContext = notes.getContext('2d');
    const thumbnails = new Map();
    filmContext.clearRect(0, 0, film.width, film.height);
    filmContext.imageSmoothingEnabled = false;
    // Sample at pixel boundaries so short frames and long projects have bounded rendering work.
    for (let x = 0; x < film.width;) {
      const frame = sampleMusicVideoFrame(plan, x / film.width * plan.musicDurationMs);
      const duration = plan.frames[frame.frameIndex].durationMs;
      const end = Math.min(film.width, Math.max(x + 1, Math.ceil(x + (duration - frame.frameTimeMs) / plan.musicDurationMs * film.width)));
      if (!thumbnails.has(frame.frameId)) {
        const doc = artOutputFrame(frame.frameId, { includeMusic: preferences.includeMusic });
        const thumb = document.createElement('canvas');
        thumb.width = doc.width; thumb.height = doc.height;
        const rgba = doc.rgba || documentRgba({ ...doc, pixels: Array.from(doc.pixels) });
        thumb.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), doc.width, doc.height), 0, 0);
        thumbnails.set(frame.frameId, thumb);
      }
      const thumb = thumbnails.get(frame.frameId);
      const scale = Math.min((end - x) / thumb.width, film.height / thumb.height);
      const width = thumb.width * scale, height = thumb.height * scale;
      filmContext.drawImage(thumb, x + (end - x - width) / 2, (film.height - height) / 2, width, height);
      filmContext.fillStyle = '#7188a3';
      filmContext.fillRect(x, 0, 1, film.height);
      x = end;
    }

    noteContext.clearRect(0, 0, notes.width, notes.height);
    const totalTicks = plan.loopTicks * plan.loops;
    const beatCount = Math.ceil(totalTicks / plan.ticksPerQuarter);
    const beatStep = Math.max(1, Math.ceil(beatCount / (notes.width / 4)));
    noteContext.fillStyle = '#526476';
    for (let beat = 0; beat < beatCount; beat += beatStep) {
      const x = beat * plan.ticksPerQuarter / totalTicks * notes.width;
      noteContext.fillRect(x, 0, 1, notes.height);
    }
    if (preferences.includeAudio) {
      const events = collectAudioEvents(song, { joinAdjacent: true });
      noteContext.fillStyle = '#f6cf71';
      for (let loop = 0; loop < plan.loops; loop++) {
        for (const note of events) {
          const x = (loop * plan.loopTicks + note.startTick) / totalTicks * notes.width;
          const y = (127 - note.pitch) / 127 * (notes.height - 4);
          noteContext.fillRect(x, y, Math.max(1, note.durationTicks / totalTicks * notes.width), 4);
        }
      }
    }
    renderedTracks = { timeline, song, key };
  }
  function renderOutputPreview() {
    const preview=settings.querySelector('#draw-music-output-preview'),timeline=artTimeline();
    if (!timeline?.frames.length || !draw.getOutputFrame || !state?.song) return;
    const preferences = draw.getOutputPreferences?.() || { includeMusic: false, includeAudio: true, loops: 1 };
    const plan = createMusicVideoTimingPlan({ ...state.song, frames: timeline.frames, loops: preferences.loops });
    previewMs = Math.min(previewMs, plan.musicDurationMs - 1);
    const sample = sampleMusicVideoFrame(plan, previewMs);
    const frameId = sample.frameId;
    syncProgress.value = previewMs / plan.musicDurationMs;
    const beat = Math.floor(previewMs / (60000 / plan.tempo));
    setText(syncTime, `${(previewMs / 1000).toFixed(1)}秒・コマ ${sample.frameIndex + 1}・${Math.floor(beat / 4) + 1}小節 ${beat % 4 + 1}拍`);
    settings.querySelector('#draw-music-sync-line').style.left = `${previewMs / plan.musicDurationMs * 100}%`;
    renderTimelineTracks(timeline, plan, preferences);
    if (renderedPreview?.timeline !== timeline || renderedPreview.frameId !== frameId || renderedPreview.includeMusic !== Boolean(preferences.includeMusic)) {
      const doc=artOutputFrame(frameId, { includeMusic: preferences.includeMusic }),context=preview.getContext('2d');
      if (preview.width !== doc.width) preview.width=doc.width;
      if (preview.height !== doc.height) preview.height=doc.height;
      context.putImageData(new ImageData(new Uint8ClampedArray((doc.rgba || documentRgba({...doc,pixels:Array.from(doc.pixels)}))),doc.width,doc.height),0,0);
      renderedPreview = { timeline, frameId, includeMusic:Boolean(preferences.includeMusic) };
    }
    const loopSeconds = Number(state?.song?.loopTicks || 0) * 60 / Math.max(1, Number(state?.song?.tempo || 120)) / 480;
    setText(settings.querySelector('#draw-music-export-summary'), `動画の出力：音楽レイヤー${preferences.includeMusic ? 'あり' : 'なし'}・音声${preferences.includeAudio ? 'あり' : 'なし'}・${preferences.loops}回再生（約${(loopSeconds * preferences.loops).toFixed(1)}秒）。絵は設定したコマ時間で繰り返します。`);
  }
  scope.listen(settings.querySelector('#draw-music-output-layer'),'change',event=> { draw.setOutputPreferences?.({includeMusic:event.target.checked});renderOutputPreview(); });
  scope.listen(settings.querySelector('#draw-music-output-audio'),'change',event=> { draw.setOutputPreferences?.({includeAudio:event.target.checked});renderOutputPreview(); });
  scope.listen(settings.querySelector('#draw-music-loops'),'change',event=> { draw.setOutputPreferences?.({loops:Number(event.target.value)});renderOutputPreview(); });
  scope.listen(syncProgress, 'input', () => {
    const fraction = Number(syncProgress.value);
    stopSyncPreview();
    const timeline = artTimeline();
    if (!timeline?.frames.length) return;
    const loops = draw.getOutputPreferences?.()?.loops ?? 1;
    const plan = createMusicVideoTimingPlan({ ...state.song, frames: timeline.frames, loops });
    previewMs = fraction * (plan.musicDurationMs - 1);
    renderOutputPreview();
  });
  scope.listen(tempo, 'change', () => { stopSyncPreview(); settingChange(value => changeDrawMusicTempo(value, Number(tempo.value))); });
  scope.listen(instrument, 'change', () => settingChange(value => changeDrawMusicColor(value, { colorId: selectedColorId(), slotId: instrument.value ? value.link?.colorToSlot?.[selectedColorId()] || 'square' : null, instrument: instrument.value || null })));
  scope.listen(window, 'click', () => { if (isActive()) requestAnimationFrame(() => { if (!scope.disposed) refresh(); }); }, { capture: true });
  scope.listen(document, 'pointerdown', event => { if (!settings.contains(event.target)) settings.open = false; });
  scope.listen(settings.querySelector('#draw-music-preview'), 'click', async () => {
    try { if (instrument.value) await previewTimbre(instrument.value); } catch { say('音を試聴できませんでした。'); }
  });
  function paintPosition() {
    if (!isActive() || !player.isPlaying) return;
    const tick = player.currentTick, width = (state.musicAnimation || state.animation).width;
    const sequenceX = Math.max(0, state.link?.timing
      ? audioAnimationSequenceColumn(state.link, tick || 0)
      : Math.floor(usesLegacyMusicTiming(state.link, state.song) ? (tick || 0) * width / state.song.loopTicks : (tick || 0) / AUDIO_PIXEL_TICKS));
    position.textContent = `▶ ページ ${Math.min((state.musicAnimation || state.animation).frames.length, Math.floor(sequenceX / width) + 1)}・列 ${sequenceX % width + 1}`; position.hidden = false;
    positionFrame = requestAnimationFrame(paintPosition);
  }
  scope.listen(play, 'click', async () => {
    feedbackDismissed = false;
    stopTimbrePreview();
    try {
      if (player.isPlaying || player.isStarting) { player.stop(); return; }
      state = projected(); const token = epoch;
      if (await player.play(state.song)) { if (!isActive() || token !== epoch) player.stop(); else paintPosition(); }
      else say('まだ音がありません。描く色に音を割り当ててください。', { voice: true });
    } catch (error) { say(`再生できませんでした：${error.message}`, { voice: !musicModel.readOnly }); }
  });
  scope.listen(settings.querySelector('#draw-music-stop-loop'), 'click', () => { player.stopAfterCurrentLoop(); });
  async function output(kind) {
    if (exporting || !isActive()) return;
    stopSyncPreview(); draw.suspend(); player.stop(); state = projected();
    const source = state, timeline = artTimeline(), token = epoch, preferences = draw.getOutputPreferences?.() || { includeMusic: false, includeAudio: true, loops: 1 };
    const includeMusic = Boolean(preferences.includeMusic), includeAudio = Boolean(preferences.includeAudio), loops = preferences.loops;
    const unchanged = () => isActive() && !scope.disposed && token === epoch && state === source && artTimeline() === timeline
      && JSON.stringify(draw.getOutputPreferences?.() || preferences) === JSON.stringify(preferences);
    exporting = true; refresh();
    try {
      const workspace = draw.workspace;
      await workspace.assertCanSave(); if (!unchanged()) return;
      let result, filename;
      if (kind === 'wav') { const { renderAudioWav } = await import('./audio-export.mjs?rev=20261024-free-tools-1'); if (!unchanged()) return; result = await renderAudioWav(source.song, { loops }); filename = `pixieed-dot-music-${Math.round(result.seconds)}s.wav`; }
      else {
        const { renderAudioVideo } = await import('./audio-video.mjs?rev=20261016-color-capability-1'); if (!unchanged()) return; videoController = new AbortController();
        const frames = timeline.frames.map(frame => { const doc = artOutputFrame(frame.id, { includeMusic }); return { width: doc.width, height: doc.height, rgba: new Uint8ClampedArray((doc.rgba || documentRgba({ ...doc, pixels: Array.from(doc.pixels) }))) }; });
        result = await renderAudioVideo(source.song, frames[0], { totalPlays: loops, frameImages: frames, frameDurationsMs: timeline.frames.map(frame=>frame.durationMs), includeAudio, signal: videoController.signal });
        filename = `pixieed-dot-music-${Math.round(result.seconds)}s.${result.extension}`;
      }
      if (!unchanged()) return;
      if (kind === 'video') say(`動画を準備しました：音楽レイヤー${includeMusic ? 'あり' : 'なし'}・音声${includeAudio ? 'あり' : 'なし'}・${loops}回再生。`);
      const staged = await sendToolOutputAfterSaving({ blob: result.blob, filename, returnUrl: () => `${location.pathname}${location.search}`, title: kind === 'wav' ? '音を確認' : '動画を確認', source: 'ドットで音楽', metadata: { durationSeconds: result.seconds, loops, ...(kind==='video'? {includeMusicLayer:includeMusic,includeAudio:result.hasAudio,visualFrameDurationsMs:timeline.frames.map(frame=>frame.durationMs)}:{}) } }, workspace, unchanged);
      if (!staged.ok && staged.reason === 'embedded_native_save') {
        const saved = await saveFile(result.blob, filename);
        const label = kind === 'wav' ? 'WAV' : '動画';
        say(saved === 'cancelled' ? `${label}の保存をキャンセルしました。`
          : saved === 'shared' ? `${label}を共有画面に渡しました。`
            : `${label}のダウンロードを開始しました。`);
        return;
      }
      if (!staged.ok && staged.reason !== 'source_changed') say(staged.error?.message || '出力画面を開けませんでした。作品は保持しています。');
    } finally { exporting = false; videoController = null; refresh(); }
  }
  for (const kind of ['wav', 'video']) scope.listen(settings.querySelector(`#draw-music-${kind}`), 'click', () => void output(kind).catch(error => { if (error.name !== 'AbortError') say(error.message); }));
  function suspend() { stamp = null; void samplePlayer.dispose(); stopSyncPreview(); draw.setAudioTimbreApi?.(null); epoch++; settings.open = false; videoController?.abort(); stopTimbrePreview(); player.stop(); void player.dispose(); position.hidden = true; }
  scope.listen(document, 'visibilitychange', () => {
    if (document.hidden) suspend();
    else if (isActive()) { draw.setAudioTimbreApi?.(timbreApi); refresh(); }
  });
  scope.listen(window, 'pagehide', suspend);
  scope.add(suspend);
  return { get workspace() { return draw.workspace; }, nodes: [settings.closest('.px-tool-header-slot') || settings, play, position, feedback], suspend, timbreApi,
    resume() { draw.setAudioTimbreApi?.(timbreApi); musicModel.selectMusicLayer(); changed(); },
    importImage(image) { draw.importImage(image); changed(); },
    getImage: () => draw.getImage()
  };
}
