import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = await readFile(new URL('../../css/editor-control-harmony.css', import.meta.url), 'utf8');

test('file launcher matches the shared editor header button surface', () => {
  assert.match(css, /\.px-site-header \.project-bar\.px-tool-header-files > button[\s\S]*?border-radius: 10px !important;[\s\S]*?background: #26323b !important;/);
  assert.match(css, /\.project-bar\.px-tool-header-files svg[\s\S]*?color: currentColor !important;/);
});

test('music sample action uses the same square dark surface as tool controls', () => {
  assert.match(css, /#creation-music-samples-open[\s\S]*?width: 44px !important;[\s\S]*?height: 44px !important;[\s\S]*?border-radius: 11px !important;[\s\S]*?background: #151e25 !important;/);
  assert.match(css, /#creation-music-samples-open img[\s\S]*?width: 22px !important;[\s\S]*?height: 22px !important;/);
});
