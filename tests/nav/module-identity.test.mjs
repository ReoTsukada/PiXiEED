import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { posix } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = new URL('../../', import.meta.url);
const canonical = new Map([
  ['js/creation/draw-button-content.mjs', 'rev=20261118-draw-button-label-1'],
  ['js/ads/draw-mobile-anchor.mjs', 'rev=20261118-draw-display-ad-1'],
  ['css/draw-mobile-anchor.css', 'rev=20261118-draw-display-ad-1'],
  ['css/tool-direct.css', 'rev=20261118-draw-button-label-1'],
  ['js/ads/draw-display-ad.mjs', 'rev=20261118-draw-display-ad-1'],
  ['css/draw-display-ad.css', 'rev=20261118-draw-display-ad-1'],
  ['js/creation/draw-tool-operations.mjs', 'rev=20261116-normal-release-2'],
  ['js/app.js', 'rev=20261112-profile-workspace-1'],
  ['js/creation/legacy-placement-page.mjs', 'rev=20261116-normal-release-2'],
  ['js/globe/my-posts.mjs', 'rev=20261112-home-consent-1'],
  ['js/adsense-offerwall-policy.js', 'rev=20261118-draw-display-ad-1'],
  ['js/ads/conversion-display-ad.mjs', 'rev=20261205-display-ad-boundary-1'],
  ['js/creation/conversion-workspace.mjs', 'rev=20261209-output-null-guard-1'],
  ['js/creation/conversion-stage.mjs', 'rev=20261209-output-null-guard-1'],
  ['js/creation/conversion-entry.mjs', 'rev=20261209-output-null-guard-1'],
  ['js/site-header.mjs', 'rev=20261128-explore-shop-1'],
  ['js/creation/output-page.mjs', 'rev=20261206-output-auto-preview-1'],
  ['js/creation/output-receive.mjs', 'rev=20261209-output-no-placeholders-1'],
  ['js/creation/conversion-page.mjs', 'rev=20261209-output-no-placeholders-1'],
  ['js/creation/animation-controls.mjs', 'rev=20261209-draw-layer-one-display-1'],
  ['js/creation/audio-page.mjs', 'rev=20261209-draw-layer-one-display-1'],
  ['js/creation/audio-entry.mjs', 'rev=20261209-draw-layer-one-display-1'],
  ['js/creation/project-workspace.mjs', 'rev=20261212-sync-tiles-1'],
  ['css/draw-viewport.css', 'rev=20261208-draw-shortcut-ux-1'],
  ['js/creation/draw-shortcuts.mjs', 'rev=20261208-draw-shortcut-ux-1'],
  ['js/creation/draw-page.mjs', 'rev=20261213-unified-1'],
  ['js/creation/draw-room.mjs', 'rev=20261213-unified-1'],
  ['js/creation/draw-lazy-panels.mjs', 'rev=20261118-draw-button-label-1'],
  ['js/creation/draw-entry.mjs', 'rev=20261216-ai-inspection-guard-1&nav=20261016-tool-operations-1'],
  ['js/creation/creation-runtime.mjs', 'rev=20261216-ai-inspection-guard-1'],
  ['js/tool-direct.mjs', 'rev=20261216-ai-inspection-guard-1'],
  ['js/creation/draw-live-session.mjs', 'rev=20261213-resume-1'],
  ['js/creation/draw-live-session-panel.mjs', 'rev=20261216-ai-inspection-guard-1'],
  ['js/creation/draw-agent-operations.mjs', 'rev=20261117-chat-connect-1'],
  ['js/creation/draw-agent-plan.mjs', 'rev=20261117-chat-connect-1'],
  ['js/creation/draw-agent-extras.mjs', 'rev=20261117-chat-connect-1'],
  ['js/creation/draw-agent-preferences.mjs', 'rev=20261117-chat-connect-1'],
  ['js/mcp/connection-config.mjs', 'rev=20261213-unified-1'],
  ['js/mcp/receive-page.mjs', 'rev=20261213-unified-1'],
  ['js/tool-shell.mjs', 'rev=20261216-ai-inspection-guard-1'],
  ['js/creation/draw-normal-map.mjs', 'rev=20261117-normal-apply-1'],
  ['js/creation/draw-normal-map-panel.mjs', 'rev=20261118-draw-button-label-1'],
  ['css/draw-normal-map.css', 'rev=20261118-draw-button-label-1'],
  ['js/creation/draw-viewport-overlays.mjs', 'rev=20261108-gallery-canvas-viewport-1'],
  ['js/creation/creation-camera.mjs', 'rev=20261212-display-preview-budget-1'],
  ['js/creation/shared-project-settings.mjs', 'rev=20261118-draw-button-label-1'],
  ['css/creation-modes.css', 'rev=20261209-camera-instant-switch-1'],
  ['js/creation/creation-modes.mjs', 'rev=20261212-display-preview-budget-1'],
  ['js/creation/pxd-ui.mjs', 'rev=20261118-draw-button-label-1'],
  ['js/tool-offerwall-entry.mjs', 'rev=20261111-output-offerwall-1'],
  ['js/tool-start-routes.mjs', 'rev=20261110-output-result-1'],
  ['js/social/app.mjs', 'rev=20261128-fixed-feed-banner-1'],
  ['js/ads/ordinary-ad-entry.mjs', 'rev=20261128-fixed-feed-banner-1'],
  ['css/social-feed.css', 'rev=20261024-side-ad-layout-1'],
  ['js/page-navigation.mjs', 'rev=20261128-explore-shop-1'],
  ['js/display-ads.mjs', 'rev=20261205-display-ad-boundary-1'],
  ['js/ads/output-guide-ad.mjs', 'rev=20261205-display-ad-boundary-1'],
  ['js/ads/project-gallery-ad.mjs', 'rev=20261205-display-ad-boundary-1'],
  ['js/ads/project-manager-ad.mjs', 'rev=20261128-gallery-three-rows-1'],
  ['js/ads/shop-ad.mjs', 'rev=20261128-growing-catalog-1'],
  ['js/creation/hidden-object-page.mjs', 'rev=20261118-draw-button-label-1'],
  ['js/creation/jigsaw-page.mjs', 'rev=20261128-puzzle-catalog-1'],
  ['js/creation/pixfind-play.mjs', 'rev=20261128-pixfind-results-1'],
  ['js/creation/project-start-picker.mjs', 'rev=20261213-unified-1'],
  ['js/creation/spot-difference-page.mjs', 'rev=20261118-draw-button-label-1'],
  ['js/globe/event-detail-host.mjs', 'rev=20261205-display-ad-boundary-1'],
  ['js/pixel-lens/app.mjs', 'rev=20261212-display-preview-budget-1'],
  ['js/creation/draw-music.mjs', 'rev=20261205-smart-camera-audio-ui-1'],
  ['css/tool-result-view.css', 'rev=20261205-smart-camera-audio-ui-1'],
  ['js/tool-result-view.mjs', 'rev=20261205-result-screen-ads-1'],
  ['js/tool-header-controls.mjs', 'rev=20261111-output-offerwall-1&nav=20261016-tool-operations-1'],
  ['js/creation/draw-core.mjs', 'rev=20261213-brush-shape-1'],
  ['js/creation/draw-brush-settings.mjs', 'rev=20261213-brush-shape-1'],
  ['js/creation/draw-input-settings.mjs', 'rev=20261213-brush-shape-1'],
  ['css/creation-editor.css', 'rev=20261213-brush-shape-1'],
  ['js/creation/animation-core-v20261016-color64.mjs', 'rev=20261116-normal-release-2'],
  ['js/creation/animation-core.mjs', 'rev=20261116-normal-release-2'],
  ['js/creation/pxd-animation.mjs', 'rev=20261116-normal-release-2'],
  ['js/creation/draw-animation-session.mjs', 'rev=20261117-normal-apply-1'],
  ['js/creation/draw-normal-map-settings.mjs', 'rev=20261117-normal-apply-1'],
  ['js/creation/draw-normal-apply.mjs', 'rev=20261117-normal-apply-1'],
  ['js/creation/conversion-smart-ui.mjs', 'rev=20261209-output-null-guard-1'],
  ['js/creation/conversion-unified-input.mjs', 'rev=20261128-output-compact-rails-1'],
  ['js/creation/conversion-timeline.mjs', 'rev=20261117-normal-apply-1'],
  ['js/creation/conversion-materials.mjs', 'rev=20261117-normal-apply-1'],
  ['js/creation/conversion-media-recovery.mjs', 'rev=20261117-normal-apply-1'],
  ['js/creation/conversion-preview-decoder.mjs', 'rev=20261117-normal-apply-1'],
  ['js/creation/conversion-result-surface.mjs', 'rev=20261208-output-slim-preview-1'],
  ['js/pixel-lens/entry.mjs', 'rev=20261212-display-preview-budget-1'],
  ['js/pixel-lens/preview-size.mjs', 'rev=20261212-display-preview-budget-1'],
  ['js/pixel-lens/draw-camera-page.mjs', 'rev=20261117-normal-apply-1'],
  ['css/conversion-unified-input.css', 'rev=20261128-output-post-draft-1'],
  ['js/creation/audio-animation.mjs', 'rev=20261116-normal-release-2'],
  ['js/creation/draw-music-core.mjs', 'rev=20261116-normal-release-2'],
  ['js/creation/shared-project-core.mjs', 'rev=20261116-normal-release-2'],
  ['js/creation/drawing-tool-icons.mjs', 'rev=20261004-canvas-settings-1'],
  ['js/pixel-png-metadata.mjs', 'rev=20260928-pixel-roundtrip-1'],
  ['js/creation/audio-timbres.mjs', 'rev=20261005-audio-drums-1'],
  ['js/creation/jigsaw-file.mjs', 'rev=20260929-claude-integration-1'],
  ['js/tool-help.mjs', 'rev=20261116-normal-release-2'],
  ['js/tool-help-data.mjs', 'rev=20261116-normal-release-2'],
  ['js/tool-help-bootstrap.mjs', 'rev=20261116-normal-release-2'],
]);
const cacheRevisions = JSON.parse(await readFile(new URL('tests/runtime-cache-revisions.json', root), 'utf8'));
for (const [target, query] of canonical) {
  if (!cacheRevisions[target]) continue;
  canonical.set(target, query.replace(/(^|&)rev=[^&]*/, `$1rev=${cacheRevisions[target]}`));
}
const templates = new Set(['scripts/generate-books-catalog.mjs', 'scripts/generate-event-pages.mjs', 'scripts/generate-conversion-guides.mjs']);
const skippedDirectories = new Set(['.git', '.agents', '.codex', 'assets', 'docs', 'tests', 'work', 'vendor', 'node_modules']);

