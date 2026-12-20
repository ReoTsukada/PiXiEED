// Check detached edits before history or persistence sees them.
const localEdits = new Set(['region.edit','pixel.set','pixels.set','raster.paint','stroke','shape','spray','fill','cel.clear','selection.transform','color.adjust','text.draw']);
export function checkMaskedTarget(op, frameId, layerId) {
  if (op.type === 'palette.add') return;
  if (!localEdits.has(op.type) || !['$active', frameId].includes(op.frameId) ||
      !['$active', layerId].includes(op.layerId) || (op.type === 'color.adjust' && op.scope !== 'cel')) {
    throw Error('選択中は現在のコマとレイヤーの選択範囲内だけ編集できます。');
  }
}

export function checkMaskedPixels(mask, before, after) {
  if (mask.length !== before.length || mask.length !== after.length) throw Error('選択範囲のサイズが変わりました。');
  for (let i=0; i<mask.length; i++) {
    if (!mask[i] && before[i] !== after[i]) throw Error('選択範囲外への変更を拒否しました。');
  }
}
