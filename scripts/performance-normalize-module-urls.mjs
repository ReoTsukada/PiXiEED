#!/usr/bin/env node
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const checkOnly = process.argv.includes('--check');
const cacheRevisions = JSON.parse(await readFile(join(root, 'tests/runtime-cache-revisions.json'), 'utf8'));
const generatedTemplates = new Set([
  'scripts/generate-books-catalog.mjs',
  'scripts/generate-event-pages.mjs',
  'scripts/generate-conversion-guides.mjs',
]);
const excludedDirectories = new Set(['.git', '.agents', '.codex', 'assets', 'docs', 'tests', 'work', 'vendor', 'node_modules']);

// Declare canonical cache revisions here; derive no versions from file contents.
// Keep runtime-specific query values intact while normalizing module references.
const targets = new Map([
  ['home-play.mjs', 'rev=20261128-home-play-motion-1'],
  ['home-artworks.mjs', 'rev=20261112-posted-random-1'],
  ['home-artwork-settings.mjs', 'rev=20261112-home-review-1'],
  ['home-artwork-settings.css', 'rev=20261112-profile-workspace-1'],
  ['profile-workspace.css', 'rev=20261212-my-layout-1'],
  ['draw-brush-settings.css', 'rev=20261107-brush-camera-1'],
  ['creation-mode-motion.mjs', 'rev=20261107-mode-continuity-1'],
  ['tool-start-routes.mjs', 'rev=20261110-output-result-1'],
  ['audio-entry.mjs', 'rev=20261107-gallery-1'],
  ['audio-page.mjs', 'rev=20261209-draw-layer-one-display-1'],
  ['tool-direct.mjs', 'rev=20261108-gallery-first-ad-1'],
  ['tool-shell.mjs', 'rev=20261108-gallery-first-ad-1'],
  ['creation-runtime.mjs', 'rev=20261107-gallery-1'],
  ['creation-modes.mjs', 'rev=20261107-gallery-1'],
  ['creation-modes.css', 'rev=20261108-work-manager-1'],
  ['draw-music.mjs', 'rev=20261106-button-icon-audit-1'],
  ['draw-audio-timbre-panel.mjs', 'rev=20261106-button-icon-audit-1'],
  ['tool-project-import.mjs', 'rev=20261107-gallery-1'],
  ['project-workspace.mjs', 'rev=20261212-sync-tiles-1'],
  ['tool-workspace-state.mjs', 'rev=20261024-common-tool-start-1'],
  ['tool-offerwall-entry.mjs', 'rev=20261110-output-result-1'],
  ['public-navigation.mjs', 'rev=20261024-common-tool-start-1'],
  ['tool-entry-compat.js', 'rev=20261024-common-tool-start-1'],
  ['jigsaw-page.mjs', 'rev=20261107-gallery-1'],
  ['spot-difference-page.mjs', 'rev=20261107-gallery-1'],
  ['hidden-object-page.mjs', 'rev=20261107-gallery-1'],
  ['draw-page.mjs', 'rev=20261107-gallery-1'],
  ['animation-controls.mjs', 'rev=20261106-button-icon-audit-1'],
  ['draw-desktop-ui.mjs', 'rev=20261106-button-icon-audit-1'],
  ['creation-runtime.mjs', 'rev=20261107-gallery-1'],
  ['creation-modes.mjs', 'rev=20261107-gallery-1'],
  ['app.js', 'rev=20261024-common-tool-start-1'],
  ['site-header.mjs', 'rev=20261024-common-tool-start-1'],
  ['page-navigation.mjs', 'rev=20261024-common-tool-start-1'],
  ['adsense-offerwall-policy.js', 'rev=20261214-offerwall-gate-fix-1'],
  ['conversion-entry.mjs', 'rev=20261209-output-no-placeholders-1'],
  ['conversion-display-ad.mjs', 'rev=20261110-output-result-1'],
  ['tool-help.mjs', 'rev=20261107-brush-camera-1'],
  ['tool-help-data.mjs', 'rev=20261107-brush-camera-1'],
  ['tool-help-bootstrap.mjs', 'rev=20261107-brush-camera-1'],
  ['profile-likes-page.mjs', 'rev=20261024-intelligence-ui-1'],
  ['output-page.mjs', 'rev=20261206-output-auto-preview-1'],
  ['output-receive.mjs', 'rev=20261105-download-name-1'],
  ['tool-output.css', 'rev=20261024-intelligence-ui-1'],
  ['tool-help.css', 'rev=20261024-intelligence-ui-1'],
  ['social-feed.css', 'rev=20261024-side-ad-layout-1'],
  ['social/app.mjs', 'rev=20261108-sns-loading-1'],
  ['ordinary-ad-entry.mjs', 'rev=20261128-growing-catalog-1'],
  ['information-auto-ads.mjs', 'rev=20261024-side-ad-layout-1'],
  ['display-ads.mjs', 'rev=20261205-display-ad-boundary-1'],
  ['tool-header-controls.mjs', 'rev=20261018-direct-runtime-1&nav=20261016-tool-operations-1'],
  ['draw-core.mjs', 'rev=20261011-tool-size-1'],
  ['drawing-tool-icons.mjs', 'rev=20261004-canvas-settings-1'],
  ['pixel-png-metadata.mjs', 'rev=20260928-pixel-roundtrip-1'],
  ['audio-timbres.mjs', 'rev=20261005-audio-drums-1'],
  ['jigsaw-file.mjs', 'rev=20260929-claude-integration-1'],
]);

const lazyGalleryTargets = new Set(["js/creation/audio-entry.mjs", "js/creation/audio-page.mjs", "js/creation/creation-camera.mjs", "js/creation/creation-modes.mjs", "js/creation/creation-runtime.mjs", "js/creation/draw-entry.mjs", "js/creation/draw-page.mjs", "js/creation/hidden-object-page.mjs", "js/creation/jigsaw-page.mjs", "js/creation/project-gallery-data.mjs", "js/creation/project-start-picker.mjs", "js/creation/project-workspace.mjs", "js/creation/pxd-store.mjs", "js/creation/pxd-ui.mjs", "js/creation/spot-difference-page.mjs", "js/creation/tool-project-import.mjs", "js/creation/tool-project-store.mjs", "js/pixel-lens/app.mjs", "js/pixel-lens/entry.mjs", "js/tool-direct.mjs", "js/tool-shell.mjs"]);

