import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('creation operation navigation stays bottom-fixed across wide and landscape viewports', async () => {
  const [designSystem, creationModes, editor] = await Promise.all([
    readFile(new URL('../../css/pixieed-design-system.css', import.meta.url), 'utf8'),
    readFile(new URL('../../css/creation-modes.css', import.meta.url), 'utf8'),
    readFile(new URL('../../css/creation-editor.css', import.meta.url), 'utf8'),
  ]);

  assert.match(designSystem, /\.app-tabs\s*\{[^}]*position:\s*fixed;[^}]*bottom:\s*max\(/s);
  assert.match(designSystem, /\.app-tabs\s*\{[^}]*right:\s*50%;[^}]*transform:\s*translateX\(50%\)/s);
  assert.match(editor, /--creation-editor-bottom:\s*84px;/);
  assert.doesNotMatch(creationModes, /\.app-tabs\.app-tabs--tool-operations\s*\{[^}]*top:\s*50%/s);
  assert.doesNotMatch(creationModes, /#main\s*\{[^}]*inset-inline-end:\s*72px/s);
});
