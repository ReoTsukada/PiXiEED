import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = await readFile(new URL('../../css/editor-control-harmony.css', import.meta.url), 'utf8');

test('file launcher matches the shared editor header button surface', () => {
  assert.match(css, /\.creation-navigation-files #creation-file-open[\s\S]*?width: 44px !important;[\s\S]*?height: 44px !important;[\s\S]*?border-radius: 10px !important;[\s\S]*?background: #26323b !important;/);
  assert.match(css, /#creation-file-open \.px-nav-icon img[\s\S]*?width: 22px !important;[\s\S]*?filter: brightness\(0\) invert\(1\) !important;/);
});

test('music sample action uses the same square dark surface as tool controls', () => {
  assert.match(css, /#creation-music-samples-open[\s\S]*?width: 44px !important;[\s\S]*?height: 44px !important;[\s\S]*?border-radius: 11px !important;[\s\S]*?background: #151e25 !important;/);
  assert.match(css, /#creation-music-samples-open img[\s\S]*?width: 22px !important;[\s\S]*?height: 22px !important;/);
});
