import { ANIMATION_MAX_DIMENSION } from './animation-core.mjs?rev=20261116-normal-release-2';
const ACTION_CAPTIONS = Object.freeze({ confirm: '確定', cancel: '取消', paste: '貼付', back: '選択', copy: 'コピー', cut: 'カット' });
/** Selection transactions take priority over the currently used input's settings. */
export function drawSelectionActionSlots(state, mode = 'select', binding = {}, side = 'left') {
  const action = (key, label, enabled) => ({ key, label, enabled: Boolean(enabled), kind: 'action' });
  if (state.pending) return [action('confirm', '✓ 確定', !state.busy), action('cancel', '× 取消', !state.busy)];
  if (mode === 'paste' && state.hasClipboard) return [action('paste', '貼り付け', state.canPaste), action('back', '範囲へ', !state.busy)];
  if (state.bounds) return [action('copy', 'コピー', state.canCopy), action('cut', 'カット', state.canCut)];
  if (state.hasClipboard && state.selectTool) return [action('paste', '貼り付け', state.canPaste), action('back', '範囲へ', !state.busy)];
  const empty = () => ({ key: 'empty', kind: 'empty', label: '—', enabled: false });
  const prefix = side === 'right' ? '右' : '左';
  const option = (key, label, value) => ({ key, kind: 'option', side, value, label: `${prefix} ${label} ${value ? 'ON' : 'OFF'}`, enabled: !state.busy && state.canConfigure !== false });
  if (/^(rectangle|ellipse)(-fill)?$/.test(binding.tool || '')) return [option('filled', '塗り', binding.tool.endsWith('-fill')), empty()];
  if (binding.tool === 'fill') return [option('contiguous', '隣接', binding.contiguous !== false), empty()];
  return [empty(), empty()];
}

