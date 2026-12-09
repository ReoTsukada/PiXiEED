import test from 'node:test';
import assert from 'node:assert/strict';
import { isToolTopDisplayAdEligible } from '../../js/ads/tool-top-display-ad.mjs';
import { toolTopDisplayAdConfig } from '../../data/draw-display-ad-config.mjs';

function fixture({ pathname='/tools/start/draw/', mode='audio', search='?workspace=1&runtime=direct&mode=audio', width=1280, coarsePointer=false } = {}) {
  const doc = {
    visibilityState: 'visible', fullscreenElement: null,
    documentElement: { dataset: { toolDirect: 'work' } },
    body: { dataset: { creationMode: mode }, classList: { contains: value => value === 'creation-editor' } },
    querySelector: () => null,
  };
  const win = { location: { protocol: 'https:', origin: 'https://pixieed.jp', pathname, search, hash: '' },
    innerWidth: width, matchMedia: query => ({ matches: query === '(pointer: coarse)' && coarsePointer }), history: { state: null } };
  win.top = win.self = win;
  return { doc, win };
}

test('shared desktop Draw workspace accepts its active Draw, Music and Camera modes for the top ad', () => {
  for (const mode of ['draw', 'audio', 'camera']) {
    const { doc, win } = fixture({ mode, search: `?workspace=1&runtime=direct&mode=${mode}` });
    assert.equal(isToolTopDisplayAdEligible({ doc, win }), true, `${mode} mode on shared route`);
  }
});

test('mobile widths and coarse-pointer devices do not receive the top ad', () => {
  assert.equal(isToolTopDisplayAdEligible({ ...fixture({ width: 390 }) }), false);
  assert.equal(isToolTopDisplayAdEligible({ ...fixture({ width: 1024, coarsePointer: true }) }), false);
  assert.equal(isToolTopDisplayAdEligible({ ...fixture({ width: 768 }) }), true);
});

test('saved-project Music direct URL remains ad eligible on the shared Draw route', () => {
  const { doc, win } = fixture({
    mode: 'audio',
    search: '?workspace=1&runtime=direct&pxd=project-0fb35000-41a6-4884-b937-db30ee909037&pxdRevision=revision-e08a38d1-f63b-4ff1-adb4-35d8f08c3b8d&mode=audio',
  });
  assert.equal(isToolTopDisplayAdEligible({ doc, win }), true);
});

test('invalid route mode and mismatched dedicated routes remain ineligible', () => {
  for (const entry of [
    fixture({ mode: 'audio', search: '?workspace=1&runtime=direct&mode=convert' }),
    fixture({ pathname: '/tools/start/audio/', mode: 'draw', search: '?workspace=1&runtime=direct&mode=draw' }),
  ]) assert.equal(isToolTopDisplayAdEligible({ ...entry }), false);
});

test('ad eligibility still requires the configured, verified, in-flow display unit', () => {
  const { doc, win } = fixture();
  for (const patch of [
    { enabled: false },
    { unit: { ...toolTopDisplayAdConfig.unit, verifiedActive: false } },
    { unit: { ...toolTopDisplayAdConfig.unit, placement: 'fixed' } },
  ]) assert.equal(isToolTopDisplayAdEligible({ doc, win, config: { ...toolTopDisplayAdConfig, ...patch } }), false);
});