async function sourceFiles(directory = '', result = []) {
  for (const entry of await readdir(new URL(directory ? `${directory}/` : './', root), { withFileTypes: true })) {
    const path = directory ? `${directory}/${entry.name}` : entry.name;
    if (entry.isDirectory() && skippedDirectories.has(entry.name) && path !== 'output/work') continue;
    if (entry.isDirectory()) await sourceFiles(path, result);
    else if (entry.isFile() && (path.endsWith('.html') || path.endsWith('.css') || path.startsWith('js/') && /\.(?:js|mjs)$/.test(path) || templates.has(path))) result.push(path);
  }
  return result;
}

function references(source) {
  return [...source.matchAll(/["'`]([^"'`\s<>]+\.(?:mjs|js|css)(?:\?[^"'`\s<>]*)?)["'`]/g)].map(match => match[1]);
}

function targetFor(owner, value) {
  const path = value.split('?')[0];
  if (path.includes('://') || !path.startsWith('.') && !path.startsWith('/')) return null;
  return posix.normalize(path.startsWith('/') ? path.slice(1) : posix.join(posix.dirname(owner), path));
}

test('all production and generated-template references use one URL per shared module', async () => {
  const names = (await sourceFiles()).sort();
  assert.ok(names.includes('output/work/index.html'), 'The public export workspace is part of the production URL contract.');
  const counts = new Map([...canonical.keys()].map(path => [path, 0]));
  for (const owner of names) {
    const source = await readFile(new URL(owner, root), 'utf8');
    for (const value of references(source)) {
      const target = targetFor(owner, value);
      if (!canonical.has(target)) continue;
      const query = value.split('?')[1] || '';
      counts.set(target, counts.get(target) + 1);
      if (query.includes('attempt=')) {
        const parsed = new URL(value, `https://local.invalid/${owner}`);
        assert.equal(parsed.searchParams.get('rev'), canonical.get(target).split('&').find(part => part.startsWith('rev='))?.slice(4), `${owner} must use the canonical revision for retrying ${target}`);
        assert.ok(parsed.searchParams.has('attempt'), `${owner} preserves the retry attempt parameter for ${target}`);
      } else assert.equal(query, canonical.get(target), `${owner} must use the canonical URL for ${target}`);
    }
  }
  for (const [target, count] of counts) assert.ok(count > 0, `production source references ${target}`);
});

test('URL normalization skips module bodies and remains idempotent', async () => {
  for (const target of canonical.keys()) {
    const source = await readFile(new URL(target, root), 'utf8');
    assert.doesNotMatch(source, /import\.meta\.url/, `${target} must not derive assets from its module URL`);
  }
  const script = new URL('scripts/performance-normalize-module-urls.mjs', root);
  const result = spawnSync(process.execPath, [script.pathname, '--check'], { cwd: new URL('.', root), encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
});