/** Two fixed contextual action slots, separate from held mouse-button inputs. */
export function mountDrawSelectionPanel({ scope, host, getState, onAction, beforeOpen, auxiliaryHost, getToolOptions = () => ({}), onToolOption = () => false }) {
  const doc = host.ownerDocument, root = doc.createElement('section');
  root.id = 'draw-selection-controls'; root.className = 'draw-selection-controls'; root.setAttribute('aria-label', '選択と貼り付け');
  root.innerHTML = `<div class="draw-selection-controls__row"><button type="button" data-selection-slot="0" hidden></button><button type="button" data-selection-slot="1" hidden></button></div><button type="button" class="draw-selection-controls__deselect" data-selection-action="deselect" aria-label="選択解除" title="選択解除" hidden><span class="draw-button-label" aria-hidden="true">解除</span></button><p data-selection-status aria-live="polite"></p>`;
  const controls = host.querySelector('.draw-controls'), right = controls.querySelector('.draw-fixed-right'); right.prepend(root);
  const fields = doc.createElement('details'); fields.id = 'draw-selection-numbers'; fields.className = 'draw-selection-numbers';
  fields.innerHTML = `<summary aria-label="選択範囲を数値調整" title="位置・大きさ・角度を数値で調整"><span class="draw-button-label" aria-hidden="true">数値調整</span></summary><label class="draw-selection-panel__ratio"><input id="draw-selection-ratio" type="checkbox" checked>幅・高さの比率を固定</label><div class="draw-selection-numbers__grid"><label>幅<input id="draw-selection-width" type="number" min="1" max="${ANIMATION_MAX_DIMENSION}" step="1"></label><label>高さ<input id="draw-selection-height" type="number" min="1" max="${ANIMATION_MAX_DIMENSION}" step="1"></label><label>角度 °<input id="draw-selection-angle" type="number" min="-3600" max="3600" step="any" data-selection-field="angle"></label><label>位置 X<input id="draw-selection-x" type="number" min="-1024" max="1024" step="any" data-selection-field="position" data-axis="x"></label><label>位置 Y<input id="draw-selection-y" type="number" min="-1024" max="1024" step="any" data-selection-field="position" data-axis="y"></label><label>中心 X<input id="draw-selection-pivot-x" type="number" min="-1024" max="1024" step="any" data-selection-field="pivot" data-axis="x"></label><label>中心 Y<input id="draw-selection-pivot-y" type="number" min="-1024" max="1024" step="any" data-selection-field="pivot" data-axis="y"></label></div><p>四隅は中心を基準に拡縮＋回転。幅・高さの個別変更は数値で。カット後の貼付取消ではカットは戻りません。</p>`;
  auxiliaryHost.append(fields);
  let mode = 'select', wasPending = false;
  const buttons = [...root.querySelectorAll('[data-selection-slot]')], held = new Map();
  const captions = buttons.map(button => { const caption = doc.createElement('span'); caption.setAttribute('aria-hidden', 'true'); button.append(caption); return caption; });
  function sync() {
    const activeBefore = doc.activeElement;
    const s = getState();
    if (wasPending && !s.pending) mode = s.hasClipboard ? 'paste' : 'select';
    if (mode !== 'tool' && !s.bounds && s.hasClipboard && !s.selectTool) mode = 'paste';
    wasPending = s.pending;
    const options = getToolOptions();
    const actions = drawSelectionActionSlots(s, mode, options.binding, options.side);
    root.dataset.hasSelection = String(Boolean(s.bounds));
    fields.hidden = Boolean(doc.body.classList.contains('draw-desktop-active') && !s.bounds);
    if (fields.hidden && fields.open) fields.open = false;
    root.dataset.pending = String(s.pending); root.dataset.mode = s.pending ? 'pending' : actions[0].kind === 'action' ? mode : 'settings'; root.dataset.active = String(Boolean(s.selectTool || s.bounds || s.pending));
    buttons.forEach((button, i) => {
      const { key: action, label, enabled, kind, side, value } = actions[i]; button.dataset.selectionAction = action;
      button.dataset.slotKind = kind; button.dataset.inputSide = side || '';
      button.hidden = kind === 'empty';
      if (kind === 'option') button.setAttribute('aria-pressed', String(value)); else button.removeAttribute('aria-pressed');
      button.setAttribute('aria-label', kind === 'empty' ? 'この道具の追加設定はありません' : label);
      button.title = action === 'contiguous' ? (value ? '隣接する同じ色だけを塗る' : '離れた同じ色もすべて塗る') : kind === 'option' ? '図形の塗りを切り替える' : label;
      // Keep the caption node stable: replacing pressed content can lose WebKit clicks.
      const caption = captions[i], shortLabel = kind === 'action' ? ACTION_CAPTIONS[action] || label : label;
      const captionClass = kind === 'action' ? 'draw-button-label' : 'draw-selection-option-label';
      if (caption.className !== captionClass) caption.className = captionClass;
      if (caption.textContent !== shortLabel) caption.textContent = shortLabel;
      button.disabled = !enabled;
    });
    deselectButton.hidden = !s.bounds || s.pending;
    deselectButton.disabled = Boolean(s.busy || s.pending);
    if (activeBefore && activeBefore !== doc.body && activeBefore.hidden && (root.contains(activeBefore) || deselectButton.contains(activeBefore))) {
      doc.querySelector('#draw-canvas')?.focus({ preventScroll: true });
    }
    root.querySelector('p').textContent = s.error || (s.pending ? '✓で確定。選択ツールで外をタップすると確定・解除。取消は× / Esc。' : s.bounds ? '選択内に描画できます。選択ツールで外タップは解除、Shiftで追加、Ctrl / ⌘で減算。' : s.hasClipboard ? '貼付で前のコピーを使えます。範囲へで新しい範囲を選べます。' : s.colorMode ? '画素をタップすると、このレイヤーの同じ色をすべて選びます。' : '選択ツールで範囲を囲んでください。');
    const bounds = s.bounds;
    for (const input of fields.querySelectorAll('input[type="number"]')) {
      const field = input.dataset.selectionField, axis = input.dataset.axis;
      const value = !bounds ? '' : field === 'pivot' ? bounds.pivot[axis] : field === 'position' ? bounds[axis] : field === 'angle' ? bounds.angle : bounds[input.id.endsWith('width') ? 'width' : 'height'];
      if (doc.activeElement !== input) input.value = typeof value === 'number' ? String(Math.round(value * 1000) / 1000) : value;
      input.disabled = !s.canTransform || s.busy;
    }
  }
  scope.listen(root, 'pointerdown', event => {
    const button = event.target.closest('button'); if (!button || button.disabled) return;
    held.set(event.pointerId, { button, action: button.dataset.selectionAction, phase: root.dataset.mode, side: button.dataset.inputSide, value: button.getAttribute('aria-pressed') });
  });
  scope.listen(root, 'pointercancel', event => { held.delete(event.pointerId); sync(); });
  scope.listen(root, 'click', event => {
    const button = event.target.closest('button'); if (!button || button.disabled) return;
    const record = held.get(event.pointerId); held.clear();
    if (record && (record.button !== button || record.action !== button.dataset.selectionAction || record.phase !== root.dataset.mode || record.side !== button.dataset.inputSide || record.value !== button.getAttribute('aria-pressed'))) return;
    const action = record?.action || button.dataset.selectionAction;
    if (button.dataset.slotKind === 'option') onToolOption(action, button.dataset.inputSide, button.getAttribute('aria-pressed') !== 'true');
    else if (action === 'back') { mode = 'select'; onAction('back'); }
    else if (onAction(action) && ['copy', 'cut'].includes(action)) mode = 'paste';
    sync();
  });
  const deselectButton = root.querySelector('[data-selection-action="deselect"]');
  scope.listen(deselectButton, 'click', () => { held.clear(); onAction('deselect'); sync(); });
  for (const input of fields.querySelectorAll('input[type="number"]')) scope.listen(input, 'change', () => {
    if (input.value && input.reportValidity()) onAction(input.dataset.selectionField || 'resize', { axis: input.dataset.axis || (input.id.endsWith('width') ? 'width' : 'height'), value: Number(input.value), fixedRatio: fields.querySelector('#draw-selection-ratio').checked });
    sync();
  });
  scope.add(() => { fields.remove(); right.remove(); });
  return { sync, deselectButton, hide() { fields.open = false; }, get fixedRatio() { return fields.querySelector('#draw-selection-ratio').checked; },
    contains(target) { return root.contains(target) || fields.contains(target) || deselectButton.contains(target); },
    setMode(next) { mode = next; sync(); }, focus() { if (doc.body.classList.contains('draw-desktop-active') && !getState().bounds) { doc.querySelector('#draw-canvas')?.focus({ preventScroll: true }); return false; } beforeOpen(); fields.hidden = false; fields.open = true; fields.querySelector('input[type="number"]')?.focus({ preventScroll: true }); return true; } };
}
