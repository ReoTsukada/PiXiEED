import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {posix} from 'node:path';

const read=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
test('every Draw AI entry path invalidates the previous cached module chain',async()=>{
  const revisions=JSON.parse(await read('tests/runtime-cache-revisions.json'));
  const edges=[
    ['draw/editor.html','js/creation/draw-entry.mjs'],
    ['js/creation/draw-entry.mjs','js/creation/creation-runtime.mjs'],
    ['js/creation/creation-runtime.mjs','js/creation/draw-live-session-panel.mjs'],
    ['js/creation/draw-live-session-panel.mjs','js/creation/draw-assistant.mjs'],
    ['js/creation/draw-assistant.mjs','js/creation/draw-ai-agent.mjs'],
    ['draw/index.html','js/tool-shell.mjs'],
    ['js/tool-shell.mjs','js/tool-direct.mjs'],
    ['js/tool-direct.mjs','js/creation/creation-runtime.mjs'],
  ];
  for(const [owner,target] of edges){
    const source=await read(owner),name=posix.basename(target);
    const refs=source.split(name+'?rev=').slice(1).map(s=>s.split(/[^a-zA-Z0-9-]/)[0]);
    assert.ok(refs.length,owner+' must reference '+target);
    assert.ok(refs.every(revision=>revision===revisions[target]),owner+' must use the canonical revision');
    assert.notEqual(revisions[target],'20261215-agent-2',target+' must bypass the old cache');
  }
});
