import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createPxdProject } from '../../js/creation/pxd-codec.mjs';
import { createMemoryPxdAdapter } from '../../js/creation/pxd-store.mjs';
import { createToolProjectStore } from '../../js/creation/tool-project-store.mjs';
import { createProjectSession } from '../../js/creation/project-session.mjs';
import { forkProject } from '../../js/creation/project-catalog.mjs';

const directKey = 'pixieed:pxd:last:direct-workspace:v1';
const creationKey = 'pixieed:pxd:last:creation';
const drawKey = 'pixieed:pxd:last:draw';
const source = readFileSync(new URL('../../js/tool-direct.mjs', import.meta.url), 'utf8');
const policyStart = source.indexOf('export function shouldChooseProjectOnEntry(');
const policyEnd = source.indexOf('\nconst attributes', policyStart);
assert.ok(policyStart >= 0 && policyEnd > policyStart);
function choose(search = '', historyState = null, mode) {
  return runInNewContext(`${source.slice(policyStart, policyEnd).replace('export ', '')}\nshouldChooseProjectOnEntry(search, historyState, mode);`, {
    search: new URLSearchParams(search), historyState, mode
  });
}

test('ordinary entry always chooses a project and never reads remembered pointers', () => {
  for (const search of ['', '?workspace=1', '?mode=audio', '?mode=camera&workspace=1']) assert.equal(choose(search), true);
  const begin = source.indexOf('  async function loadRuntime() {');
  const end = source.indexOf('  async function show(', begin);
  assert.doesNotMatch(source.slice(begin, end), /localStorage\.getItem/);
  assert.match(source.slice(begin, end), /restoreLast: false/);
});

test('camera skips project selection even after a previous workspace was saved', () => {
  assert.equal(choose('', null, 'camera'), false);
  assert.equal(choose('?pxd=previous', { projectWorkspaceSelection: true }, 'camera'), false);
});

test('intentional project links are honored but reload of editor-written history starts at the library', () => {
  for (const query of ['?pxd=explicit&pxdRevision=revision-1', '?modePxd=explicit&modePxdRevision=revision-1']) {
    assert.equal(choose(query), false);
    assert.equal(choose(query, { pixieedWorkspace: true }), false);
    assert.equal(choose(query, { projectWorkspaceSelection: true }), true);
  }
  assert.equal(choose('?pxd=bad'), false, 'malformed explicit links still fail closed in workspace validation');
  for (const key of ['drawCamera', 'audioCamera', 'drawRequest', 'audioRequest', 'standalone', 'to']) assert.equal(choose(`?${key}=handoff`, { projectWorkspaceSelection: true }), false, 'intentional handoff must not be replaced with a new project choice');
});

function fixture() {
  let revision = 0;
  const store = createToolProjectStore('draw', { adapter: createMemoryPxdAdapter(), idFactory: () => `saved-${++revision}` });
  const session = () => createProjectSession({ store, capture: value => value });
  const original = createPxdProject({ projectId: 'existing', revisionId: 'initial', manifest: { title: '作品 の続き', toolProject: { tool: 'draw', schemaVersion: 1 } }, entries: [{ path: 'test.bin', bytes: new Uint8Array([1]) }] });
  return { store, session, original };
}

test('repeated explicit gallery selections save new revisions of the same work and retain earlier versions', async () => {
  const { store, session, original } = fixture();
  let saved = await store.save(original);
  const first = saved;
  for (let index = 0; index < 3; index++) {
    const selected = { projectId: saved.projectId, revisionId: saved.revisionId };
    const opened = await store.load(selected.projectId, selected.revisionId);
    const current = session();
    await current.adopt(opened, { persisted: true });
    assert.equal(current.dirty, false);
    assert.equal((await current.save()).revisionId, saved.revisionId, 'unchanged reentry writes nothing');
    current.currentProject.entries[0].bytes[0] += 1;
    current.markDirty();
    saved = await current.save();
    assert.equal(saved.projectId, original.projectId);
    assert.equal(saved.manifest.title, original.manifest.title, 'existing titles are never renamed or merged');
    assert.equal((await store.listProjects()).projects.length, 1);
  }
  assert.equal((await store.load(first.projectId, first.revisionId)).entries[0].bytes[0], 1);
  assert.equal(saved.entries[0].bytes[0], 4);
});

