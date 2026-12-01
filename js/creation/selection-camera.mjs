import { cameraPixels } from './draw-camera-core.mjs?rev=20261116-normal-release-2';

export async function openSelectionCamera({ board, draw, lifetime, onError }) {
  if (lifetime.aborted || document.querySelector('.selection-camera-dialog[open]')) return;
  const canvas = board.querySelector('#draw-canvas');
  const dialog = document.createElement('dialog');
  dialog.className = 'selection-camera-dialog';
  dialog.setAttribute('aria-label', '選択範囲の撮影');
  dialog.innerHTML = '<div class="selection-camera-guide" aria-hidden="true"></div><canvas hidden></canvas><div class="selection-camera-actions"><button type="button" aria-label="撮影" disabled>●</button><button type="button" aria-label="取消">×</button></div>';
  document.body.append(dialog);
  const preview = dialog.querySelector('canvas');
  const [capture, cancel] = dialog.querySelectorAll('button');
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let timer, stream, indices, committing = false;
  function close() {
    if (controller.signal.aborted) return;
    controller.abort();
    clearTimeout(timer);
    stream?.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    if (dialog.open) dialog.close();
    dialog.remove();
  }
  lifetime.addEventListener('abort', close, { ...options, once:true });
  cancel.onclick = close;
  dialog.addEventListener('cancel', event => { event.preventDefault(); if (!committing) close(); }, options);
  window.addEventListener('pagehide', close, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); }, options);
  try {
    dialog.showModal();
    const snapshot = await draw.cameraTarget();
    if (!dialog.open) return;
    const { bounds, cells, width, height, palette, allowedIndices, mask } = snapshot.target;
    if (!mask) throw new Error('撮影する範囲を選択してください。');
    const w = bounds.width, h = bounds.height;
    preview.width = w; preview.height = h;
    const context = preview.getContext('2d', { willReadFrequently: true });
    const offsets = Int32Array.from(cells, cell => (Math.floor(cell / width) - bounds.y) * w + cell % width - bounds.x);
    const colors = palette.map(hex => [1, 3, 5, 7].map(i => parseInt(hex.slice(i, i + 2) || 'ff', 16)));
    const pixels = context.createImageData(w, h);
    function place() {
      const r = canvas.getBoundingClientRect(), b = board.getBoundingClientRect();
      const x = r.left + bounds.x * r.width / width, y = r.top + bounds.y * r.height / height;
      const pw = w * r.width / width, ph = h * r.height / height;
      const geometry = { left:x+'px', top:y+'px', width:pw+'px', height:ph+'px',
        clipPath:'inset('+[b.top-y,x+pw-b.right,y+ph-b.bottom,b.left-x].map(v => Math.max(0,v)+'px').join(' ')+')' };
      Object.assign(preview.style, geometry);
      Object.assign(dialog.firstElementChild.style, geometry);
    }
    place();
    window.addEventListener('resize', place, options);
    window.addEventListener('scroll', place, { ...options, capture:true });
    const media = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:{ ideal:'environment' } }, audio:false });
    if (!dialog.open || lifetime.aborted) { media.getTracks().forEach(track => track.stop()); close(); return; }
    stream = media; video.srcObject = stream; await video.play();
    const rgba = new Uint8ClampedArray(offsets.length * 4);
    const render = () => {
      if (!dialog.open || committing) return;
      try {
        if (video.readyState >= 2 && video.videoWidth) {
          const scale = Math.min(video.videoWidth / w, video.videoHeight / h);
          const sw = w * scale, sh = h * scale;
          context.drawImage(video,(video.videoWidth-sw)/2,(video.videoHeight-sh)/2,sw,sh,0,0,w,h);
          const frame = context.getImageData(0,0,w,h).data;
          offsets.forEach((p,i) => rgba.set(frame.subarray(p*4,p*4+4),i*4));
          indices = cameraPixels(rgba,palette,allowedIndices);
          offsets.forEach((p,i) => pixels.data.set(colors[indices[i]],p*4));
          context.putImageData(pixels,0,0);
          preview.hidden = false; capture.disabled = false;
        }
        timer = setTimeout(render,100);
      } catch (err) { close(); onError(err); }
    };
    capture.onclick = async () => {
      if (!indices || committing) return;
      committing = true; capture.disabled = cancel.disabled = true;
      try { if (await draw.applyCamera(snapshot,indices) === false) throw new Error('撮影を適用できませんでした。'); }
      catch (err) { onError(err); }
      finally { close(); }
    };
    render();
    await new Promise(resolve => { if (!dialog.open) resolve(); else controller.signal.addEventListener('abort',resolve,{ once:true }); });
  } catch (err) {
    if (dialog.open) throw err;
  } finally { close(); }
}
