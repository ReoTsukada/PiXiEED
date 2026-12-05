import { createMusicVideoTimingPlan, sampleMusicVideoFrame } from './music-video-timing.mjs';
import { createDrawButtonContent } from './draw-button-content.mjs?rev=20261118-draw-button-label-1';
import { createAudioPlayer, createAudioSong, setAudioPixelPalette, AUDIO_PIXEL_PITCHES, AUDIO_INSTRUMENTS, AUDIO_PIXEL_TICKS, collectAudioEvents, getAudioColorInstrument } from './audio-core.mjs?rev=20261016-color-capability-1';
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
    <fieldset class="draw-music-samples"><legend>サンプルを試す</legend>
    <label class="draw-music-sample-choice">曲・効果音<select id="draw-music-sample" aria-label="曲または効果音を選ぶ">
      <optgroup label="BGM"><option>ほのぼの森</option><option>お昼寝の部屋</option><option>星空の湖</option><option>小さな町のお祭り</option><option>風の街道・アップテンポ</option><option>ネオン街・EDM</option><option>夜のカフェ・チル</option><option>霧の古城・ケルト風</option><option>丘の踊り・ケルト風</option><option>古代神殿・荘厳</option><option>決戦の広場・戦闘</option></optgroup>
      <optgroup label="効果音"><option>ジャンプ</option><option>コイン</option><option>攻撃・打撃</option><option>攻撃・斬撃</option><option>水滴</option><option>着地</option></optgroup>
    </select></label>
    <p id="draw-music-sample-info" class="draw-music-sample-info" aria-live="polite"></p>
    <div class="draw-music-sample-actions">
      <button id="draw-music-sample-hear" type="button" aria-label="選択したサンプルを試聴" aria-pressed="false" title="選択したサンプルを試聴">${musicActionIcon('<path d="m8 5 11 7-11 7z"/>')}<span>試聴</span></button>
      <button id="draw-music-sample-add" type="button" aria-label="選択したサンプルを追加" title="選択したサンプルを追加">${musicActionIcon('<path d="M12 5v14M5 12h14"/>')}<span>追加</span></button>
    </div>
    <p id="draw-music-sample-status" role="status" aria-live="polite">BGMは新しい音楽ページに追加します。効果音は音楽キャンバスで置く位置を選べます。</p></fieldset>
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
  const sampleStyles = [
    {"name":"ほのぼの森","bpm":92,"length":128,"notes":[[0,79,4,"piano-soft",80],[6,76,2,"piano-soft",67],[10,72,4,"piano-soft",67],[0,36,6,"triangle",66],[8,43,6,"triangle",55],[0,64,5,"marimba",49],[0,67,5,"marimba",49],[8,64,5,"marimba",49],[8,67,5,"marimba",49],[16,84,4,"piano-soft",80],[22,81,2,"piano-soft",67],[26,77,4,"piano-soft",67],[16,41,6,"triangle",66],[24,48,6,"triangle",55],[16,69,5,"marimba",49],[16,72,5,"marimba",49],[24,69,5,"marimba",49],[24,72,5,"marimba",49],[32,76,4,"piano-soft",80],[38,72,2,"piano-soft",67],[42,69,4,"piano-soft",67],[32,33,6,"triangle",66],[40,40,6,"triangle",55],[32,60,5,"marimba",49],[32,64,5,"marimba",49],[40,60,5,"marimba",49],[40,64,5,"marimba",49],[48,74,4,"piano-soft",80],[54,71,2,"piano-soft",67],[58,67,4,"piano-soft",67],[48,31,6,"triangle",66],[56,38,6,"triangle",55],[48,59,5,"marimba",49],[48,62,5,"marimba",49],[56,59,5,"marimba",49],[56,62,5,"marimba",49],[64,79,4,"piano-soft",80],[70,79,2,"piano-soft",67],[74,72,4,"piano-soft",67],[64,36,6,"triangle",66],[72,43,6,"triangle",55],[64,64,5,"marimba",49],[64,67,5,"marimba",49],[72,64,5,"marimba",49],[72,67,5,"marimba",49],[80,84,4,"piano-soft",80],[86,84,2,"piano-soft",67],[90,77,4,"piano-soft",67],[80,41,6,"triangle",66],[88,48,6,"triangle",55],[80,69,5,"marimba",49],[80,72,5,"marimba",49],[88,69,5,"marimba",49],[88,72,5,"marimba",49],[96,76,4,"piano-soft",80],[102,72,2,"piano-soft",67],[106,69,4,"piano-soft",67],[96,33,6,"triangle",66],[104,40,6,"triangle",55],[96,60,5,"marimba",49],[96,64,5,"marimba",49],[104,60,5,"marimba",49],[104,64,5,"marimba",49],[112,74,4,"piano-soft",80],[118,71,2,"piano-soft",67],[122,67,4,"piano-soft",67],[112,31,6,"triangle",66],[120,38,6,"triangle",55],[112,59,5,"marimba",49],[112,62,5,"marimba",49],[120,59,5,"marimba",49],[120,62,5,"marimba",49]]},
    {"name":"お昼寝の部屋","bpm":68,"length":128,"notes":[[0,79,4,"piano-soft",80],[6,76,2,"piano-soft",67],[10,72,4,"piano-soft",67],[0,36,6,"triangle",66],[8,43,6,"triangle",55],[0,64,5,"electric-piano",49],[0,67,5,"electric-piano",49],[8,64,5,"electric-piano",49],[8,67,5,"electric-piano",49],[16,76,4,"piano-soft",80],[22,72,2,"piano-soft",67],[26,69,4,"piano-soft",67],[16,33,6,"triangle",66],[24,40,6,"triangle",55],[16,60,5,"electric-piano",49],[16,64,5,"electric-piano",49],[24,60,5,"electric-piano",49],[24,64,5,"electric-piano",49],[32,81,4,"piano-soft",80],[38,77,2,"piano-soft",67],[42,74,4,"piano-soft",67],[32,38,6,"triangle",66],[40,45,6,"triangle",55],[32,65,5,"electric-piano",49],[32,69,5,"electric-piano",49],[40,65,5,"electric-piano",49],[40,69,5,"electric-piano",49],[48,74,4,"piano-soft",80],[54,71,2,"piano-soft",67],[58,67,4,"piano-soft",67],[48,31,6,"triangle",66],[56,38,6,"triangle",55],[48,59,5,"electric-piano",49],[48,62,5,"electric-piano",49],[56,59,5,"electric-piano",49],[56,62,5,"electric-piano",49],[64,79,4,"piano-soft",80],[70,79,2,"piano-soft",67],[74,72,4,"piano-soft",67],[64,36,6,"triangle",66],[72,43,6,"triangle",55],[64,64,5,"electric-piano",49],[64,67,5,"electric-piano",49],[72,64,5,"electric-piano",49],[72,67,5,"electric-piano",49],[80,76,4,"piano-soft",80],[86,76,2,"piano-soft",67],[90,69,4,"piano-soft",67],[80,33,6,"triangle",66],[88,40,6,"triangle",55],[80,60,5,"electric-piano",49],[80,64,5,"electric-piano",49],[88,60,5,"electric-piano",49],[88,64,5,"electric-piano",49],[96,81,4,"piano-soft",80],[102,77,2,"piano-soft",67],[106,74,4,"piano-soft",67],[96,38,6,"triangle",66],[104,45,6,"triangle",55],[96,65,5,"electric-piano",49],[96,69,5,"electric-piano",49],[104,65,5,"electric-piano",49],[104,69,5,"electric-piano",49],[112,74,4,"piano-soft",80],[118,71,2,"piano-soft",67],[122,67,4,"piano-soft",67],[112,31,6,"triangle",66],[120,38,6,"triangle",55],[112,59,5,"electric-piano",49],[112,62,5,"electric-piano",49],[120,59,5,"electric-piano",49],[120,62,5,"electric-piano",49]]},
    {"name":"星空の湖","bpm":74,"length":128,"notes":[[0,64,6,"electric-piano",80],[9,60,5,"electric-piano",67],[0,33,6,"triangle",66],[8,40,6,"triangle",55],[0,48,5,"piano-soft",49],[0,52,5,"piano-soft",49],[8,48,5,"piano-soft",49],[8,52,5,"piano-soft",49],[16,60,6,"electric-piano",80],[25,57,5,"electric-piano",67],[16,29,6,"triangle",66],[24,36,6,"triangle",55],[16,45,5,"piano-soft",49],[16,48,5,"piano-soft",49],[24,45,5,"piano-soft",49],[24,48,5,"piano-soft",49],[32,67,6,"electric-piano",80],[41,64,5,"electric-piano",67],[32,36,6,"triangle",66],[40,43,6,"triangle",55],[32,52,5,"piano-soft",49],[32,55,5,"piano-soft",49],[40,52,5,"piano-soft",49],[40,55,5,"piano-soft",49],[48,62,6,"electric-piano",80],[57,55,5,"electric-piano",67],[48,31,6,"triangle",66],[56,38,6,"triangle",55],[48,47,5,"piano-soft",49],[48,50,5,"piano-soft",49],[56,47,5,"piano-soft",49],[56,50,5,"piano-soft",49],[64,64,6,"electric-piano",80],[73,64,5,"electric-piano",67],[64,33,6,"triangle",66],[72,40,6,"triangle",55],[64,48,5,"piano-soft",49],[64,52,5,"piano-soft",49],[72,48,5,"piano-soft",49],[72,52,5,"piano-soft",49],[80,60,6,"electric-piano",80],[89,60,5,"electric-piano",67],[80,29,6,"triangle",66],[88,36,6,"triangle",55],[80,45,5,"piano-soft",49],[80,48,5,"piano-soft",49],[88,45,5,"piano-soft",49],[88,48,5,"piano-soft",49],[96,67,6,"electric-piano",80],[105,64,5,"electric-piano",67],[96,36,6,"triangle",66],[104,43,6,"triangle",55],[96,52,5,"piano-soft",49],[96,55,5,"piano-soft",49],[104,52,5,"piano-soft",49],[104,55,5,"piano-soft",49],[112,62,6,"electric-piano",80],[121,55,5,"electric-piano",67],[112,31,6,"triangle",66],[120,38,6,"triangle",55],[112,47,5,"piano-soft",49],[112,50,5,"piano-soft",49],[120,47,5,"piano-soft",49],[120,50,5,"piano-soft",49]]},
    {"name":"小さな町のお祭り","bpm":118,"length":128,"notes":[[2,76,2,"marimba",80],[5,79,3,"marimba",67],[10,84,2,"marimba",67],[14,79,2,"marimba",67],[0,36,6,"triangle",66],[8,43,6,"triangle",55],[0,64,5,"piano-soft",49],[0,67,5,"piano-soft",49],[8,64,5,"piano-soft",49],[8,67,5,"piano-soft",49],[4,27,1,"drum-snare",73],[12,27,1,"drum-snare",54],[18,71,2,"marimba",80],[21,74,3,"marimba",67],[26,79,2,"marimba",67],[30,74,2,"marimba",67],[16,31,6,"triangle",66],[24,38,6,"triangle",55],[16,59,5,"piano-soft",49],[16,62,5,"piano-soft",49],[24,59,5,"piano-soft",49],[24,62,5,"piano-soft",49],[20,27,1,"drum-snare",73],[28,27,1,"drum-snare",54],[34,72,2,"marimba",80],[37,76,3,"marimba",67],[42,81,2,"marimba",67],[46,76,2,"marimba",67],[32,33,6,"triangle",66],[40,40,6,"triangle",55],[32,60,5,"piano-soft",49],[32,64,5,"piano-soft",49],[40,60,5,"piano-soft",49],[40,64,5,"piano-soft",49],[36,27,1,"drum-snare",73],[44,27,1,"drum-snare",54],[50,81,2,"marimba",80],[53,84,3,"marimba",67],[58,89,2,"marimba",67],[62,77,2,"marimba",67],[48,41,6,"triangle",66],[56,48,6,"triangle",55],[48,69,5,"piano-soft",49],[48,72,5,"piano-soft",49],[56,69,5,"piano-soft",49],[56,72,5,"piano-soft",49],[52,27,1,"drum-snare",73],[60,27,1,"drum-snare",54],[66,76,2,"marimba",80],[69,76,3,"marimba",67],[74,84,2,"marimba",67],[78,79,2,"marimba",67],[64,36,6,"triangle",66],[72,43,6,"triangle",55],[64,64,5,"piano-soft",49],[64,67,5,"piano-soft",49],[72,64,5,"piano-soft",49],[72,67,5,"piano-soft",49],[68,27,1,"drum-snare",73],[76,27,1,"drum-snare",54],[82,71,2,"marimba",80],[85,71,3,"marimba",67],[90,79,2,"marimba",67],[94,74,2,"marimba",67],[80,31,6,"triangle",66],[88,38,6,"triangle",55],[80,59,5,"piano-soft",49],[80,62,5,"piano-soft",49],[88,59,5,"piano-soft",49],[88,62,5,"piano-soft",49],[84,27,1,"drum-snare",73],[92,27,1,"drum-snare",54],[98,72,2,"marimba",80],[101,76,3,"marimba",67],[106,81,2,"marimba",67],[110,76,2,"marimba",67],[96,33,6,"triangle",66],[104,40,6,"triangle",55],[96,60,5,"piano-soft",49],[96,64,5,"piano-soft",49],[104,60,5,"piano-soft",49],[104,64,5,"piano-soft",49],[100,27,1,"drum-snare",73],[108,27,1,"drum-snare",54],[114,81,2,"marimba",80],[117,84,3,"marimba",67],[122,89,2,"marimba",67],[126,77,2,"marimba",67],[112,41,6,"triangle",66],[120,48,6,"triangle",55],[112,69,5,"piano-soft",49],[112,72,5,"piano-soft",49],[120,69,5,"piano-soft",49],[120,72,5,"piano-soft",49],[116,27,1,"drum-snare",73],[124,27,1,"drum-snare",54]]},
    {"name":"風の街道・アップテンポ","bpm":138,"length":128,"notes":[[0,72,2,"square",80],[3,76,2,"square",67],[6,79,2,"square",67],[10,84,3,"square",67],[14,79,2,"square",67],[0,36,6,"triangle",66],[8,43,6,"triangle",55],[0,64,5,"marimba",49],[0,67,5,"marimba",49],[8,64,5,"marimba",49],[8,67,5,"marimba",49],[0,27,1,"drum-kick",73],[7,27,1,"drum-kick",54],[12,27,1,"drum-kick",54],[16,67,2,"square",80],[19,71,2,"square",67],[22,74,2,"square",67],[26,79,3,"square",67],[30,74,2,"square",67],[16,31,6,"triangle",66],[24,38,6,"triangle",55],[16,59,5,"marimba",49],[16,62,5,"marimba",49],[24,59,5,"marimba",49],[24,62,5,"marimba",49],[16,27,1,"drum-kick",73],[23,27,1,"drum-kick",54],[28,27,1,"drum-kick",54],[32,69,2,"square",80],[35,72,2,"square",67],[38,76,2,"square",67],[42,81,3,"square",67],[46,76,2,"square",67],[32,33,6,"triangle",66],[40,40,6,"triangle",55],[32,60,5,"marimba",49],[32,64,5,"marimba",49],[40,60,5,"marimba",49],[40,64,5,"marimba",49],[32,27,1,"drum-kick",73],[39,27,1,"drum-kick",54],[44,27,1,"drum-kick",54],[48,77,2,"square",80],[51,81,2,"square",67],[54,84,2,"square",67],[58,89,3,"square",67],[62,77,2,"square",67],[48,41,6,"triangle",66],[56,48,6,"triangle",55],[48,69,5,"marimba",49],[48,72,5,"marimba",49],[56,69,5,"marimba",49],[56,72,5,"marimba",49],[48,27,1,"drum-kick",73],[55,27,1,"drum-kick",54],[60,27,1,"drum-kick",54],[64,72,2,"square",80],[67,79,2,"square",67],[70,79,2,"square",67],[74,84,3,"square",67],[78,79,2,"square",67],[64,36,6,"triangle",66],[72,43,6,"triangle",55],[64,64,5,"marimba",49],[64,67,5,"marimba",49],[72,64,5,"marimba",49],[72,67,5,"marimba",49],[64,27,1,"drum-kick",73],[71,27,1,"drum-kick",54],[76,27,1,"drum-kick",54],[80,67,2,"square",80],[83,74,2,"square",67],[86,74,2,"square",67],[90,79,3,"square",67],[94,74,2,"square",67],[80,31,6,"triangle",66],[88,38,6,"triangle",55],[80,59,5,"marimba",49],[80,62,5,"marimba",49],[88,59,5,"marimba",49],[88,62,5,"marimba",49],[80,27,1,"drum-kick",73],[87,27,1,"drum-kick",54],[92,27,1,"drum-kick",54],[96,69,2,"square",80],[99,72,2,"square",67],[102,76,2,"square",67],[106,81,3,"square",67],[110,76,2,"square",67],[96,33,6,"triangle",66],[104,40,6,"triangle",55],[96,60,5,"marimba",49],[96,64,5,"marimba",49],[104,60,5,"marimba",49],[104,64,5,"marimba",49],[96,27,1,"drum-kick",73],[103,27,1,"drum-kick",54],[108,27,1,"drum-kick",54],[112,77,2,"square",80],[115,81,2,"square",67],[118,84,2,"square",67],[122,89,3,"square",67],[126,77,2,"square",67],[112,41,6,"triangle",66],[120,48,6,"triangle",55],[112,69,5,"marimba",49],[112,72,5,"marimba",49],[120,69,5,"marimba",49],[120,72,5,"marimba",49],[112,27,1,"drum-kick",73],[119,27,1,"drum-kick",54],[124,27,1,"drum-kick",54]]},
    {"name":"ネオン街・EDM","bpm":126,"length":128,"notes":[[0,76,3,"sawtooth",80],[4,76,2,"sawtooth",67],[7,81,3,"sawtooth",67],[12,72,3,"sawtooth",67],[0,33,3,"triangle",66],[4,40,3,"triangle",55],[8,33,3,"triangle",55],[12,40,3,"triangle",55],[2,60,2,"electric-piano",49],[2,64,2,"electric-piano",49],[6,60,2,"electric-piano",49],[6,64,2,"electric-piano",49],[10,60,2,"electric-piano",49],[10,64,2,"electric-piano",49],[14,60,2,"electric-piano",49],[14,64,2,"electric-piano",49],[0,27,1,"drum-kick",73],[4,27,1,"drum-kick",54],[8,27,1,"drum-kick",54],[12,27,1,"drum-kick",54],[16,72,3,"sawtooth",80],[20,72,2,"sawtooth",67],[23,77,3,"sawtooth",67],[28,69,3,"sawtooth",67],[16,29,3,"triangle",66],[20,36,3,"triangle",55],[24,29,3,"triangle",55],[28,36,3,"triangle",55],[18,57,2,"electric-piano",49],[18,60,2,"electric-piano",49],[22,57,2,"electric-piano",49],[22,60,2,"electric-piano",49],[26,57,2,"electric-piano",49],[26,60,2,"electric-piano",49],[30,57,2,"electric-piano",49],[30,60,2,"electric-piano",49],[16,27,1,"drum-kick",73],[20,27,1,"drum-kick",54],[24,27,1,"drum-kick",54],[28,27,1,"drum-kick",54],[32,79,3,"sawtooth",80],[36,79,2,"sawtooth",67],[39,84,3,"sawtooth",67],[44,76,3,"sawtooth",67],[32,36,3,"triangle",66],[36,43,3,"triangle",55],[40,36,3,"triangle",55],[44,43,3,"triangle",55],[34,64,2,"electric-piano",49],[34,67,2,"electric-piano",49],[38,64,2,"electric-piano",49],[38,67,2,"electric-piano",49],[42,64,2,"electric-piano",49],[42,67,2,"electric-piano",49],[46,64,2,"electric-piano",49],[46,67,2,"electric-piano",49],[32,27,1,"drum-kick",73],[36,27,1,"drum-kick",54],[40,27,1,"drum-kick",54],[44,27,1,"drum-kick",54],[48,74,3,"sawtooth",80],[52,74,2,"sawtooth",67],[55,79,3,"sawtooth",67],[60,67,3,"sawtooth",67],[48,31,3,"triangle",66],[52,38,3,"triangle",55],[56,31,3,"triangle",55],[60,38,3,"triangle",55],[50,59,2,"electric-piano",49],[50,62,2,"electric-piano",49],[54,59,2,"electric-piano",49],[54,62,2,"electric-piano",49],[58,59,2,"electric-piano",49],[58,62,2,"electric-piano",49],[62,59,2,"electric-piano",49],[62,62,2,"electric-piano",49],[48,27,1,"drum-kick",73],[52,27,1,"drum-kick",54],[56,27,1,"drum-kick",54],[60,27,1,"drum-kick",54],[64,76,3,"sawtooth",80],[68,72,2,"sawtooth",67],[71,81,3,"sawtooth",67],[76,72,3,"sawtooth",67],[64,33,3,"triangle",66],[68,40,3,"triangle",55],[72,33,3,"triangle",55],[76,40,3,"triangle",55],[66,60,2,"electric-piano",49],[66,64,2,"electric-piano",49],[70,60,2,"electric-piano",49],[70,64,2,"electric-piano",49],[74,60,2,"electric-piano",49],[74,64,2,"electric-piano",49],[78,60,2,"electric-piano",49],[78,64,2,"electric-piano",49],[64,27,1,"drum-kick",73],[68,27,1,"drum-kick",54],[72,27,1,"drum-kick",54],[76,27,1,"drum-kick",54],[80,72,3,"sawtooth",80],[84,69,2,"sawtooth",67],[87,77,3,"sawtooth",67],[92,69,3,"sawtooth",67],[80,29,3,"triangle",66],[84,36,3,"triangle",55],[88,29,3,"triangle",55],[92,36,3,"triangle",55],[82,57,2,"electric-piano",49],[82,60,2,"electric-piano",49],[86,57,2,"electric-piano",49],[86,60,2,"electric-piano",49],[90,57,2,"electric-piano",49],[90,60,2,"electric-piano",49],[94,57,2,"electric-piano",49],[94,60,2,"electric-piano",49],[80,27,1,"drum-kick",73],[84,27,1,"drum-kick",54],[88,27,1,"drum-kick",54],[92,27,1,"drum-kick",54],[96,79,3,"sawtooth",80],[100,79,2,"sawtooth",67],[103,84,3,"sawtooth",67],[108,76,3,"sawtooth",67],[96,36,3,"triangle",66],[100,43,3,"triangle",55],[104,36,3,"triangle",55],[108,43,3,"triangle",55],[98,64,2,"electric-piano",49],[98,67,2,"electric-piano",49],[102,64,2,"electric-piano",49],[102,67,2,"electric-piano",49],[106,64,2,"electric-piano",49],[106,67,2,"electric-piano",49],[110,64,2,"electric-piano",49],[110,67,2,"electric-piano",49],[96,27,1,"drum-kick",73],[100,27,1,"drum-kick",54],[104,27,1,"drum-kick",54],[108,27,1,"drum-kick",54],[112,74,3,"sawtooth",80],[116,74,2,"sawtooth",67],[119,79,3,"sawtooth",67],[124,67,3,"sawtooth",67],[112,31,3,"triangle",66],[116,38,3,"triangle",55],[120,31,3,"triangle",55],[124,38,3,"triangle",55],[114,59,2,"electric-piano",49],[114,62,2,"electric-piano",49],[118,59,2,"electric-piano",49],[118,62,2,"electric-piano",49],[122,59,2,"electric-piano",49],[122,62,2,"electric-piano",49],[126,59,2,"electric-piano",49],[126,62,2,"electric-piano",49],[112,27,1,"drum-kick",73],[116,27,1,"drum-kick",54],[120,27,1,"drum-kick",54],[124,27,1,"drum-kick",54]]},
    {"name":"夜のカフェ・チル","bpm":88,"length":128,"notes":[[2,77,2,"electric-piano",80],[5,81,3,"electric-piano",67],[10,86,2,"electric-piano",67],[14,81,2,"electric-piano",67],[0,38,6,"triangle",66],[8,45,6,"triangle",55],[0,65,5,"marimba",49],[0,69,5,"marimba",49],[8,65,5,"marimba",49],[8,69,5,"marimba",49],[2,27,1,"drum-hat-closed",73],[6,27,1,"drum-hat-closed",54],[10,27,1,"drum-hat-closed",54],[14,27,1,"drum-hat-closed",54],[18,71,2,"electric-piano",80],[21,74,3,"electric-piano",67],[26,79,2,"electric-piano",67],[30,74,2,"electric-piano",67],[16,31,6,"triangle",66],[24,38,6,"triangle",55],[16,59,5,"marimba",49],[16,62,5,"marimba",49],[24,59,5,"marimba",49],[24,62,5,"marimba",49],[18,27,1,"drum-hat-closed",73],[22,27,1,"drum-hat-closed",54],[26,27,1,"drum-hat-closed",54],[30,27,1,"drum-hat-closed",54],[34,76,2,"electric-piano",80],[37,79,3,"electric-piano",67],[42,84,2,"electric-piano",67],[46,79,2,"electric-piano",67],[32,36,6,"triangle",66],[40,43,6,"triangle",55],[32,64,5,"marimba",49],[32,67,5,"marimba",49],[40,64,5,"marimba",49],[40,67,5,"marimba",49],[34,27,1,"drum-hat-closed",73],[38,27,1,"drum-hat-closed",54],[42,27,1,"drum-hat-closed",54],[46,27,1,"drum-hat-closed",54],[50,72,2,"electric-piano",80],[53,76,3,"electric-piano",67],[58,81,2,"electric-piano",67],[62,69,2,"electric-piano",67],[48,33,6,"triangle",66],[56,40,6,"triangle",55],[48,60,5,"marimba",49],[48,64,5,"marimba",49],[56,60,5,"marimba",49],[56,64,5,"marimba",49],[50,27,1,"drum-hat-closed",73],[54,27,1,"drum-hat-closed",54],[58,27,1,"drum-hat-closed",54],[62,27,1,"drum-hat-closed",54],[66,77,2,"electric-piano",80],[69,77,3,"electric-piano",67],[74,86,2,"electric-piano",67],[78,81,2,"electric-piano",67],[64,38,6,"triangle",66],[72,45,6,"triangle",55],[64,65,5,"marimba",49],[64,69,5,"marimba",49],[72,65,5,"marimba",49],[72,69,5,"marimba",49],[66,27,1,"drum-hat-closed",73],[70,27,1,"drum-hat-closed",54],[74,27,1,"drum-hat-closed",54],[78,27,1,"drum-hat-closed",54],[82,71,2,"electric-piano",80],[85,71,3,"electric-piano",67],[90,79,2,"electric-piano",67],[94,74,2,"electric-piano",67],[80,31,6,"triangle",66],[88,38,6,"triangle",55],[80,59,5,"marimba",49],[80,62,5,"marimba",49],[88,59,5,"marimba",49],[88,62,5,"marimba",49],[82,27,1,"drum-hat-closed",73],[86,27,1,"drum-hat-closed",54],[90,27,1,"drum-hat-closed",54],[94,27,1,"drum-hat-closed",54],[98,76,2,"electric-piano",80],[101,79,3,"electric-piano",67],[106,84,2,"electric-piano",67],[110,79,2,"electric-piano",67],[96,36,6,"triangle",66],[104,43,6,"triangle",55],[96,64,5,"marimba",49],[96,67,5,"marimba",49],[104,64,5,"marimba",49],[104,67,5,"marimba",49],[98,27,1,"drum-hat-closed",73],[102,27,1,"drum-hat-closed",54],[106,27,1,"drum-hat-closed",54],[110,27,1,"drum-hat-closed",54],[114,72,2,"electric-piano",80],[117,76,3,"electric-piano",67],[122,81,2,"electric-piano",67],[126,69,2,"electric-piano",67],[112,33,6,"triangle",66],[120,40,6,"triangle",55],[112,60,5,"marimba",49],[112,64,5,"marimba",49],[120,60,5,"marimba",49],[120,64,5,"marimba",49],[114,27,1,"drum-hat-closed",73],[118,27,1,"drum-hat-closed",54],[122,27,1,"drum-hat-closed",54],[126,27,1,"drum-hat-closed",54]]},
    {"name":"霧の古城・ケルト風","bpm":78,"length":96,"notes":[[0,62,3,"organ",80],[3,64,2,"organ",67],[5,65,1,"organ",67],[6,69,3,"organ",67],[9,67,2,"organ",67],[0,38,11,"triangle",59],[0,57,5,"piano-soft",52],[6,57,5,"piano-soft",52],[12,60,3,"organ",80],[15,62,2,"organ",67],[17,64,1,"organ",67],[18,67,3,"organ",67],[21,65,2,"organ",67],[12,36,11,"triangle",59],[12,55,5,"piano-soft",52],[18,55,5,"piano-soft",52],[24,58,3,"organ",80],[27,60,2,"organ",67],[29,62,1,"organ",67],[30,65,3,"organ",67],[33,63,2,"organ",67],[24,34,11,"triangle",59],[24,53,5,"piano-soft",52],[30,53,5,"piano-soft",52],[36,60,3,"organ",80],[39,62,2,"organ",67],[41,64,1,"organ",67],[42,67,3,"organ",67],[45,60,2,"organ",67],[36,36,11,"triangle",59],[36,55,5,"piano-soft",52],[42,55,5,"piano-soft",52],[48,62,3,"organ",80],[51,69,2,"organ",67],[53,65,1,"organ",67],[54,69,3,"organ",67],[57,67,2,"organ",67],[48,38,11,"triangle",59],[48,57,5,"piano-soft",52],[54,57,5,"piano-soft",52],[60,60,3,"organ",80],[63,67,2,"organ",67],[65,64,1,"organ",67],[66,67,3,"organ",67],[69,65,2,"organ",67],[60,36,11,"triangle",59],[60,55,5,"piano-soft",52],[66,55,5,"piano-soft",52],[72,58,3,"organ",80],[75,60,2,"organ",67],[77,62,1,"organ",67],[78,65,3,"organ",67],[81,63,2,"organ",67],[72,34,11,"triangle",59],[72,53,5,"piano-soft",52],[78,53,5,"piano-soft",52],[84,60,3,"organ",80],[87,62,2,"organ",67],[89,64,1,"organ",67],[90,67,3,"organ",67],[93,60,2,"organ",67],[84,36,11,"triangle",59],[84,55,5,"piano-soft",52],[90,55,5,"piano-soft",52]]},
    {"name":"丘の踊り・ケルト風","bpm":108,"length":96,"notes":[[0,62,3,"marimba",80],[3,64,2,"marimba",67],[5,65,1,"marimba",67],[6,69,3,"marimba",67],[9,67,2,"marimba",67],[0,38,11,"triangle",59],[0,57,5,"electric-piano",52],[6,57,5,"electric-piano",52],[0,27,1,"drum-kick",73],[6,27,1,"drum-kick",54],[12,60,3,"marimba",80],[15,62,2,"marimba",67],[17,64,1,"marimba",67],[18,67,3,"marimba",67],[21,65,2,"marimba",67],[12,36,11,"triangle",59],[12,55,5,"electric-piano",52],[18,55,5,"electric-piano",52],[12,27,1,"drum-kick",73],[18,27,1,"drum-kick",54],[24,58,3,"marimba",80],[27,60,2,"marimba",67],[29,62,1,"marimba",67],[30,65,3,"marimba",67],[33,63,2,"marimba",67],[24,34,11,"triangle",59],[24,53,5,"electric-piano",52],[30,53,5,"electric-piano",52],[24,27,1,"drum-kick",73],[30,27,1,"drum-kick",54],[36,60,3,"marimba",80],[39,62,2,"marimba",67],[41,64,1,"marimba",67],[42,67,3,"marimba",67],[45,60,2,"marimba",67],[36,36,11,"triangle",59],[36,55,5,"electric-piano",52],[42,55,5,"electric-piano",52],[36,27,1,"drum-kick",73],[42,27,1,"drum-kick",54],[48,62,3,"marimba",80],[51,69,2,"marimba",67],[53,65,1,"marimba",67],[54,69,3,"marimba",67],[57,67,2,"marimba",67],[48,38,11,"triangle",59],[48,57,5,"electric-piano",52],[54,57,5,"electric-piano",52],[48,27,1,"drum-kick",73],[54,27,1,"drum-kick",54],[60,60,3,"marimba",80],[63,67,2,"marimba",67],[65,64,1,"marimba",67],[66,67,3,"marimba",67],[69,65,2,"marimba",67],[60,36,11,"triangle",59],[60,55,5,"electric-piano",52],[66,55,5,"electric-piano",52],[60,27,1,"drum-kick",73],[66,27,1,"drum-kick",54],[72,58,3,"marimba",80],[75,60,2,"marimba",67],[77,62,1,"marimba",67],[78,65,3,"marimba",67],[81,63,2,"marimba",67],[72,34,11,"triangle",59],[72,53,5,"electric-piano",52],[78,53,5,"electric-piano",52],[72,27,1,"drum-kick",73],[78,27,1,"drum-kick",54],[84,60,3,"marimba",80],[87,62,2,"marimba",67],[89,64,1,"marimba",67],[90,67,3,"marimba",67],[93,60,2,"marimba",67],[84,36,11,"triangle",59],[84,55,5,"electric-piano",52],[90,55,5,"electric-piano",52],[84,27,1,"drum-kick",73],[90,27,1,"drum-kick",54]]},
    {"name":"古代神殿・荘厳","bpm":72,"length":128,"notes":[[0,64,6,"organ",80],[9,60,5,"organ",67],[0,33,6,"triangle",66],[8,40,6,"triangle",55],[0,48,5,"piano-soft",49],[0,52,5,"piano-soft",49],[8,48,5,"piano-soft",49],[8,52,5,"piano-soft",49],[16,60,6,"organ",80],[25,57,5,"organ",67],[16,29,6,"triangle",66],[24,36,6,"triangle",55],[16,45,5,"piano-soft",49],[16,48,5,"piano-soft",49],[24,45,5,"piano-soft",49],[24,48,5,"piano-soft",49],[32,69,6,"organ",80],[41,65,5,"organ",67],[32,38,6,"triangle",66],[40,45,6,"triangle",55],[32,53,5,"piano-soft",49],[32,57,5,"piano-soft",49],[40,53,5,"piano-soft",49],[40,57,5,"piano-soft",49],[48,59,6,"organ",80],[57,52,5,"organ",67],[48,28,6,"triangle",66],[56,35,6,"triangle",55],[48,44,5,"piano-soft",49],[48,47,5,"piano-soft",49],[56,44,5,"piano-soft",49],[56,47,5,"piano-soft",49],[64,64,6,"organ",80],[73,64,5,"organ",67],[64,33,6,"triangle",66],[72,40,6,"triangle",55],[64,48,5,"piano-soft",49],[64,52,5,"piano-soft",49],[72,48,5,"piano-soft",49],[72,52,5,"piano-soft",49],[80,60,6,"organ",80],[89,60,5,"organ",67],[80,29,6,"triangle",66],[88,36,6,"triangle",55],[80,45,5,"piano-soft",49],[80,48,5,"piano-soft",49],[88,45,5,"piano-soft",49],[88,48,5,"piano-soft",49],[96,69,6,"organ",80],[105,65,5,"organ",67],[96,38,6,"triangle",66],[104,45,6,"triangle",55],[96,53,5,"piano-soft",49],[96,57,5,"piano-soft",49],[104,53,5,"piano-soft",49],[104,57,5,"piano-soft",49],[112,59,6,"organ",80],[121,52,5,"organ",67],[112,28,6,"triangle",66],[120,35,6,"triangle",55],[112,44,5,"piano-soft",49],[112,47,5,"piano-soft",49],[120,44,5,"piano-soft",49],[120,47,5,"piano-soft",49]]},
    {"name":"決戦の広場・戦闘","bpm":148,"length":128,"notes":[[0,69,2,"square",80],[3,72,2,"square",67],[6,76,2,"square",67],[10,81,3,"square",67],[14,76,2,"square",67],[0,33,6,"triangle",66],[8,40,6,"triangle",55],[0,60,5,"sawtooth",49],[0,64,5,"sawtooth",49],[8,60,5,"sawtooth",49],[8,64,5,"sawtooth",49],[4,27,1,"drum-snare",73],[12,27,1,"drum-snare",54],[16,65,2,"square",80],[19,69,2,"square",67],[22,72,2,"square",67],[26,77,3,"square",67],[30,72,2,"square",67],[16,29,6,"triangle",66],[24,36,6,"triangle",55],[16,57,5,"sawtooth",49],[16,60,5,"sawtooth",49],[24,57,5,"sawtooth",49],[24,60,5,"sawtooth",49],[20,27,1,"drum-snare",73],[28,27,1,"drum-snare",54],[32,74,2,"square",80],[35,77,2,"square",67],[38,81,2,"square",67],[42,86,3,"square",67],[46,81,2,"square",67],[32,38,6,"triangle",66],[40,45,6,"triangle",55],[32,65,5,"sawtooth",49],[32,69,5,"sawtooth",49],[40,65,5,"sawtooth",49],[40,69,5,"sawtooth",49],[36,27,1,"drum-snare",73],[44,27,1,"drum-snare",54],[48,64,2,"square",80],[51,67,2,"square",67],[54,71,2,"square",67],[58,76,3,"square",67],[62,64,2,"square",67],[48,28,6,"triangle",66],[56,35,6,"triangle",55],[48,55,5,"sawtooth",49],[48,59,5,"sawtooth",49],[56,55,5,"sawtooth",49],[56,59,5,"sawtooth",49],[52,27,1,"drum-snare",73],[60,27,1,"drum-snare",54],[64,69,2,"square",80],[67,76,2,"square",67],[70,76,2,"square",67],[74,81,3,"square",67],[78,76,2,"square",67],[64,33,6,"triangle",66],[72,40,6,"triangle",55],[64,60,5,"sawtooth",49],[64,64,5,"sawtooth",49],[72,60,5,"sawtooth",49],[72,64,5,"sawtooth",49],[68,27,1,"drum-snare",73],[76,27,1,"drum-snare",54],[80,65,2,"square",80],[83,72,2,"square",67],[86,72,2,"square",67],[90,77,3,"square",67],[94,72,2,"square",67],[80,29,6,"triangle",66],[88,36,6,"triangle",55],[80,57,5,"sawtooth",49],[80,60,5,"sawtooth",49],[88,57,5,"sawtooth",49],[88,60,5,"sawtooth",49],[84,27,1,"drum-snare",73],[92,27,1,"drum-snare",54],[96,74,2,"square",80],[99,77,2,"square",67],[102,81,2,"square",67],[106,86,3,"square",67],[110,81,2,"square",67],[96,38,6,"triangle",66],[104,45,6,"triangle",55],[96,65,5,"sawtooth",49],[96,69,5,"sawtooth",49],[104,65,5,"sawtooth",49],[104,69,5,"sawtooth",49],[100,27,1,"drum-snare",73],[108,27,1,"drum-snare",54],[112,64,2,"square",80],[115,67,2,"square",67],[118,71,2,"square",67],[122,76,3,"square",67],[126,64,2,"square",67],[112,28,6,"triangle",66],[120,35,6,"triangle",55],[112,55,5,"sawtooth",49],[112,59,5,"sawtooth",49],[120,55,5,"sawtooth",49],[120,59,5,"sawtooth",49],[116,27,1,"drum-snare",73],[124,27,1,"drum-snare",54]]}
  ];
  const effects = [
    [[0,2,'triangle'],[1,1,'triangle'],[2,0,'triangle']],
    [[0,1,'marimba'],[1,0,'electric-piano']],
    [[0,0,'drum-snare'],[0,2,'drum-tom-low']],
    [[0,0,'drum-hat-closed'],[1,1,'drum-snare']],
    [[0,1,'drum-tom-high'],[1,2,'marimba']],
    [[0,0,'landing']]
  ];
  function arrangeSample(style) {
    return style.notes.map(([step, pitch, duration, instrument, velocity]) => ({ step, pitch, duration, instrument, velocity }));
  }
  function isEffect(index) { return index >= sampleStyles.length; }
  const samples = settings.querySelector('#draw-music-sample');
  const sampleStatus = settings.querySelector('#draw-music-sample-status');
  const sampleInfo = settings.querySelector('#draw-music-sample-info');
  const sampleHear = settings.querySelector('#draw-music-sample-hear');
  const sampleAdd = settings.querySelector('#draw-music-sample-add');
  function updateSampleInfo() {
    const index = samples.selectedIndex;
    const effect = isEffect(index);
    const style = sampleStyles[index];
    setText(sampleInfo, effect
      ? `${effects[index - sampleStyles.length].length}音の効果音。追加後、キャンバス上で置く位置を選びます。`
      : `${style.name} · ${style.bpm} BPM · 新しい音楽ページに追加`);
    sampleAdd.querySelector('span').textContent = effect ? '置く' : '曲を追加';
    sampleAdd.setAttribute('aria-label', effect ? '選択した効果音を置く' : '選択した曲を新しいページに追加');
    sampleAdd.title = effect ? '選択した効果音を置く' : '選択した曲を新しいページに追加';
  }
  const samplePlayer = createAudioPlayer({ onStateChange(playing, starting) {
    const active = playing || starting;
    sampleHear.setAttribute('aria-pressed', String(active));
    sampleHear.querySelector('span').textContent = active ? (starting ? '再生中…' : '停止') : '試聴';
    sampleHear.setAttribute('aria-label', active ? 'サンプル試聴を停止' : '選択したサンプルを試聴');
    sampleHear.title = active ? 'サンプル試聴を停止' : '選択したサンプルを試聴';
  } });
  let stamp = null;
  let sampleBusy = false;
  scope.add(() => { void samplePlayer.dispose(); });
  scope.listen(samples, 'change', () => {
    stamp = null; samplePlayer.stop();
    updateSampleInfo();
    setText(sampleStatus, '試聴してから追加できます。');
  });
  updateSampleInfo();
  scope.listen(settings.querySelector('#draw-music-sample-hear'), 'click', async () => {
    if (!isActive() || exporting) return;
    if (samplePlayer.isPlaying || samplePlayer.isStarting) { samplePlayer.stop(); return; }
    stopSyncPreview(); player.stop();
    try {
      const index = samples.selectedIndex;
      const style = sampleStyles[index];
      let demo = createAudioSong({ tempo: style?.bpm ?? state.song.tempo, loopTicks: AUDIO_PIXEL_TICKS * (style?.length ?? 16) });
      const events = style ? arrangeSample(style) : effects[index - sampleStyles.length].map(([step, row, instrument], i) => ({
        step, pitch: AUDIO_PIXEL_PITCHES[row + 3], duration: 1, instrument, velocity: i === 0 ? 76 : 60
      }));
      const instruments = [...new Set(events.map(note => note.instrument))];
      instruments.forEach((instrument, i) => {
        demo = setAudioPixelPalette(demo, { slotId: demo.pixelPalette[i].slotId, instrument });
      });
      demo.tracks = demo.tracks.map((track, i) => ({ ...track, clips: track.clips.map(clip => ({
        ...clip, notes: events.filter(note => note.instrument === instruments[i]).map((note, number) => ({
          noteId: track.trackId + '-' + number, pitch: note.pitch, velocity: note.velocity,
          startTick: note.step * AUDIO_PIXEL_TICKS, durationTicks: note.duration * AUDIO_PIXEL_TICKS
        }))
      })) }));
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
        : addDrawMusicSample(current, arrangeSample(sampleStyles[index]), sampleStyles[index].length));
      stamp = null;
      setText(sampleStatus, '追加しました。Undoで戻せます。');
      if (isEffect(index)) say('効果音を置きました。', { voice: true });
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