test('normal resume keeps stale-tab CAS protection and explicit duplication preserves both works', async () => {
  const { store, session, original } = fixture();
  const first = await store.save(original);
  const a = session(), b = session();
  await a.adopt(first, { persisted: true });
  await b.adopt(first, { persisted: true });
  a.currentProject.entries[0].bytes[0] = 2; a.markDirty();
  const latest = await a.save();
  b.currentProject.entries[0].bytes[0] = 3; b.markDirty();
  await assert.rejects(b.save(), { code: 'PXD_STORE_CONFLICT' });
  assert.equal(b.currentProject.entries[0].bytes[0], 3);
  assert.equal(b.persistedProject.revisionId, first.revisionId);
  assert.equal((await store.load(first.projectId)).revisionId, latest.revisionId);
  assert.equal((await store.listProjects()).projects.length, 1, 'a conflict must not create an automatic copy');
  await b.adopt(forkProject(b.currentProject, { projectId: 'explicit-copy', revisionId: 'copy-initial' }), { persisted: false });
  await b.save();
  assert.equal((await store.load(first.projectId)).entries[0].bytes[0], 2);
  assert.equal((await store.load('explicit-copy')).entries[0].bytes[0], 3);
  assert.equal((await store.listProjects()).projects.length, 2);
});

test('the shell lets a visible shared settings menu consume Escape before leaving work', () => {
  const handler = source.match(/document\.addEventListener\('keydown', event => \{([\s\S]*?)\n  \}, \{ signal: lifecycle.signal \}\);/)?.[1];
  assert.ok(handler);
  for (const overlay of ['dialog[open]', 'details[open]', '#creation-settings-panel:not([hidden])', null]) {
    let hidden = 0;
    const event = { key: 'Escape', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    runInNewContext(`(() => {${handler}})()`, { open: true, event, document: { querySelector: selector => overlay && selector.split(',').includes(overlay) ? {} : null }, hide: () => hidden++ });
    assert.equal(hidden, overlay ? 0 : 1, overlay || 'Escape outside panels may return to explanation');
  }
});


test('definite restore failure opens the gallery once only after the active shell is ready', () => {
  const start = source.indexOf('  function showRestoreState() {');
  const end = source.indexOf('  function own(node)', start);
  assert.ok(start >= 0 && end > start);
  const body = source.slice(start, end);
  for (const blocked of [{ coreReady: false }, { open: false }, { disposed: true }]) {
    const calls = [];
    runInNewContext(`${body}\nshowRestoreState();`, {
      runtime: { draw: { workspace: { restoreError: 'test failure', syncInputLock() {}, showProjects(value) { calls.push(value); } } } },
      disposed: false, coreReady: true, open: true, recoveryAutoOpened: false,
      recovery: {}, message: {}, status: {}, bar: { classList: { toggle() {} } }, viewport() {}, ...blocked
    });
    assert.equal(calls.length, 0, JSON.stringify(blocked));
  }
  const calls = [], recovery = {}, message = {}, status = {};
  const workspace = { restoreError: 'test failure', syncInputLock() {}, showProjects(value) { calls.push(value.pane); } };
  runInNewContext(`${body}\nshowRestoreState(); showRestoreState();`, {
    runtime: { draw: { workspace } }, disposed: false, coreReady: true, open: true, recoveryAutoOpened: false,
    recovery, message, status, bar: { classList: { toggle() {} } }, viewport() {}
  });
  assert.deepEqual(calls, ['library'], 'repeat state updates respect a prior dismissal');
  assert.equal(recovery.hidden, false);
  assert.match(message.textContent, /作品を開けませんでした/);
});


test('direct runtime revalidates a versioned editor template without losing credentials or cancellation', async () => {
  const begin = source.indexOf('  async function loadRuntime() {');
  const end = source.indexOf('  async function show(', begin);
  assert.ok(begin >= 0 && end > begin);
  const controller = new AbortController(), stop = new Error('request captured');
  let request;
  const pending = runInNewContext(`${source.slice(begin, end)}\nloadRuntime();`, {
    runtime: null, mounting: null, lifecycle: controller, setLoadingStage() {},
    fetch(url, options) { request = { url, options }; throw stop; }
  });
  await assert.rejects(pending, error => error === stop);
  assert.equal(request.url, '/draw/editor.html?rev=20261118-draw-tool-panel-1', 'the previous unversioned HTML cache cannot supply a stale stylesheet list');
  assert.equal(request.options.cache, 'no-cache', 'even the versioned template is revalidated');
  assert.equal(request.options.credentials, 'same-origin');
  assert.equal(request.options.signal, controller.signal, 'closing the editor still aborts its pending template request');
});
