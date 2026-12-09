import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldActivateDesktopWorkspace } from '../../js/creation/draw-desktop-ui.mjs?rev=20261209-workspace-height-guard-1';

test('desktop workspace waits until its lower frame lane fits below the ad and header', () => {
  assert.equal(shouldActivateDesktopWorkspace({ width: 1440, height: 679 }), false);
  assert.equal(shouldActivateDesktopWorkspace({ width: 1440, height: 680 }), true);
  assert.equal(shouldActivateDesktopWorkspace({ width: 1440, height: 700 }), true);
});

test('desktop workspace remains limited to supported modes and direct surface state', () => {
  assert.equal(shouldActivateDesktopWorkspace({ width: 1099, height: 900 }), false);
  assert.equal(shouldActivateDesktopWorkspace({ width: 1440, height: 900, creationMode: 'camera' }), false);
  assert.equal(shouldActivateDesktopWorkspace({ width: 1440, height: 900, rootHidden: true }), false);
  assert.equal(shouldActivateDesktopWorkspace({ width: 1440, height: 900, toolResultOpen: true }), false);
});
