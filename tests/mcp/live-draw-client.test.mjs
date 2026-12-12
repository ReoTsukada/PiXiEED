import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrawLiveSession } from '../../js/creation/draw-live-session.mjs';
const tick = () => new Promise(resolve => setImmediate(resolve));
const defer = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function rig(extra = {}) {
  const timers = new Map(); let id = 0, time = 1000, count = 0;
  const binding = { projectId: 'test-project', openEpoch: 1 };
  const calls = [], views = [], queue = [], acknowledgements = [];
  const draw = { workspace: { ready: Promise.resolve(), save: async () => {} }, getAgentState: () => ({ projectBinding: { ...binding }, revision: 1, busy: false }), executeAgentOperation: async () => { count++; return { changed: true }; }, ...extra.draw };
  const fetchImpl = async (url, options) => {
    calls.push({ url, ...options });
    if (extra.fetch) { const value = await extra.fetch(url, options); if (value) return value; }
    if (options.method === 'DELETE') return Response.json({ revoked: true });
    if (url.endsWith('/draw-usage')) return Response.json({ dailyLimit: 40, dailyUsed: 3, dailyRemaining: 37, resetsAt: 86401000, serverNow: time, sessionDurationMs: 300000 });
    if (url.endsWith('/draw-sessions') || url.endsWith('/draw-store-sessions')) return Response.json({ sessionId: 'session', browserToken: 'browser-secret', pairingCode: 'code', expiresAt: 11000 });
    if (url.endsWith('/result')) { acknowledgements.push(JSON.parse(options.body)); return Response.json({ accepted: true }); }
    return Response.json({ connected: true, commands: queue.splice(0), expiresAt: 11000 });
  };
  const client = createDrawLiveSession({ draw, endpoint: 'http://localhost:4290/mcp', onChange: v => views.push(v), fetchImpl, now: () => time,
    schedule: (fn, ms) => { timers.set(++id, { fn, ms }); return id; }, cancel: id => timers.delete(id) });
  return { client, calls, views, queue, binding, draw, acknowledgements, timers, get count() { return count; }, setTime: value => { time = value; }, async runPoll() { const row = [...timers].find(([,x]) => x.ms === 500); if (row) { timers.delete(row[0]); row[1].fn(); await tick(); } } };
}
const command = binding => ({ commandId: 'cmd', requestId: 'request', deadlineAt: 10000, kind: 'operation', expectedRevision: 1, projectBinding: binding, operation: { type: 'undo' } });
test('explicit stop during workspace readiness cannot later save or create a session', async () => {
  const ready = defer(); let saves = 0;
  const r = rig({ draw: { workspace: { ready: ready.promise, save: async () => { saves++; } } } });
  const started = r.client.start(); await r.client.stop(); ready.resolve(); await started;
  assert.equal(r.client.getState().phase, 'idle'); assert.equal(saves, 0); assert.equal(r.calls.length, 0);
});
test('OAuth mode creates a store session with only the selected project binding and keeps chat instructions code-free', async () => {
  const r = rig({ draw: { getAgentState: () => ({ projectBinding: { projectId: 'test-project', openEpoch: 1 }, revision: 1, busy: false, projectName: 'not an agent-state field' }) } });
  await r.client.start({ mode: 'oauth' });
  await tick();
  const create = r.calls.find(call => call.method === 'POST' && call.url.endsWith('/draw-store-sessions'));
  assert.ok(create, 'OAuth mode should use the store session endpoint');
  assert.deepEqual(JSON.parse(create.body), { projectBinding: { projectId: 'test-project', openEpoch: 1 } });
  const waiting = r.views.find(state => state.phase === 'waiting' && state.mode === 'oauth');
  assert.ok(waiting); assert.equal(waiting.pairingCode, 'code');
  assert.match(waiting.message, /接続許可画面/);
  assert.match(waiting.message, /チャット本文には貼りません/);
  assert.doesNotMatch(waiting.message, /code|secret/i);
  await r.client.stop();
});
test('default start remains the legacy session flow', async () => {
  const r = rig();
  await r.client.start();
  assert.ok(r.calls.some(call => call.method === 'POST' && call.url.endsWith('/draw-sessions')));
  assert.equal(r.calls.some(call => call.url.endsWith('/draw-store-sessions')), false);
  await r.client.stop();
});
test('stop while obsolete revoke hangs does not resurrect a connection', async () => {
  const deletion = defer(); const r = rig({ fetch: (url, opts) => opts.method === 'DELETE' ? deletion.promise : null });
  await r.client.start(); await tick(); const restart = r.client.start(); const stopped = r.client.stop();
  deletion.resolve(Response.json({ revoked: true })); await Promise.all([restart, stopped]); await tick();
  assert.equal(r.client.getState().phase, 'idle');
});
test('lost result acknowledgement is retried without a second edit', async () => {
  let failed = false;
  const r = rig({ fetch: (url) => { if (url.endsWith('/result') && !failed) { failed = true; throw new TypeError('network'); } } });
  r.queue.push(command(r.binding)); await r.client.start(); await tick(); assert.equal(r.count, 1);
  await r.runPoll(); assert.equal(r.count, 1); assert.equal(r.acknowledgements.length, 1);
  await r.client.stop();
});
test('completed operation with unavailable snapshot reports unknown, never not_applied', async () => {
  let applied = false; const r = rig(); const normal = r.draw.getAgentState;
  r.draw.getAgentState = () => { if (applied) throw new Error('snapshot failure'); return normal(); };
  r.draw.executeAgentOperation = async () => { applied = true; return { changed: true }; };
  r.queue.push(command(r.binding)); await r.client.start(); await tick();
  assert.equal(r.acknowledgements[0].status, 'unknown'); await r.client.stop();
});
test('independent deadline clears credentials and connected view while polling hangs', async () => {
  const pending = defer(); const r = rig({ fetch: url => url.endsWith('/commands') ? pending.promise : null });
  await r.client.start(); const expiry = [...r.timers.values()].find(x => x.ms === 10000);
  assert.ok(expiry); r.setTime(11001); expiry.fn(); await tick();
  assert.equal(r.client.getState().phase, 'idle'); assert.equal(r.client.getState().pairingCode, '');
  pending.resolve(Response.json({ connected: true, commands: [] })); await tick(); assert.equal(r.client.getState().phase, 'idle');
});
test('same-project reopen stops before delivered commands execute', async () => {
  const r = rig(); await r.client.start(); await tick(); r.binding.openEpoch = 2;
  r.queue.push(command({ projectId: 'test-project', openEpoch: 1 }));
  await r.runPoll();
  assert.equal(r.client.getState().phase, 'idle'); assert.equal(r.count, 0);
  assert.equal(r.acknowledgements.length, 0);
});

