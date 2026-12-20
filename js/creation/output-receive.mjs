import { navigateOutputEntry } from './output-entry-context.mjs?rev=20261111-output-offerwall-1';
/** Receive staged editor files without sending private IDs or media to analytics. */
import { readToolOutput } from './output-handoff.mjs?rev=20261111-output-offerwall-1';
import { readOutputFile } from './output-router.mjs?rev=20261111-output-offerwall-1';
import { loadConversionFile } from './conversion-service.mjs?rev=20261117-normal-apply-1';
import { validateTimeline } from './conversion-timeline.mjs?rev=20261117-normal-apply-1';
import { mountConversionPage } from './conversion-page.mjs?rev=phase11-1';
const UUID = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
export function receivedOutputDimensions(metadata = {}, fallback = {}) {
  const baseWidth = Number(metadata.width), baseHeight = Number(metadata.height);
  const scale = Number(metadata.defaultScale);
  const width = Number(metadata.outputWidth) || (baseWidth > 0 && scale > 0 ? baseWidth * scale : Number(fallback.width));
  const height = Number(metadata.outputHeight) || (baseHeight > 0 && scale > 0 ? baseHeight * scale : Number(fallback.height));
  return Number.isSafeInteger(width) && Number.isSafeInteger(height) && width > 0 && height > 0 && width <= 4096 && height <= 4096
    ? { width, height } : { width: Number(fallback.width) || 0, height: Number(fallback.height) || 0 };
}
export function sharedOutputRequest(search) {
  const query = new URLSearchParams(search);
  if (query.has('id') && query.has('file')) throw new Error('出力の指定が重複しています。');
  const key = query.has('id') ? 'id' : query.has('file') ? 'file' : null;
  if (!key) return null;
  const values = query.getAll(key);
  if (values.length !== 1 || !UUID.test(values[0])) throw new Error('出力を特定できません。制作画面からもう一度書き出してください。');
  return { key, id: values[0], advanced: query.get('view') === 'advanced' };
}
export function needsDetailedOutput(record) {
  return record.mediaSources?.some(s=>s.id?.startsWith('sprite-')) || record.materialInputState === 'empty' || record.materialInputState === 'present'
    || record.metadata?.previewOnly === true || record.outputs?.length > 1
    || record.mime?.startsWith('video/') || (record.mediaSources || []).length > 1
    || (record.mediaSources || []).some(item => ['audio-song', 'audio-video', 'video-source'].includes(item.kind));
}
function addStyles(doc) {
  if (doc.querySelector('link[data-conversion-style]')) return;
  const css = doc.createElement('link'); css.rel = 'stylesheet'; css.href = '/css/conversion-simple.css?rev=20261028-motion-1'; css.dataset.conversionStyle = ''; doc.head.append(css);
}
function addOriginControls(record, doc, win, request) {
  const main = doc.getElementById('main'), back = main.querySelector('[data-conversion-return]');
  if (back) { back.href = record.returnUrl; back.textContent = '編集に戻る'; }
  const details = doc.createElement('details'); details.className = 'convert-support';
  const summary = doc.createElement('summary'); summary.textContent = '元の作品ファイルを保持しています';
  const description = doc.createElement('p'); description.textContent = 'そのまま保存すると元のファイルの内容を保てます。別形式への変換では、再編集情報やメタデータを保持できない場合があります。';
  const link = doc.createElement('a'), url = win.URL.createObjectURL(record.sourceBlob || record.blob);
  link.href = url; link.download = record.sourceFilename || record.filename; link.textContent = '元の作品ファイルを保存';
  details.append(summary, description, link); main.append(details);
  win.addEventListener('pagehide', () => win.URL.revokeObjectURL(url), { once: true });
  const advanced = main.querySelector('[data-advanced]');
  if (advanced && request.key === 'id') {
    advanced.href = `/output/work/?id=${encodeURIComponent(request.id)}&view=advanced`;
    advanced.addEventListener('click', event => {
      event.preventDefault();
      navigateOutputEntry(advanced.href, win);
    });
  }
}
function renderFile(record, doc, win) {
  const main = doc.getElementById('main'); main.replaceChildren(); main.className = 'conversion-main'; doc.body.classList.add('simple-conversion-page');
  const top = doc.createElement('div');
  const back = doc.createElement('a'); back.href = record.returnUrl; back.textContent = '編集に戻る'; back.dataset.conversionReturn = ''; back.hidden = true; top.append(back);
  const heading = doc.createElement('h2'); heading.textContent = '元のファイルを保存';
  const name = doc.createElement('p'); name.textContent = record.filename;
  const note = doc.createElement('p'); note.textContent = '元の内容を変更せずに保存します。';
  const url = win.URL.createObjectURL(record.blob), save = doc.createElement('a'); save.className = 'convert-primary'; save.href = url; save.download = record.filename; save.textContent = 'ファイルを保存 ↓';
  main.append(top, heading, name, note, save);
  if (record.blob.type.startsWith('video/') || record.blob.type.startsWith('audio/')) {
    const preview = doc.createElement(record.blob.type.startsWith('video/') ? 'video' : 'audio'); preview.controls = true; preview.preload = 'metadata'; preview.src = url; preview.style.maxWidth = '100%'; if ('playsInline' in preview) preview.playsInline = true; main.insertBefore(preview, note);
  }
  win.addEventListener('pagehide', () => win.URL.revokeObjectURL(url), { once: true });
}
export async function mountSharedOutput(request, doc = document, win = window) {
  const record = request.key === 'id' ? await readToolOutput(request.id) : await readOutputFile(request.id);
  if (request.key === 'id' && (request.advanced || needsDetailedOutput(record))) {
    const { outputPageReady } = await import('./output-page.mjs?rev=phase11-1');
    await outputPageReady;
    return 'detailed';
  }
  addStyles(doc);
  const frames = record.mediaSources?.[0]?.mediaSource?.frames || record.mediaSources?.[0]?.frames || record.mediaSource?.frames;
  let source;
  try {
    if (frames?.length) {
      validateTimeline(frames);
      source = { kind: 'image', frames, name: record.filename, inputFormat: record.extension, totalPlays: record.mediaSettings?.totalPlays ?? record.mediaSource?.totalPlays ?? 1 };
    } else source = await loadConversionFile(new File([record.blob], record.filename, { type: record.blob.type }));
  } catch {
    renderFile(record, doc, win);
    return 'original';
  }
  try { if (/^\/draw\//.test(new URL(record.returnUrl, win.location.origin).pathname) && source.kind === 'image') source.pixelArt = true; } catch {}
  const originalDimensions = receivedOutputDimensions(record.metadata, { width: source.frames?.[0]?.width, height: source.frames?.[0]?.height });
  const main = doc.getElementById('main');
  let editorHandoff = false;
  try { editorHandoff = /^\/(?:draw|audio|camera)\//.test(new URL(record.returnUrl, win.location.origin).pathname); } catch {}
  if (main) main.dataset.editorHandoff = String(editorHandoff);
  const ui = mountConversionPage(doc, win);
  ui.setSource(source, { playbackRate: record.mediaSettings?.playbackRate, format: record.extension, ...originalDimensions });
  ui.offerOriginal(record.blob, record.filename);
  addOriginControls(record, doc, win, request);
  return 'conversion';
}
