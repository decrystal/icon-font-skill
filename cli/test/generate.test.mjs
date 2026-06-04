import { strict as assert } from 'node:assert';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { runCli } from '../src/cli.mjs';
import { generateIconfont } from '../src/generate.mjs';
import { parseIconfontMetadata } from '../src/iconfont-script.mjs';

async function createTempDir() {
  return mkdtemp(path.join(tmpdir(), 'iconfont-generate-test-'));
}

async function writeSvg(filePath, body, attrs = 'viewBox="0 0 24 24"') {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `<svg ${attrs} xmlns="http://www.w3.org/2000/svg">${body}</svg>`);
}

test('generateIconfont writes default compatible iconfont runtime with metadata', async () => {
  const dir = await createTempDir();
  const output = path.join(dir, 'public', 'iconfont-js');
  await writeSvg(path.join(dir, 'icons', 'add-user.svg'), '<path d="M0 0h24v24z"/>');

  const result = await generateIconfont({
    input: path.join(dir, 'icons'),
    output,
    file: 'iconfont.js',
    prefix: 'icon',
    warnSizeKb: 50,
    maxSizeKb: 100,
    visualize: false,
  });

  const script = await readFile(path.join(output, 'iconfont.js'), 'utf8');
  const metadata = parseIconfontMetadata(script);

  assert.equal(result.outputFile, path.join(output, 'iconfont.js'));
  assert.equal(result.icons.length, 1);
  assert.match(script, /__iconfont_js_cli_sprite__/);
  assert.match(script, /<symbol id=\\"icon-add-user\\" viewBox=\\"0 0 24 24\\">/);
  assert.match(script, /existing\.parentNode\.removeChild\(existing\)/);
  assert.equal(script.trim().split('\n').length, 1);
  assert.doesNotMatch(script, /\n\s{2,}/);
  assert.deepEqual(metadata.icons.map((icon) => icon.type), ['icon-add-user']);
  assert.equal(metadata.icons[0].source, 'add-user.svg');
});

test('generateIconfont writes symbol paint attributes for outline icons', async () => {
  const dir = await createTempDir();
  const output = path.join(dir, 'public', 'iconfont-js');
  await writeSvg(
    path.join(dir, 'icons', 'theme-sun.svg'),
    '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M2 12h2M20 12h2"></path>',
  );

  await generateIconfont({
    input: path.join(dir, 'icons'),
    output,
    file: 'iconfont.js',
    prefix: 'icon',
    warnSizeKb: 50,
    maxSizeKb: 100,
    visualize: false,
  });

  const script = await readFile(path.join(output, 'iconfont.js'), 'utf8');

  assert.match(script, /<symbol id=\\"icon-theme-sun\\" viewBox=\\"0 0 24 24\\" fill=\\"none\\" stroke=\\"currentColor\\" stroke-width=\\"1.8\\" stroke-linecap=\\"round\\" stroke-linejoin=\\"round\\">/);
});

test('generateIconfont fails on duplicate generated icon types', async () => {
  const dir = await createTempDir();
  await writeSvg(path.join(dir, 'icons', 'add-user.svg'), '<path d="M0 0h1v1z"/>');
  await writeSvg(path.join(dir, 'icons', 'add_user.svg'), '<path d="M0 0h2v2z"/>');

  await assert.rejects(
    () => generateIconfont({
      input: path.join(dir, 'icons'),
      output: path.join(dir, 'out'),
      file: 'iconfont.js',
      prefix: 'icon',
      warnSizeKb: 50,
      maxSizeKb: 100,
      visualize: false,
    }),
    /Duplicate icon type: icon-add-user/,
  );
});

test('generateIconfont fails when no svg files are accepted', async () => {
  const dir = await createTempDir();
  await mkdir(path.join(dir, 'icons'));
  await writeFile(path.join(dir, 'icons', 'readme.txt'), 'no icons');

  await assert.rejects(
    () => generateIconfont({
      input: path.join(dir, 'icons'),
      output: path.join(dir, 'out'),
      file: 'iconfont.js',
      prefix: 'icon',
      warnSizeKb: 50,
      maxSizeKb: 100,
      visualize: false,
    }),
    /No accepted SVG files/,
  );
});

test('generateIconfont reports skipped oversized svg files', async () => {
  const dir = await createTempDir();
  const repeated = '<path d="M0 0h1v1z"/>'.repeat(1200);
  await writeSvg(path.join(dir, 'icons', 'small.svg'), '<path d="M0 0h1v1z"/>');
  await writeSvg(path.join(dir, 'icons', 'too-big.svg'), repeated);

  const result = await generateIconfont({
    input: path.join(dir, 'icons'),
    output: path.join(dir, 'out'),
    file: 'iconfont.js',
    prefix: 'icon',
    warnSizeKb: 1,
    maxSizeKb: 10,
    visualize: false,
  });

  assert.deepEqual(result.icons.map((icon) => icon.type), ['icon-small']);
  assert.equal(result.skipped.length, 1);
  assert.match(result.skipped[0].reason, /exceeds max size/);
});

test('custom max-size-kb accepts larger svg files', async () => {
  const dir = await createTempDir();
  const repeated = '<path d="M0 0h1v1z"/>'.repeat(1200);
  await writeSvg(path.join(dir, 'icons', 'larger.svg'), repeated);

  const result = await generateIconfont({
    input: path.join(dir, 'icons'),
    output: path.join(dir, 'out'),
    file: 'iconfont.js',
    prefix: 'icon',
    warnSizeKb: 1,
    maxSizeKb: 100,
    visualize: false,
  });

  assert.equal(result.icons[0].type, 'icon-larger');
  assert.ok(result.icons[0].warnings.length > 0);
});

test('runCli dispatches generate with real handlers', async () => {
  const dir = await createTempDir();
  const input = path.join(dir, 'icons');
  const output = path.join(dir, 'public', 'iconfont-js');
  await writeSvg(path.join(input, 'home.svg'), '<path d="M0 0h24v24z"/>');
  const stdout = [];
  const stderr = [];

  const exitCode = await runCli(
    ['generate', '--input', input, '--output', output],
    {
      stdout: (message) => stdout.push(String(message)),
      stderr: (message) => stderr.push(String(message)),
    },
  );

  const outputStat = await stat(path.join(output, 'iconfont.js'));
  assert.equal(exitCode, 0);
  assert.ok(outputStat.isFile());
  assert.match(stdout.join('\n'), /Generated 1 icons/);
  assert.equal(stderr.join(''), '');
});