test('expired commands never reach the adapter', async () => {
  const r = rig(); r.queue.push({ ...command(r.binding), deadlineAt: 999 });
  await r.client.start(); await tick(); assert.equal(r.count, 0);
  assert.equal(r.acknowledgements[0].status, 'not_applied'); await r.client.stop();
});
test('admission rate limit is shown clearly and does not retry automatically', async () => {
  let attempts = 0;
  const r = rig({ fetch: (url, opts) => {
    if (url.endsWith('/draw-sessions') && opts.method === 'POST') {
      attempts += 1;
      return Response.json({ code: 'DRAW_ADMISSION_LIMIT', retryAfterSeconds: 600 }, { status: 429 });
    }
    return null;
  }});
  await assert.rejects(r.client.start(), /接続回数の上限/);
  assert.equal(r.client.getState().phase, 'error');
  assert.match(r.client.getState().message, /約600秒後/);
  await tick();
  assert.equal(attempts, 1);
});

test('agent disconnect stops an already connected browser session', async () => {
  let connected = true; const r = rig({ fetch: url => url.endsWith('/commands') ? Response.json({ connected, commands: [] }) : null });
  await r.client.start(); await tick(); assert.equal(r.client.getState().phase, 'connected');
  connected = false; await r.runPoll(); assert.equal(r.client.getState().phase, 'idle');
});

test('routine connection checks omit pixels and forward one compact batch unchanged', async () => {
  const r = rig(); const reads = []; let received;
  const read = r.draw.getAgentState;
  r.draw.getAgentState = options => { reads.push(options); return read(); };
  r.draw.executeAgentOperation = async envelope => { received = envelope; return { changed: true, results: [{changed:true}] }; };
  const batch = { type:'batch', operations:[{type:'layer.add',name:'Test'}], save:true };
  r.queue.push({...command(r.binding),operation:batch,responseMode:'summary'});
  await r.client.start(); await tick();
  assert.deepEqual(received.operation,batch);
  assert.equal(received.responseMode,'summary');
  assert.ok(reads.length > 0 && reads.every(options=>options?.includePixels === false));
  assert.equal(r.acknowledgements.length,1);
  await r.client.stop();
});

test('usage refresh coalesces concurrent reads and publishes a timestamped snapshot without credentials', async () => {
  const response = defer(); let reads = 0;
  const r = rig({ fetch: url => { if (url.endsWith('/draw-usage')) { reads++; return response.promise; } } });
  const a = r.client.refreshUsage(); const b = r.client.refreshUsage({ force: true });
  assert.equal(reads, 1);
  response.resolve(Response.json({ dailyLimit: 40, dailyUsed: 4, dailyRemaining: 36, resetsAt: 90000, serverNow: 1200, sessionDurationMs: 300000 }));
  const [first, second] = await Promise.all([a, b]);
  assert.deepEqual(first, second);
  assert.equal(r.client.getState().usageStatus, 'ready');
  assert.equal(first.receivedAt, 1000); assert.equal(first.clockOffsetMs, 200);
  assert.equal(r.client.getState().sessionDurationMs, 300000);
  assert.equal('browserToken' in r.client.getState(), false);
});

