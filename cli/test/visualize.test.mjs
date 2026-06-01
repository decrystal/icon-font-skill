import { strict as assert } from 'node:assert';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { runCli } from '../src/cli.mjs';
import { generateIconfont } from '../src/generate.mjs';
import { renderPreviewHtml, writePreviewFromScript } from '../src/visualize.mjs';

async function createTempDir() {
  return mkdtemp(path.join(tmpdir(), 'iconfont-visualize-test-'));
}

async function writeSvg(filePath, body, attrs = 'viewBox="0 0 24 24"') {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `<svg ${attrs} xmlns="http://www.w3.org/2000/svg">${body}</svg>`);
}

test('renderPreviewHtml includes search, icon labels, source names, and warning badges', () => {
  const html = renderPreviewHtml({
    version: 1,
    spriteId: '__iconfont_js_cli_sprite__',
    icons: [
      {
        type: 'icon-large',
        source: 'large.svg',
        sizeBytes: 60000,
        warnings: ['File size 58.6 KiB exceeds warning threshold 50 KiB'],
      },
    ],
    skipped: [],
  }, {
    scriptFileName: 'iconfont.js',
  });

  assert.match(html, /<input[^>]+id="iconfont-preview-search"/);
  assert.match(html, /icon-large/);
  assert.match(html, /large\.svg/);
  assert.match(html, /warning-badge/);
  assert.match(html, /<script src="\.\/iconfont\.js"><\/script>/);
});

test('writePreviewFromScript generates preview.html from generated iconfont.js', async () => {
  const dir = await createTempDir();
  const input = path.join(dir, 'icons');
  const output = path.join(dir, 'public', 'iconfont-js');
  await writeSvg(path.join(input, 'home.svg'), '<path d="M0 0h24v24z"/>');
  await generateIconfont({
    input,
    output,
    file: 'iconfont.js',
    prefix: 'icon',
    warnSizeKb: 50,
    maxSizeKb: 100,
    visualize: false,
  });

  const result = await writePreviewFromScript({
    input: path.join(output, 'iconfont.js'),
    file: 'preview.html',
  });
  const html = await readFile(path.join(output, 'preview.html'), 'utf8');

  assert.equal(result.outputFile, path.join(output, 'preview.html'));
  assert.match(html, /icon-home/);
  assert.match(html, /home\.svg/);
});

test('runCli visualize dispatches real preview generation', async () => {
  const dir = await createTempDir();
  const input = path.join(dir, 'icons');
  const output = path.join(dir, 'public', 'iconfont-js');
  await writeSvg(path.join(input, 'settings.svg'), '<path d="M0 0h24v24z"/>');
  await generateIconfont({
    input,
    output,
    file: 'iconfont.js',
    prefix: 'icon',
    warnSizeKb: 50,
    maxSizeKb: 100,
    visualize: false,
  });
  const stdout = [];
  const stderr = [];

  const exitCode = await runCli(
    ['visualize', '--input', path.join(output, 'iconfont.js')],
    {
      stdout: (message) => stdout.push(String(message)),
      stderr: (message) => stderr.push(String(message)),
    },
  );

  const previewStat = await stat(path.join(output, 'preview.html'));
  assert.equal(exitCode, 0);
  assert.ok(previewStat.isFile());
  assert.match(stdout.join('\n'), /Generated preview/);
  assert.equal(stderr.join(''), '');
});

test('runCli generate --visualize writes iconfont.js and preview.html', async () => {
  const dir = await createTempDir();
  const input = path.join(dir, 'icons');
  const output = path.join(dir, 'public', 'iconfont-js');
  await writeSvg(path.join(input, 'search.svg'), '<path d="M0 0h24v24z"/>');

  const exitCode = await runCli(
    ['generate', '--input', input, '--output', output, '--visualize'],
    {
      stdout: () => {},
      stderr: () => {},
    },
  );

  assert.equal(exitCode, 0);
  assert.ok((await stat(path.join(output, 'iconfont.js'))).isFile());
  assert.ok((await stat(path.join(output, 'preview.html'))).isFile());
});
