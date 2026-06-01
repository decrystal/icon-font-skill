import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

import { writeTextFile } from './fs-utils.mjs';
import { parseIconfontMetadata } from './iconfont-script.mjs';

export function renderPreviewHtml(metadata, options = {}) {
  const scriptFileName = options.scriptFileName ?? 'iconfont.js';
  const icons = metadata.icons ?? [];
  const skipped = metadata.skipped ?? [];

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Iconfont Preview</title>
  <style>
    :root { color-scheme: light; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    body { margin: 0; color: #1f2937; background: #f8fafc; }
    header { padding: 24px 32px 16px; background: #ffffff; border-bottom: 1px solid #e5e7eb; }
    h1 { margin: 0 0 12px; font-size: 24px; line-height: 1.2; }
    #iconfont-preview-search { width: min(480px, 100%); box-sizing: border-box; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 14px; }
    main { padding: 24px 32px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; }
    .icon-card { min-height: 132px; padding: 14px; border: 1px solid #e5e7eb; border-radius: 8px; background: #ffffff; display: flex; flex-direction: column; gap: 8px; }
    .icon-preview { width: 32px; height: 32px; color: #111827; fill: currentColor; }
    .icon-type { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; overflow-wrap: anywhere; }
    .icon-source, .icon-size { color: #64748b; font-size: 12px; overflow-wrap: anywhere; }
    .warning-badge { align-self: flex-start; border-radius: 999px; padding: 3px 8px; font-size: 12px; color: #92400e; background: #fef3c7; }
    .skipped { margin-top: 28px; }
    .skipped li { margin: 6px 0; }
  </style>
  <script src="./${escapeHtmlAttr(scriptFileName)}"></script>
</head>
<body>
  <header>
    <h1>Iconfont Preview</h1>
    <input id="iconfont-preview-search" type="search" placeholder="Search icon type or source" aria-label="Search icons">
  </header>
  <main>
    <section class="grid" id="icon-grid">
      ${icons.map(renderIconCard).join('\n      ')}
    </section>
    ${skipped.length > 0 ? renderSkipped(skipped) : ''}
  </main>
  <script>
    var search = document.getElementById('iconfont-preview-search');
    var cards = Array.prototype.slice.call(document.querySelectorAll('.icon-card'));
    search.addEventListener('input', function () {
      var query = search.value.trim().toLowerCase();
      cards.forEach(function (card) {
        card.hidden = query && !card.dataset.search.includes(query);
      });
    });
    window.__iconfontPreviewReady = true;
  </script>
</body>
</html>
`;
}

export async function writePreviewFromScript(options) {
  await assertInputFile(options.input);
  const scriptText = await readFile(options.input, 'utf8');
  const metadata = parseIconfontMetadata(scriptText);
  const outputDir = options.output ?? path.dirname(options.input);
  const outputFile = path.join(outputDir, options.file ?? 'preview.html');
  const html = renderPreviewHtml(metadata, {
    scriptFileName: path.basename(options.input),
  });
  await writeTextFile(outputFile, html);
  return {
    outputFile,
    metadata,
  };
}

export async function runVisualizeCommand(options, io) {
  const result = await writePreviewFromScript(options);
  io.stdout(`Generated preview to ${result.outputFile}`);
  return result;
}

async function assertInputFile(input) {
  let inputStat;
  try {
    inputStat = await stat(input);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`Input path does not exist: ${input}`);
    }
    throw error;
  }

  if (!inputStat.isFile()) {
    throw new Error(`Input path is not a file: ${input}`);
  }
}

function renderIconCard(icon) {
  const search = `${icon.type} ${icon.source}`.toLowerCase();
  return `<article class="icon-card" data-search="${escapeHtmlAttr(search)}">
        <svg class="icon-preview" aria-hidden="true"><use href="#${escapeHtmlAttr(icon.type)}" xlink:href="#${escapeHtmlAttr(icon.type)}"></use></svg>
        <div class="icon-type">${escapeHtml(icon.type)}</div>
        <div class="icon-source">${escapeHtml(icon.source)}</div>
        <div class="icon-size">${formatBytes(icon.sizeBytes)}</div>
        ${icon.warnings?.length ? `<div class="warning-badge" title="${escapeHtmlAttr(icon.warnings.join('; '))}">warning</div>` : ''}
      </article>`;
}

function renderSkipped(skipped) {
  return `<section class="skipped">
      <h2>Skipped files</h2>
      <ul>
        ${skipped.map((item) => `<li><code>${escapeHtml(item.source)}</code>: ${escapeHtml(item.reason)}</li>`).join('\n        ')}
      </ul>
    </section>`;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '';
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeHtmlAttr(value) {
  return escapeHtml(value);
}