test('usage refresh caches for 30 seconds and does not poll periodically', async () => {
  const r = rig();
  await r.client.refreshUsage();
  let reads = r.calls.filter(call => call.url.endsWith('/draw-usage')).length;
  r.setTime(20000); await r.client.refreshUsage();
  assert.equal(r.calls.filter(call => call.url.endsWith('/draw-usage')).length, reads);
  r.setTime(31001); await r.client.refreshUsage();
  reads = r.calls.filter(call => call.url.endsWith('/draw-usage')).length;
  await r.runPoll(); await tick();
  assert.equal(r.calls.filter(call => call.url.endsWith('/draw-usage')).length, reads);
});

test('successful session creation forces one usage refresh', async () => {
  const r = rig();
  await r.client.start(); await tick();
  assert.equal(r.calls.filter(call => call.url.endsWith('/draw-usage')).length, 1);
  assert.equal(r.client.getState().usageStatus, 'ready');
  await r.client.stop();
});

test('usage failures clear unavailable values rather than inventing quota', async () => {
  const r = rig({ fetch: url => url.endsWith('/draw-usage') ? Response.json({ connected: true }) : null });
  assert.equal(await r.client.refreshUsage(), null);
  const state = r.client.getState();
  assert.equal(state.usage, null); assert.equal(state.usageStatus, 'error');
  assert.match(state.usageMessage, /取得できません/);
});

test('stale usage response cannot publish after stop starts a new generation', async () => {
  const pending = defer(); const r = rig({ fetch: url => url.endsWith('/draw-usage') ? pending.promise : null });
  const refresh = r.client.refreshUsage(); await r.client.stop();
  pending.resolve(Response.json({ dailyLimit: 40, dailyUsed: 0, dailyRemaining: 40, resetsAt: 90000, serverNow: 1000, sessionDurationMs: 300000 }));
  await refresh;
  assert.equal(r.client.getState().usage, null); assert.equal(r.client.getState().usageStatus, 'idle');
});

test('usage timeout clears the hung request and permits a fresh retry', async () => {
  const pending = defer(); let reads = 0;
  const r = rig({ fetch: url => {
    if (url.endsWith('/draw-usage')) { reads++; return reads === 1 ? pending.promise : null; }
  }});
  const first = r.client.refreshUsage();
  const timeout = [...r.timers].find(([, timer]) => timer.ms === 10_000);
  assert.ok(timeout); timeout[1].fn(); await tick();
  assert.equal(r.client.getState().usageStatus, 'error');
  assert.equal(r.client.getState().usage, null);
  await r.client.refreshUsage({ force: true });
  assert.equal(reads, 2); assert.equal(r.client.getState().usageStatus, 'ready');
  pending.resolve(Response.json({ dailyLimit: 40, dailyUsed: 39, dailyRemaining: 1, resetsAt: 90000, serverNow: 1000, sessionDurationMs: 300000 }));
  await first;
  assert.equal(r.client.getState().usage.dailyUsed, 3, 'timed-out response must not overwrite the retry');
});

test('admission 429 triggers one forced usage refresh without another session creation', async () => {
  let creates = 0, reads = 0;
  const r = rig({ fetch: (url, opts) => {
    if (url.endsWith('/draw-sessions') && opts.method === 'POST') { creates++; return Response.json({ code: 'DRAW_ADMISSION_LIMIT' }, { status: 429 }); }
    if (url.endsWith('/draw-usage')) { reads++; return null; }
    return null;
  }});
  await assert.rejects(r.client.start()); await r.client.refreshUsage({ force: true }); await tick();
  assert.equal(creates, 1); assert.equal(reads, 1);
  assert.equal(r.client.getState().usageStatus, 'ready');
});

test('paused OAuth resumes once without a second code and never follows a different open epoch',async()=>{
  const r=rig({fetch:async(url,options)=>{
    if(url.includes('/commands'))return Response.json({connected:true,commands:[],expiresAt:100000,paused:options.method==='GET',idleAt:options.method==='GET'?1000:50000});
  }});
  await r.client.start({mode:'oauth'});await tick();
  assert.equal(r.client.getState().paused,true);
  r.setTime(12000);
  r.client.resume();r.client.resume();await tick();
  assert.equal(r.client.getState().paused,false);
  assert.equal(r.calls.filter(c=>c.url.endsWith('?resume=1')).length,1);
  await r.runPoll();
  r.binding.openEpoch++;
  r.client.resume();await tick();
  assert.equal(r.client.getState().phase,'idle');
  assert.equal(r.calls.filter(c=>c.url.endsWith('?resume=1')).length,1);
  assert.equal(r.calls.filter(c=>c.url.endsWith('draw-store-sessions')).length,1);
});