const importPreviewTargets = new Set(["css/project-workspace.css", "js/creation/audio-entry.mjs", "js/creation/audio-page.mjs", "js/creation/creation-camera.mjs", "js/creation/creation-modes.mjs", "js/creation/creation-runtime.mjs", "js/creation/draw-entry.mjs", "js/creation/draw-page.mjs", "js/creation/hidden-object-page.mjs", "js/creation/jigsaw-page.mjs", "js/creation/project-gallery.mjs", "js/creation/project-start-picker.mjs", "js/creation/project-workspace.mjs", "js/creation/pxd-ui.mjs", "js/creation/spot-difference-page.mjs", "js/pixel-lens/app.mjs", "js/pixel-lens/entry.mjs", "js/tool-direct.mjs", "js/tool-shell.mjs"]);
targets.set("project-workspace.css", "rev=20261109-import-preview-gallery-1");

const ellipseTargets = new Set(["js/creation/draw-tool-operations.mjs", "js/creation/draw-page.mjs", "js/creation/creation-runtime.mjs", "js/creation/draw-entry.mjs", "js/tool-direct.mjs", "js/tool-shell.mjs"]);

const managerTargets = new Set(["js/creation/project-gallery.mjs", "js/creation/shared-project-settings.mjs", "css/creation-modes.css", "css/project-workspace.css", "css/tool-direct.css", "data/project-gallery-ad-config.mjs", "js/ads/project-gallery-ad.mjs", "js/ads/project-manager-ad.mjs", "js/creation/audio-entry.mjs", "js/creation/audio-page.mjs", "js/creation/creation-camera.mjs", "js/creation/creation-modes.mjs", "js/creation/creation-runtime.mjs", "js/creation/draw-entry.mjs", "js/creation/draw-page.mjs", "js/creation/draw-viewport-overlays.mjs", "js/creation/hidden-object-page.mjs", "js/creation/jigsaw-page.mjs", "js/creation/project-start-picker.mjs", "js/creation/project-workspace.mjs", "js/creation/pxd-ui.mjs", "js/creation/spot-difference-page.mjs", "js/pixel-lens/app.mjs", "js/pixel-lens/entry.mjs", "js/tool-direct.mjs", "js/tool-shell.mjs"]);
for (const target of managerTargets) {
  if (target.endsWith('.css') && !importPreviewTargets.has(target)) targets.set(posix.basename(target), 'rev=20261108-gallery-canvas-viewport-1');
}

const commonToolStartModules = new Set(["js/adsense-offerwall-policy.js", "js/ads/conversion-display-ad.mjs", "js/creation/conversion-entry.mjs", "js/app.js", "js/creation/audio-entry.mjs", "js/creation/audio-page.mjs", "js/creation/creation-camera.mjs", "js/creation/creation-modes.mjs", "js/creation/creation-runtime.mjs", "js/creation/draw-entry.mjs", "js/creation/draw-page.mjs", "js/creation/hidden-object-page.mjs", "js/creation/jigsaw-page.mjs", "js/creation/output-page.mjs", "js/creation/project-workspace.mjs", "js/creation/pxd-ui.mjs", "js/creation/spot-difference-page.mjs", "js/home-startup.mjs", "js/page-navigation.mjs", "js/pixel-lens/app.mjs", "js/pixel-lens/entry.mjs", "js/public-navigation.mjs", "js/site-header.mjs", "js/tool-direct.mjs", "js/tool-embed.mjs", "js/tool-entry-compat.js", "js/tool-offerwall-entry.mjs", "js/tool-shell.mjs", "js/tool-start-routes.mjs", "js/tool-workspace-state.mjs"]);

const outputOfferwallTargets = new Set(["js/creation/conversion-startup.mjs", "data/posting-policy.mjs", "js/ads/conversion-display-ad.mjs", "js/adsense-offerwall-policy.js", "js/app.js", "js/creation/audio-entry.mjs", "js/creation/audio-page.mjs", "js/creation/conversion-entry.mjs", "js/creation/conversion-page.mjs", "js/creation/conversion-recovery-workspace.mjs", "js/creation/conversion-smart-ui.mjs", "js/creation/creation-camera.mjs", "js/creation/creation-modes.mjs", "js/creation/creation-runtime.mjs", "js/creation/draw-entry.mjs", "js/creation/draw-music.mjs", "js/creation/draw-page.mjs", "js/creation/hidden-object-page.mjs", "js/creation/jigsaw-page.mjs", "js/creation/legacy-placement-page.mjs", "js/creation/output-entry-context.mjs", "js/creation/output-handoff-core.mjs", "js/creation/output-handoff.mjs", "js/creation/output-page.mjs", "js/creation/output-receive.mjs", "js/creation/output-router.mjs", "js/creation/pixfind-play.mjs", "js/creation/profile-likes-page.mjs", "js/creation/project-workspace.mjs", "js/creation/pxd-ui.mjs", "js/creation/spot-difference-page.mjs", "js/creation/text-tools.mjs", "js/creation/tool-project-import.mjs", "js/creation/work-save-policy.mjs", "js/globe/post-supabase.mjs", "js/globe/post-ui.mjs", "js/globe/prototype.mjs", "js/home-startup.mjs", "js/pixel-export.mjs", "js/pixel-lens/app.mjs", "js/pixel-lens/entry.mjs", "js/pixel-lens/file-save.mjs", "js/pixel-studio/app.mjs", "js/post-composer.js", "js/posting-consent-ui.mjs", "js/site-header.mjs", "js/social/api.mjs", "js/social/app.mjs", "js/social/server-actions.mjs", "js/social/tool-handoff.mjs", "js/tool-direct.mjs", "js/tool-header-controls.mjs", "js/tool-offerwall-entry.mjs", "js/tool-shell.mjs"]);

const creationGuidanceTargets = new Set(["css/home-portal.css", "css/project-workspace.css", "js/creation/audio-entry.mjs", "js/creation/audio-page.mjs", "js/creation/creation-camera.mjs", "js/creation/creation-modes.mjs", "js/creation/creation-runtime.mjs", "js/creation/draw-entry.mjs", "js/creation/draw-page.mjs", "js/creation/hidden-object-page.mjs", "js/creation/jigsaw-page.mjs", "js/creation/project-start-picker.mjs", "js/creation/project-workspace.mjs", "js/creation/pxd-ui.mjs", "js/creation/spot-difference-page.mjs", "js/home-portal.mjs", "js/home-recent-projects.mjs", "js/pixel-lens/app.mjs", "js/pixel-lens/entry.mjs", "js/tool-direct.mjs", "js/tool-shell.mjs"]);

