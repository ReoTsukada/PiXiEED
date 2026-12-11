import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { posix } from 'node:path';

const root = new URL('../../', import.meta.url);
const revisions = JSON.parse(await readFile(new URL('tests/runtime-cache-revisions.json', root), 'utf8'));
const graph = {
  'js/creation/draw-desktop-ui.mjs': ['js/creation/draw-desktop-layout.mjs', 'css/draw-desktop-ui.css'],
  'js/creation/draw-page.mjs': ['js/creation/draw-desktop-ui.mjs', 'js/creation/draw-selection-panel.mjs', 'js/creation/draw-brush-settings.mjs'],
  'js/creation/creation-runtime.mjs': ['js/creation/draw-page.mjs', 'js/creation/creation-modes.mjs'],
  'js/creation/draw-entry.mjs': ['js/creation/creation-runtime.mjs'],
  'js/tool-direct.mjs': ['js/creation/creation-runtime.mjs'],
  'js/tool-shell.mjs': ['js/tool-direct.mjs'],
  'draw/index.html': ['js/tool-shell.mjs'],
  'draw/editor.html': ['js/creation/draw-entry.mjs', 'js/creation/draw-page.mjs'],
  'audio/index.html': ['js/tool-shell.mjs'],
  'camera/index.html': ['js/tool-shell.mjs'],
};

test('Draw workspace dependencies and public entrypoints use the current cache manifest', async () => {
  for (const [owner, targets] of Object.entries(graph)) {
    const source = await readFile(new URL(owner, root), 'utf8');
    const refs = [...source.matchAll(/["'`]([^"'`\s<>]+\.(?:mjs|js|css)(?:\?[^"'`\s<>]*)?)["'`]/g)].map(match => match[1]);
    for (const target of targets) {
      const urls = refs.filter(value => {
        const path = value.split('?')[0];
        return (path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(owner), path))) === target;
      });
      assert.ok(urls.length, `${owner} references ${target}`);
      assert.ok(revisions[target], `cache manifest includes ${target}`);
      for (const value of urls) assert.equal(new URL(value, `https://local.invalid/${owner}`).searchParams.get('rev'), revisions[target], `${owner} loads current ${target}`);
    }
  }
});
