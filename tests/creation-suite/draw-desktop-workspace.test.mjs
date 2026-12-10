import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldActivateDesktopWorkspace } from '../../js/creation/draw-desktop-ui.mjs?rev=20261210-draw-responsive-workspace-1';
import { resolveDrawDesktopLayout } from '../../js/creation/draw-desktop-layout.mjs';

test('desktop workspace follows the available editor box across width and height breakpoints', () => {
  for (const [width, height] of [[820, 280], [1024, 380], [1280, 480], [1440, 900]]) {
    assert.equal(shouldActivateDesktopWorkspace({ width, height }), true, `${width}×${height}`);
  }
  for (const [width, height] of [[819, 900], [1440, 279], [700, 260]]) {
    assert.equal(shouldActivateDesktopWorkspace({ width, height }), false, `${width}×${height}`);
  }
});

test('desktop workspace remains limited to supported modes and direct surface state', () => {
  assert.equal(shouldActivateDesktopWorkspace({ width: 1440, height: 900, creationMode: 'camera' }), false);
  assert.equal(shouldActivateDesktopWorkspace({ width: 1440, height: 900, rootHidden: true }), false);
  assert.equal(shouldActivateDesktopWorkspace({ width: 1440, height: 900, toolResultOpen: true }), false);
});

test('resizing the left rail never consumes the minimum canvas width at desktop sizes', () => {
  for (const width of [820, 900, 1024, 1280, 1920]) {
    for (const leftWidth of [62, 224, 440]) {
      const layout = resolveDrawDesktopLayout({ leftWidth, rightWidth: 520 }, { width, height: 480 });
      assert.ok(layout.stageWidth >= 320, `${width}px viewport with ${leftWidth}px left rail`);
      assert.ok(layout.leftWidth >= 62);
      assert.ok(layout.rightWidth >= 68);
      assert.ok(layout.leftWidth + layout.rightWidth + layout.stageWidth + 20 <= width);
    }
  }
});