async function walk(directory, files = []) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory() && excludedDirectories.has(entry.name) && relative(root, path) !== 'output/work') continue;
    if (entry.isDirectory()) await walk(path, files);
    else if (entry.isFile() && entry.name.endsWith('.html')) files.push(path);
    else if (entry.isFile() && (relative(root, path).startsWith('js/') || generatedTemplates.has(relative(root, path)))
      && /\.(?:js|mjs)$/.test(entry.name)) files.push(path);
  }
  return files;
}

// The runtime manifest is the source of truth for current module URLs.
for (const [name, query] of targets) {
  const matches = Object.entries(cacheRevisions).filter(([path]) => path === name || path.endsWith('/' + name));
  if (matches.length !== 1) continue;
  const suffix = query.includes('&') ? query.slice(query.indexOf('&')) : '';
  targets.set(name, `rev=${matches[0][1]}${suffix}`);
}

function normalize(source, file) {
  let changed = source;
  for (const [name, query] of targets) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const reference = new RegExp(`(["'\x60])([^"'\x60\\s<>]*?)(${escaped})(\\?[^"'\x60\\s<>]*)?\\1`, 'g');
    changed = changed.replace(reference, (whole, quote, prefix, filename, oldQuery = '') => {
      // Only local relative/rooted references are in scope. Bare package names
      // and URL schemes are left for their own resolver.
      if (prefix && !prefix.endsWith('/')) return whole;
      if (/^[a-z][a-z\d+.-]*:/i.test(prefix)) return whole;
      if (oldQuery.includes('attempt=')) return whole;
      const current = oldQuery.replace(/^\?/, '');
      if (current === query) return whole;
      return `${quote}${prefix}${filename}?${query}${quote}`;
    });
  }
  // Keep the complete importer closure on the same release URL, preserving
  // unrelated runtime parameters and the historical core/animation identities.
  changed = changed.replace(/(["'`])([^"'`\s<>]+?\.(?:mjs|js))(\?[^"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const owner = relative(root, file).replaceAll('\\', '/');
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(owner), path));
    if (!lazyGalleryTargets.has(target) && !importPreviewTargets.has(target) && !commonToolStartModules.has(target) && !managerTargets.has(target) && !ellipseTargets.has(target)) return whole;
    const iconAuditTargets = new Set([
      'js/creation/audio-entry.mjs', 'js/creation/audio-page.mjs',
      'js/creation/creation-camera.mjs', 'js/creation/creation-modes.mjs',
      'js/creation/creation-runtime.mjs', 'js/creation/draw-entry.mjs',
      'js/creation/draw-page.mjs', 'js/creation/project-workspace.mjs',
      'js/tool-direct.mjs', 'js/tool-shell.mjs'
    ]);
    const continuityTargets = new Set(["js/creation/creation-camera.mjs", "css/creation-modes.css", "js/creation/creation-mode-motion.mjs", "js/creation/creation-modes.mjs", "js/creation/creation-runtime.mjs", "js/creation/draw-entry.mjs", "js/creation/draw-page.mjs", "js/tool-direct.mjs", "js/tool-shell.mjs"]);
    const cameraLayoutTargets = new Set(["js/creation/creation-camera.mjs"]);
    const brushCameraTargets = new Set(["js/pixel-lens/app.mjs", "js/pixel-lens/entry.mjs", "css/draw-brush-settings.css", "js/creation/creation-camera.mjs", "js/creation/creation-modes.mjs", "js/creation/creation-runtime.mjs", "js/creation/draw-entry.mjs", "js/tool-direct.mjs", "js/tool-help-bootstrap.mjs", "js/tool-help-data.mjs", "js/tool-help.mjs", "js/tool-shell.mjs"]);
    const resumeTargets = new Set(['js/tool-direct.mjs', 'js/tool-shell.mjs']);
    const galleryAdTargets = new Set(['js/tool-direct.mjs', 'js/tool-shell.mjs']);
    const galleryTargets = new Set(["js/creation/audio-entry.mjs", "js/creation/audio-page.mjs", "js/creation/creation-camera.mjs", "js/creation/creation-modes.mjs", "js/creation/draw-entry.mjs", "js/creation/draw-page.mjs", "js/creation/hidden-object-page.mjs", "js/creation/jigsaw-page.mjs", "js/creation/project-workspace.mjs", "js/creation/pxd-ui.mjs", "js/creation/spot-difference-page.mjs", "js/creation/tool-project-import.mjs", "js/pixel-lens/app.mjs", "js/pixel-lens/entry.mjs", "js/tool-shell.mjs", "js/creation/creation-runtime.mjs", "js/tool-direct.mjs", "js/creation/tool-project-store.mjs", "js/creation/project-gallery.mjs", "js/creation/pxd-store.mjs", "css/project-workspace.css"]);
    const revision = cacheRevisions[target] || (lazyGalleryTargets.has(target) ? '20261109-lazy-gallery-1' : importPreviewTargets.has(target) ? '20261109-import-preview-gallery-1' : ellipseTargets.has(target) ? '20261109-ellipse-geometry-1' : target === 'data/project-gallery-ad-config.mjs' ? '20261206-chooser-empty-ad-1' : managerTargets.has(target) ? '20261108-gallery-canvas-viewport-1' : galleryAdTargets.has(target) ? '20261108-gallery-first-ad-1' : galleryTargets.has(target) ? '20261107-gallery-1' : resumeTargets.has(target) ? '20261107-resume-same-project-1' : brushCameraTargets.has(target) ? '20261107-brush-camera-1' : cameraLayoutTargets.has(target) ? '20261212-camera-header-toggle-1' : continuityTargets.has(target) ? '20261107-mode-continuity-1' : iconAuditTargets.has(target) ? '20261106-button-icon-audit-1' : target === 'js/adsense-offerwall-policy.js' ? '20261209-draw-entry-offerwall-1' : target === 'js/creation/conversion-entry.mjs' ? '20261110-output-layout-7' : ['js/ads/conversion-display-ad.mjs', 'js/creation/output-page.mjs', 'js/tool-offerwall-entry.mjs', 'js/tool-start-routes.mjs'].includes(target) ? '20261110-output-result-1' : '20261024-common-tool-start-1');
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, '$1rev=' + revision) : query + (query ? '&' : '?') + 'rev=' + revision;
    return `${quote}${path}${next}${quote}`;
  });
  changed = changed.replace(/(["'`])([^"'`\s<>]+\.(?:mjs|js))(\?[^"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (/^[a-z][a-z\d+.-]*:/i.test(path)) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (!outputOfferwallTargets.has(target)) return whole;
    const revision = target === 'js/home-startup.mjs' ? '20261128-home-play-motion-1' : (cacheRevisions[target] || '20261111-output-offerwall-1');
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, '$1rev=' + revision) : query + (query ? '&' : '?') + 'rev=' + revision;
    return `${quote}${path}${next}${quote}`;
  });
  changed = changed.replace(/(["'`])([^"'`\s<>]+\.(?:mjs|js|css))(\?[^"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (!creationGuidanceTargets.has(target)) return whole;
    const revision = ['css/home-portal.css', 'js/home-portal.mjs', 'js/home-recent-projects.mjs'].includes(target)
      ? (target === 'js/home-recent-projects.mjs' ? '20261117-home-pageshow-1' : target === 'css/home-portal.css' ? '20261127-home-card-previews-4' : '20261117-home-pageshow-1') : '20261112-creation-guidance-1';
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, '$1rev=' + revision) : query + (query ? '&' : '?') + 'rev=' + revision;
    return `${quote}${path}${next}${quote}`;
  });
  // Changed shared modules have one canonical URL across every entry.
  changed = changed.replace(/(["'`])([^"'`\s<>]+\.(?:mjs|js))(\?[^"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    const revision = ['js/app.js', 'js/creation/legacy-placement-page.mjs'].includes(target) ? '20261112-profile-workspace-1'
      : target === 'js/globe/my-posts.mjs' ? '20261112-home-consent-1' : null;
    if (!revision) return whole;
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, '$1rev=' + revision) : query + (query ? '&' : '?') + 'rev=' + revision;
    return `${quote}${path}${next}${quote}`;
  });
  // Scoped 512 release: keep the reverse-dependency closure coherent even after
  // running older normalizers. Preserve lazy-attempt and unrelated query values.
  const canvas1028Targets = new Set(["css/creation-modes.css", "js/creation/animation-controls.mjs", "js/creation/animation-core-v20261015-alpha.mjs", "js/creation/animation-core-v20261016-color64.mjs", "js/creation/animation-core.mjs", "js/creation/audio-animation.mjs", "js/creation/audio-color-edit.mjs", "js/creation/audio-entry.mjs", "js/creation/audio-image.mjs", "js/creation/audio-page.mjs", "js/creation/audio-pass-policy.mjs", "js/creation/audio-reward-policy.mjs", "js/creation/camera-canvas-settings.mjs", "js/creation/camera-placement-preview.mjs", "js/creation/conversion-entry.mjs", "js/creation/creation-camera.mjs", "js/creation/creation-modes.mjs", "js/creation/creation-output-core.mjs", "js/creation/creation-runtime.mjs", "js/creation/creation-snapshot.mjs", "js/creation/draw-animation-history.mjs", "js/creation/draw-animation-session.mjs", "js/creation/draw-camera-core.mjs", "js/creation/draw-camera-handoff.mjs", "js/creation/draw-color-adjustment-panel.mjs", "js/creation/draw-color-adjustments.mjs", "js/creation/draw-core.mjs", "js/creation/draw-entry.mjs", "js/creation/draw-import.mjs", "js/creation/draw-lazy-panels.mjs", "js/creation/draw-music-core.mjs", "js/creation/draw-music-model.mjs", "js/creation/draw-music.mjs", "js/creation/draw-page.mjs", "js/creation/draw-resize-view.mjs", "js/creation/draw-selection-geometry.mjs", "js/creation/draw-selection-input.mjs", "js/creation/draw-selection-operations.mjs", "js/creation/draw-selection-overlay.mjs", "js/creation/draw-selection-panel.mjs", "js/creation/draw-selection-session.mjs", "js/creation/draw-sprite-scale.mjs", "js/creation/draw-text-panel.mjs", "js/creation/draw-text.mjs", "js/creation/draw-timelapse.mjs", "js/creation/draw-tool-operations.mjs", "js/creation/drawing-symmetry.mjs", "js/creation/game-core.mjs", "js/creation/game-draw-host.mjs", "js/creation/game-draw-runtime.mjs", "js/creation/game-page.mjs", "js/creation/hidden-object-core.mjs", "js/creation/hidden-object-page.mjs", "js/creation/image-to-loop.mjs", "js/creation/jigsaw-arcade.mjs", "js/creation/jigsaw-core.mjs", "js/creation/jigsaw-page.mjs", "js/creation/jigsaw-publication.mjs", "js/creation/jigsaw-workspace.mjs", "js/creation/legacy-placement-page.mjs", "js/creation/output-page.mjs", "js/creation/output-receive.mjs", "js/creation/picture-shelf.mjs", "js/creation/pixfind-play.mjs", "js/creation/profile-likes-page.mjs", "js/creation/project-catalog.mjs", "js/creation/project-components-ui.mjs", "js/creation/project-components.mjs", "js/creation/project-session.mjs", "js/creation/project-start-picker.mjs", "js/creation/project-workspace.mjs", "js/creation/puzzle-handoff.mjs", "js/creation/puzzle-upload.mjs", "js/creation/pxd-animation.mjs", "js/creation/pxd-draw-audio.mjs", "js/creation/pxd-project.mjs", "js/creation/pxd-puzzles.mjs", "js/creation/pxd-store.mjs", "js/creation/pxd-ui.mjs", "js/creation/shared-canvas-access.mjs", "js/creation/shared-canvas-policy.mjs", "js/creation/shared-image.mjs", "js/creation/shared-project-core.mjs", "js/creation/shared-project-settings-core.mjs", "js/creation/shared-project-settings.mjs", "js/creation/spot-difference-core.mjs", "js/creation/spot-difference-page.mjs", "js/creation/spot-image-import.mjs", "js/creation/spot-inline-draw.mjs", "js/creation/tool-embed-bridge.mjs", "js/creation/tool-project-import.mjs", "js/creation/tool-project-store.mjs", "js/creation/work-save-policy.mjs", "js/globe/post-handoff.mjs", "js/globe/post-supabase.mjs", "js/globe/post-ui.mjs", "js/globe/prototype.mjs", "js/pixel-lens/app.mjs", "js/pixel-lens/draw-camera-page.mjs", "js/pixel-lens/engine.mjs", "js/pixel-lens/entry.mjs", "js/pixel-lens/miniature.mjs", "js/pixel-lens/output-handoff.mjs", "js/pixel-studio/app.mjs", "js/pixel-studio/framing.mjs", "js/pixel-studio/media-test.mjs", "js/social/api.mjs", "js/social/app.mjs", "js/social/tool-handoff.mjs", "js/tool-direct.mjs", "js/tool-help-bootstrap.mjs", "js/tool-help-data.mjs", "js/tool-help.mjs", "js/tool-shell.mjs"]);
  changed = changed.replace(/(["'`])([^"'`\s<>]+\.(?:mjs|js|css))(\?[^"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (!canvas1028Targets.has(target)) return whole;
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, '$1rev=20261113-canvas1028-shared-2') : query + (query ? '&' : '?') + 'rev=20261113-canvas1028-shared-2';
    return `${quote}${path}${next}${quote}`;
  });
  // Schema 5 changes the shared animation contract and the Draw normal-map
  // rail. Normalize the full reverse dependency closure after older releases.
  const normalLayerTargets = new Set([
    ...canvas1028Targets,
    'css/draw-normal-map.css',
    'css/draw-selection-features.css',
    'js/creation/draw-normal-map.mjs',
    'js/creation/draw-normal-map-settings.mjs',
    'js/creation/draw-normal-map-panel.mjs',
    'js/mcp/draw-import.mjs',
    'js/mcp/receive-page.mjs',
  ]);
  changed = changed.replace(/(["'`])([^"'`\s<>]+\.(?:mjs|js|css))(\?[^"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    const exploreCardTargets = ['js/social/app.mjs', 'js/social/drafts.mjs'];
    if (!normalLayerTargets.has(target) && !exploreCardTargets.includes(target)) return whole;
    const revision = target === 'js/social/app.mjs' ? '20261128-growing-catalog-1'
      : target === 'js/social/drafts.mjs' ? '20261128-explore-puzzle-posts-1' : '20261116-normal-release-2';
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, `$1rev=${revision}`) : query + (query ? '&' : '?') + `rev=${revision}`;
    return `${quote}${path}${next}${quote}`;
  });
  // The 2026-11-17 normal lighting and output handoff update changes this
  // shared URL graph without changing any of the module behaviors here.
  const normalApplyCacheTargets = new Set([
    'audio/editor.html', 'audio/index.html', 'camera/index.html', 'draw/editor.html', 'draw/index.html', 'pixel-camera.html', 'output/work/index.html',
    'css/conversion-unified-input.css', 'css/draw-normal-map.css',
    'js/creation/animation-controls.mjs', 'js/creation/audio-entry.mjs', 'js/creation/audio-page.mjs',
    'js/creation/conversion-entry.mjs', 'js/creation/conversion-page.mjs', 'js/creation/conversion-service.mjs',
    'js/creation/conversion-smart-ui.mjs', 'js/creation/conversion-unified-input.mjs', 'js/creation/conversion-timeline.mjs',
    'js/creation/conversion-materials.mjs', 'js/creation/conversion-media-recovery.mjs', 'js/creation/conversion-preview-decoder.mjs',
    'js/creation/conversion-result-surface.mjs', 'js/creation/creation-runtime.mjs',
    'js/creation/draw-animation-session.mjs', 'js/creation/draw-camera-page.mjs', 'js/creation/draw-entry.mjs', 'js/creation/draw-lazy-panels.mjs',
    'js/creation/draw-live-session.mjs', 'js/creation/draw-live-session-panel.mjs', 'js/creation/draw-agent-operations.mjs', 'js/creation/draw-agent-plan.mjs', 'js/creation/draw-agent-extras.mjs', 'js/creation/draw-agent-preferences.mjs',
    'js/creation/draw-normal-apply.mjs', 'js/creation/draw-normal-map.mjs', 'js/creation/draw-normal-map-panel.mjs',
    'js/creation/draw-normal-map-settings.mjs', 'js/creation/draw-page.mjs', 'js/creation/output-page.mjs', 'js/creation/output-receive.mjs',
    'js/creation/text-tools.mjs', 'js/pixel-lens/draw-camera-page.mjs', 'js/pixel-lens/entry.mjs', 'js/tool-direct.mjs', 'js/tool-shell.mjs'
  ]);
  const liveDrawCacheTargets = new Set(['audio/index.html', 'camera/index.html', 'draw/editor.html', 'draw/index.html', 'js/creation/draw-page.mjs', 'js/creation/draw-entry.mjs', 'js/creation/draw-lazy-panels.mjs', 'js/creation/creation-runtime.mjs', 'js/creation/draw-live-session.mjs', 'js/creation/draw-live-session-panel.mjs', 'js/creation/draw-agent-operations.mjs', 'js/creation/draw-agent-plan.mjs', 'js/creation/draw-agent-extras.mjs', 'js/creation/draw-agent-preferences.mjs', 'js/tool-direct.mjs', 'js/tool-shell.mjs']);
  changed = changed.replace(/(["'`])([^"'`\s<>]+\.(?:mjs|js|css))(\?[^"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (!normalApplyCacheTargets.has(target)) return whole;
    const revision = ['js/creation/conversion-entry.mjs', 'js/creation/conversion-page.mjs', 'js/creation/output-receive.mjs'].includes(target) ? '20261209-output-no-placeholders-1' : target === 'js/creation/output-page.mjs' ? '20261206-output-auto-preview-1' : liveDrawCacheTargets.has(target) ? '20261117-chat-connect-1' : '20261117-normal-apply-1';
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, `$1rev=${revision}`) : query + (query ? '&' : '?') + `rev=${revision}`;
    return `${quote}${path}${next}${quote}`;
  });
  // The store onboarding modules keep their dedicated release identity after
  // older layer normalizers have rewritten shared MCP references.
  const storeOnboardingTargets = new Set(["js/mcp/connection-config.mjs", "js/mcp/receive-page.mjs", "css/draw-live-session.css", "css/ai-connect.css", "js/creation/animation-controls.mjs", "js/creation/draw-desktop-ui.mjs", "js/creation/audio-entry.mjs", "js/creation/audio-page.mjs", "css/draw-desktop-ui.css"]);
  changed = changed.replace(/(["'`])([^"'`\s<>]+\.(?:mjs|js|css))(\?[^"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (!storeOnboardingTargets.has(target)) return whole;
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, '$1rev=20261117-chat-connect-1') : query + (query ? '&' : '?') + 'rev=20261117-chat-connect-1';
    return `${quote}${path}${next}${quote}`;
  });
  // Draw display ads share one bounded cache identity across editor entry
  // points and the policy/module dependency closure.
  const drawDisplayAdTargets = new Set([
    'js/ads/draw-display-ad.mjs', 'css/draw-display-ad.css', 'js/ads/draw-mobile-anchor.mjs', 'css/draw-mobile-anchor.css', 'css/tool-direct.css', 'js/adsense-offerwall-policy.js',
    'js/creation/draw-page.mjs', 'js/creation/draw-entry.mjs', 'js/creation/creation-runtime.mjs',
    'js/tool-direct.mjs', 'js/tool-shell.mjs'
  ]);
  const drawDisplayAdReferenceOwners = new Set([
    'index.html',
    'about/index.html', 'audio/editor.html', 'audio/index.html', 'books/index.html', 'camera/index.html',
    'draw/editor.html', 'draw/index.html', 'draw/intro/index.html', 'globe-prototype.html', 'globe/index.html', 'guide/index.html',
    'hidden-object/index.html', 'jigsaw/index.html', 'js/creation/creation-runtime.mjs', 'js/creation/draw-entry.mjs',
    'js/tool-direct.mjs', 'js/tool-shell.mjs', 'output/work/index.html', 'pixel-camera.html', 'play/hidden-object/index.html',
    'play/spot-difference/index.html', 'spot-difference/index.html', 'stores/cafe-hoshi.html',
    'stores/ecowashcafe-nakanoshima.html', 'stores/index.html', 'stores/kaze-machi.html', 'stores/yoru-akari.html',
    'tools/index.html', 'welcome/index.html', 'js/ads/draw-mobile-anchor.mjs'
  ]);
  changed = changed.replace(/(["'`])([^"'`\s<>]+?\.(?:mjs|js|css))(\?[^"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    if (!drawDisplayAdReferenceOwners.has(relative(root, file).replaceAll('\\', '/'))) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (!drawDisplayAdTargets.has(target)) return whole;
    const revision = target === 'js/adsense-offerwall-policy.js' ? '20261209-draw-entry-offerwall-1' : '20261206-offerwall-start-output-2';
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, `$1rev=${revision}`) : query + (query ? '&' : '?') + `rev=${revision}`;
    return `${quote}${path}${next}${quote}`;
  });
  // Invalidate the shared-loader caller closure, stopping at current Draw entries.
  const sharedAdLoaderTargets = new Set(["js/ads/conversion-display-ad.mjs","js/ads/output-guide-ad.mjs","js/ads/project-gallery-ad.mjs","js/ads/project-manager-ad.mjs","js/ads/shop-ad.mjs","js/creation/audio-entry.mjs","js/creation/audio-page.mjs","js/creation/conversion-entry.mjs","js/creation/creation-camera.mjs","js/creation/creation-modes.mjs","js/creation/hidden-object-page.mjs","js/creation/jigsaw-page.mjs","js/creation/pixfind-play.mjs","js/creation/project-start-picker.mjs","js/creation/project-workspace.mjs","js/creation/pxd-ui.mjs","js/creation/spot-difference-page.mjs","js/display-ads.mjs","js/globe/event-detail-host.mjs","js/pixel-lens/app.mjs","js/pixel-lens/entry.mjs","js/tool-result-view.mjs"]);
  changed = changed.replace(/(["'`])([^"'`\s<>]+?\.(?:mjs|js))(\?[^"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (!sharedAdLoaderTargets.has(target)) return whole;
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, '$1rev=20261205-display-ad-boundary-1') : query + (query ? '&' : '?') + 'rev=20261205-display-ad-boundary-1';
    return `${quote}${path}${next}${quote}`;
  });
  // Keep the Draw caption helper and its bounded importer/style closure on
  // the current release while preserving nav, attempt, and other query values.
  const drawButtonLabelTargets = new Set(["css/color-panel.css", "css/creation-animation.css", "css/creation-modes.css", "css/draw-brush-settings.css", "css/draw-color-adjustment-panel.css", "css/draw-compact-controls.css", "css/draw-desktop-ui.css", "css/draw-live-session.css", "css/draw-normal-map.css", "css/draw-selection-features.css", "css/draw-text-panel.css", "css/draw-viewport.css", "css/project-workspace.css", "css/tool-direct.css", "js/creation/animation-controls.mjs", "js/creation/audio-entry.mjs", "js/creation/audio-page.mjs", "js/creation/color-panel.mjs", "js/creation/creation-camera.mjs", "js/creation/creation-modes.mjs", "js/creation/creation-runtime.mjs", "js/creation/draw-brush-settings.mjs", "js/creation/draw-button-content.mjs", "js/creation/draw-color-adjustment-panel.mjs", "js/creation/draw-desktop-ui.mjs", "js/creation/draw-entry.mjs", "js/creation/draw-lazy-panels.mjs", "js/creation/draw-live-session-panel.mjs", "js/creation/draw-music.mjs", "js/creation/draw-normal-map-panel.mjs", "js/creation/draw-page.mjs", "js/creation/draw-panel-dismissals.mjs", "js/creation/draw-selection-panel.mjs", "js/creation/draw-shortcuts.mjs", "js/creation/draw-text-panel.mjs", "js/creation/hidden-object-page.mjs", "js/creation/jigsaw-page.mjs", "js/creation/project-start-picker.mjs", "js/creation/project-workspace.mjs", "js/creation/pxd-ui.mjs", "js/creation/shared-project-settings.mjs", "js/creation/spot-difference-page.mjs", "js/creation/tool-project-import.mjs", "js/pixel-lens/app.mjs", "js/pixel-lens/entry.mjs", "js/tool-direct.mjs", "js/tool-shell.mjs"]);
  changed = changed.replace(/(["'`])([^"'`\s<>]+\.(?:mjs|js|css))(\?[^"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (!drawButtonLabelTargets.has(target)) return whole;
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, '$1rev=20261118-draw-button-label-1') : query + (query ? '&' : '?') + 'rev=20261118-draw-button-label-1';
    return `${quote}${path}${next}${quote}`;
  });
  // The result view now owns its own revision while retaining lazy shared ads.
  changed = changed.replace(/(["'`])([^"'`\s<>]+?\.mjs)(\?[^"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (target !== 'js/tool-result-view.mjs') return whole;
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, '$1rev=20261205-result-screen-ads-1') : query + (query ? '&' : '?') + 'rev=20261205-result-screen-ads-1';
    return `${quote}${path}${next}${quote}`;
  });
  // Keep this tool-panel release's existing versioned references coherent.
  const drawToolPanelTargets = new Set(["audio/index.html", "camera/index.html", "css/creation-modes.css", "css/draw-tool-picker.css", "draw/editor.html", "draw/index.html", "js/creation/creation-camera.mjs", "js/creation/creation-modes.mjs", "js/creation/creation-runtime.mjs", "js/creation/draw-entry.mjs", "js/tool-direct.mjs", "js/tool-shell.mjs"]);
  changed = changed.replace(/(["'`])([^"'`\s<>]+\.(?:mjs|js|css|html))\?([^"'`\s<>]*)\1/g, (whole, quote, path, query) => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (!drawToolPanelTargets.has(target) || !/(^|&)rev=/.test(query)) return whole;
    const revision = target === 'css/draw-tool-picker.css' ? '20261118-draw-text-contrast-1' : '20261118-draw-tool-panel-1';
    return `${quote}${path}?${query.replace(/(^|&)rev=[^&]*/, `$1rev=${revision}`)}${quote}`;
  });
  const workShelfTargets = new Set([
    'css/home-portal.css', 'css/profile-workspace.css',
    'js/home-portal.mjs', 'js/home-recent-projects.mjs', 'js/profile-work-shelf.mjs',
  ]);
  const outputPostDraftTargets = new Set([
    'css/conversion-unified-input.css', 'css/conversion-smart-ui.css', 'js/creation/conversion-entry.mjs', 'js/creation/conversion-smart-ui.mjs',
    'js/creation/conversion-workspace.mjs', 'js/creation/conversion-recovery-controller.mjs',
  ]);
  const sourceFirstTargets = new Set([
    'css/conversion-unified-input.css',
    'js/creation/conversion-entry.mjs', 'js/creation/conversion-smart-ui.mjs',
    'js/creation/conversion-unified-input.mjs', 'js/creation/conversion-result-surface.mjs', 'js/creation/conversion-workspace.mjs',
  ]);
  changed = changed.replace(/(["'`])([^"'`\s<>]+\.(?:mjs|css|js))\?([^"'`\s<>]*)\1/g, (whole, quote, path, query) => {
    if ((!path.startsWith('/') && !path.startsWith('.')) || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (target === 'js/creation/pixfind-play.mjs') return `${quote}${path}?${query.replace(/(^|&)rev=[^&]*/, '$1rev=20261128-pixfind-results-1')}${quote}`;
    if (['css/books.css', 'js/ads/shop-ad.mjs'].includes(target)) return `${quote}${path}?${query.replace(/(^|&)rev=[^&]*/, '$1rev=20261128-growing-catalog-1')}${quote}`;
    if (['js/creation/jigsaw-page.mjs', 'js/creation/jigsaw-arcade.mjs', 'css/creation-jigsaw.css', 'css/creation-puzzle-player.css', 'js/ads/shop-ad.mjs', 'js/books-catalog.mjs', 'css/books.css'].includes(target)) return `${quote}${path}?${query.replace(/(^|&)rev=[^&]*/, '$1rev=20261128-puzzle-catalog-1')}${quote}`;
    if (['js/page-navigation.mjs', 'js/public-navigation.mjs', 'js/site-header.mjs', 'css/site-header.css'].includes(target)) return `${quote}${path}?${query.replace(/(^|&)rev=[^&]*/, '$1rev=20261128-explore-shop-1')}${quote}`;
    if (['js/tool-entry-compat.js', 'js/tool-direct.mjs', 'js/tool-shell.mjs', 'js/creation/creation-runtime.mjs', 'js/creation/draw-entry.mjs', 'js/creation/draw-page.mjs', 'js/creation/project-start-picker.mjs', 'js/creation/project-workspace.mjs', 'js/ads/project-manager-ad.mjs', 'css/project-workspace.css', 'js/creation/project-gallery.mjs'].includes(target)) {
      const revision = ['js/tool-direct.mjs', 'js/tool-shell.mjs', 'js/creation/project-start-picker.mjs'].includes(target)
        ? '20261206-chooser-empty-ad-1' : '20261128-gallery-three-rows-1';
      return `${quote}${path}?${query.replace(/(^|&)rev=[^&]*/, `$1rev=${revision}`)}${quote}`;
    }
    if (['css/globe-navigation.css', 'js/explore-modes.mjs'].includes(target)) return `${quote}${path}?${query.replace(/(^|&)rev=[^&]*/, '$1rev=20261128-map-panels-2')}${quote}`;
    if (['js/social/app.mjs', 'js/ads/ordinary-ad-entry.mjs', 'js/ads/ordinary-ad-provider.mjs', 'css/social-explore.css'].includes(target))
      return `${quote}${path}?${query.replace(/(^|&)rev=[^&]*/, '$1rev=20261128-fixed-feed-banner-1')}${quote}`;
    if (['js/globe/prototype.mjs', 'js/globe/post-ui.mjs', 'js/globe/map-event-enhancements.mjs', 'js/globe/map-events.mjs'].includes(target)) return `${quote}${path}?${query.replace(/(^|&)rev=[^&]*/, '$1rev=20261128-map-panels-1')}${quote}`;
    if (target === 'js/social/api.mjs') return `${quote}${path}?${query.replace(/(^|&)rev=[^&]*/, '$1rev=20261128-growing-catalog-1')}${quote}`;
    if (!sourceFirstTargets.has(target) && !workShelfTargets.has(target) && !outputPostDraftTargets.has(target)) return whole;
    const revision = ['js/creation/conversion-entry.mjs', 'js/creation/conversion-smart-ui.mjs', 'js/creation/conversion-workspace.mjs'].includes(target) ? '20261209-output-no-placeholders-1' : outputPostDraftTargets.has(target) ? '20261128-output-post-draft-1' : workShelfTargets.has(target) ? '20261128-work-shelf-1' : '20261128-output-compact-rails-1';
    return `${quote}${path}?${query.replace(/(^|&)rev=[^&]*/, `$1rev=${revision}`)}${quote}`;
  });
  // Camera result actions and the music sample opener use this focused UI
  // release. Apply it after the shared revision families above.
  const cameraAudioUiTargets = new Set(["css/creation-modes.css", "css/tool-result-view.css", "js/creation/camera-placement-preview.mjs", "js/creation/creation-camera.mjs", "js/creation/creation-modes.mjs", "js/creation/creation-runtime.mjs", "js/creation/draw-entry.mjs", "js/creation/draw-music.mjs", "js/pixel-lens/app.mjs", "js/tool-direct.mjs", "js/tool-shell.mjs"]);
  changed = changed.replace(/(["'`])([^"'`\s<>]+\.(?:mjs|js|css|html))\?([^"'`\s<>]*)\1/g, (whole, quote, path, query) => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (!cameraAudioUiTargets.has(target) || !/(^|&)rev=/.test(query)) return whole;
    const revision = target === 'js/creation/creation-camera.mjs' ? '20261212-display-preview-budget-1' : target === 'css/creation-modes.css' ? '20261209-camera-instant-switch-1' : ['js/creation/camera-placement-preview.mjs', 'js/creation/creation-runtime.mjs', 'js/creation/draw-entry.mjs', 'js/tool-direct.mjs', 'js/tool-shell.mjs'].includes(target) ? '20261209-camera-instant-switch-1' : target === 'js/creation/creation-modes.mjs' ? '20261212-display-preview-budget-1' : '20261205-smart-camera-audio-ui-1';
    return `${quote}${path}?${query.replace(/(^|&)rev=[^&]*/, `$1rev=${revision}`)}${quote}`;
  });
  // The Draw startup layer restore fix must invalidate every parent entry URL.
  const drawDefaultLayerTargets = new Set(['css/draw-viewport.css', 'js/creation/draw-shortcuts.mjs', 'js/creation/animation-controls.mjs', 'js/creation/draw-page.mjs', 'js/creation/audio-page.mjs', 'js/creation/audio-entry.mjs', 'js/creation/creation-runtime.mjs', 'js/creation/draw-entry.mjs', 'js/tool-direct.mjs', 'js/tool-shell.mjs']);
  changed = changed.replace(/(["'`])([^"'`\s<>]+\.(?:mjs|js|css|html))\?([^"'`\s<>]*)\1/g, (whole, quote, path, query) => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (!drawDefaultLayerTargets.has(target) || !/(^|&)rev=/.test(query)) return whole;
    return `${quote}${path}?${query.replace(/(^|&)rev=[^&]*/, '$1rev=20261208-draw-shortcut-ux-1')}${quote}`;
  });
  const outputStartupGuardRevisions = new Map([
    ['js/creation/conversion-entry.mjs', '20261209-output-null-guard-1'],
    ['js/creation/conversion-smart-ui.mjs', '20261209-output-null-guard-1'],
    ['js/creation/conversion-workspace.mjs', '20261209-output-null-guard-1'],
    ['js/creation/conversion-stage.mjs', '20261209-output-null-guard-1'],
  ]);
  changed = changed.replace(/([\"'`])([^\"'`\s<>]+\.(?:mjs|js|css|html))(\?[^\"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    const revision = outputStartupGuardRevisions.get(target);
    if (!revision) return whole;
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, '$1rev=' + revision) : query + (query ? '&' : '?') + 'rev=' + revision;
    return `${quote}${path}${next}${quote}`;
  });
  const audioDesktopWorkspaceRevision = '20261209-workspace-height-guard-1';
  const audioDesktopWorkspaceTargets = new Set([
    'css/draw-desktop-ui.css', 'js/creation/draw-desktop-ui.mjs', 'js/creation/draw-selection-panel.mjs',
    'js/creation/draw-page.mjs', 'js/creation/creation-runtime.mjs',
    'js/creation/draw-entry.mjs', 'js/tool-direct.mjs', 'js/tool-shell.mjs',
  ]);
  changed = changed.replace(/(["'`])([^"'`\s<>]+\.(?:mjs|js|css|html))(\?[^"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    if (!audioDesktopWorkspaceTargets.has(target)) return whole;
    const next = /[?&]rev=/.test(query)
      ? query.replace(/([?&])rev=[^&]*/, `$1rev=${audioDesktopWorkspaceRevision}`)
      : query + (query ? '&' : '?') + `rev=${audioDesktopWorkspaceRevision}`;
    return `${quote}${path}${next}${quote}`;
  });
  // Final canonical pass reads the repository manifest so older historical
  // release groups above cannot overwrite a newer module revision.
  changed = changed.replace(/([\"'`])([^\"'`\s<>]+\.(?:mjs|js|css))(\?[^\"'`\s<>]*)?\1/g, (whole, quote, path, query = '') => {
    if (!path.startsWith('/') && !path.startsWith('.') || path.startsWith('//')) return whole;
    const target = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(relative(root, file)), path));
    const revision = cacheRevisions[target];
    if (!revision || /[?&]attempt=/.test(query)) return whole;
    const next = /[?&]rev=/.test(query) ? query.replace(/([?&])rev=[^&]*/, `$1rev=${revision}`) : query + (query ? '&' : '?') + `rev=${revision}`;
    return `${quote}${path}${next}${quote}`;
  });
  return changed;
}

const files = (await walk(root)).sort();
const changedFiles = [];
for (const file of files) {
  const before = await readFile(file, 'utf8');
  const after = normalize(before, file);
  if (before === after) continue;
  changedFiles.push(relative(root, file));
  if (!checkOnly) await writeFile(file, after);
}

if (checkOnly && changedFiles.length) {
  process.stderr.write(`Noncanonical module URLs remain in ${changedFiles.length} files:\n${changedFiles.join('\n')}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`${checkOnly ? 'Canonical URLs verified' : `Normalized ${changedFiles.length} files`} (${files.length} source files scanned).\n`);
}
