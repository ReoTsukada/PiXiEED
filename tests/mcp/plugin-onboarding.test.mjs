import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHATGPT_CONNECT_PROMPT, LEGACY_MCP_ENDPOINT, MCP_ENDPOINT, STORE_MCP_ENDPOINT, PLUGIN_PUBLICATION, PLUGIN_REVIEW, isPluginReviewEstimateCurrent, verifiedPublicPluginUrl } from '../../js/mcp/connection-config.mjs';

const cacheRevisions = JSON.parse(readFileSync(new URL('../runtime-cache-revisions.json', import.meta.url), 'utf8'));

test('public installation link stays disabled until a published HTTPS ChatGPT URL is configured', () => {
  assert.equal(PLUGIN_PUBLICATION.status, 'not_published');
  assert.equal(verifiedPublicPluginUrl(), null);
  const publicUrl = 'https://chatgpt.com/plugins/example';
  assert.equal(verifiedPublicPluginUrl({ status: 'published', publicPluginUrl: publicUrl }), publicUrl);
  for (const value of [null, '', 'not a URL', 'http://chatgpt.com/plugins/example', 'https://example.com/pixieed', 'https://chatgpt.com.example.com/pixieed', 'https://name:secret@chatgpt.com/plugins/example']) {
    assert.equal(verifiedPublicPluginUrl({ status: 'published', publicPluginUrl: value }), null);
  }
  for (const status of ['not_published', 'draft', 'in_review', undefined]) {
    assert.equal(verifiedPublicPluginUrl({ status, publicPluginUrl: publicUrl }), null);
  }
});

test('review estimate is informational and does not unlock the public install link', () => {
  assert.equal(PLUGIN_REVIEW.version, '1.1.0');
  assert.equal(PLUGIN_REVIEW.estimatedCompletion, '2026-12-01');
  assert.equal(isPluginReviewEstimateCurrent(new Date('2026-12-01T12:00:00+09:00')), true);
  assert.equal(isPluginReviewEstimateCurrent(new Date('2026-12-02T00:00:00+09:00')), false);
  assert.equal(isPluginReviewEstimateCurrent(new Date('2026-12-01T23:59:59.999+09:00')), true);
  assert.equal(isPluginReviewEstimateCurrent(new Date('invalid')), false);
  assert.equal(PLUGIN_PUBLICATION.status, 'not_published');
  assert.equal(PLUGIN_PUBLICATION.publicPluginUrl, null);
  assert.equal(verifiedPublicPluginUrl(), null);
});

test('ChatGPT store and manual MCP endpoints stay distinct while sharing the same service origin', () => {
  assert.equal(LEGACY_MCP_ENDPOINT, 'https://pixieed-mcp.rgaydm03.workers.dev/mcp');
  assert.equal(MCP_ENDPOINT, LEGACY_MCP_ENDPOINT);
  assert.equal(STORE_MCP_ENDPOINT, 'https://pixieed-mcp.rgaydm03.workers.dev/mcp/store');
  assert.equal(new URL(STORE_MCP_ENDPOINT).origin, new URL(LEGACY_MCP_ENDPOINT).origin);
});

test('connection starter stays separate from credentials and the unpublished install link', () => {
  assert.equal(typeof CHATGPT_CONNECT_PROMPT, 'string');
  assert(CHATGPT_CONNECT_PROMPT.length > 0);
  assert.doesNotMatch(CHATGPT_CONNECT_PROMPT, /https?:\/\/|connectionId|pairingCode|sessionId|accessToken|browserToken|[0-9a-f]{8}-[0-9a-f-]{27,}/i);
  const drawPanel = readFileSync(new URL('../../js/creation/draw-live-session-panel.mjs', import.meta.url), 'utf8');
  const receivePage = readFileSync(new URL('../../js/mcp/receive-page.mjs', import.meta.url), 'utf8');
  assert.match(drawPanel, /connectPrompt\.value = CHATGPT_CONNECT_PROMPT;/);
  assert.match(receivePage, /writeText\(CHATGPT_CONNECT_PROMPT\)/);
  assert.equal(PLUGIN_PUBLICATION.status, 'not_published');
  assert.equal(verifiedPublicPluginUrl(), null);
});

test('all onboarding stylesheet and module consumers carry the canonical cache revisions', () => {
  for (const page of ['../../ai/index.html', '../../ai/guide/index.html', '../../ai/settings/index.html']) {
    const html = readFileSync(new URL(page, import.meta.url), 'utf8');
    assert.match(html, /ai-connect\.css\?rev=20261117-chat-connect-1/);
  }
  const receivePage = readFileSync(new URL('../../js/mcp/receive-page.mjs', import.meta.url), 'utf8');
  const drawPanel = readFileSync(new URL('../../js/creation/draw-live-session-panel.mjs', import.meta.url), 'utf8');
  const aiPage = readFileSync(new URL('../../ai/index.html', import.meta.url), 'utf8');
  assert.match(aiPage, /receive-page\.mjs\?rev=20261213-unified-1/);
  assert.match(receivePage, /connection-config\.mjs\?rev=20261213-unified-1/);
  assert.match(drawPanel, /connection-config\.mjs\?rev=20261213-unified-1/);
  assert.match(drawPanel, /client\.start\(\{ mode: 'oauth' \}\)/);
  assert.match(drawPanel, /client\.start\(\{ mode: 'legacy' \}\)/);
  assert.match(drawPanel, /チャット本文には貼らないでください/);
  assert.match(drawPanel, /state\.pairingCode && state\.mode === 'legacy'/);
  for (const asset of ['js/mcp/connection-config.mjs', 'js/mcp/receive-page.mjs', 'css/ai-connect.css']) {
    assert.equal(cacheRevisions[asset], asset.endsWith('.css') ? '20261117-chat-connect-1' : '20261213-unified-1', asset);
  }
});
