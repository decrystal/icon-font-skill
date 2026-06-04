import { strict as assert } from 'node:assert';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { listSvgFiles } from '../src/fs-utils.mjs';
import {
  assertUniqueIconTypes,
  parseSvgFile,
  toIconType,
} from '../src/svg.mjs';

async function createTempDir() {
  return mkdtemp(path.join(tmpdir(), 'iconfont-svg-test-'));
}

function svgWithBody(body, attrs = 'viewBox="0 0 24 24"') {
  return `<svg ${attrs} xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}

test('toIconType normalizes filenames to prefixed kebab-case', () => {
  assert.equal(toIconType('add-user.svg', 'icon'), 'icon-add-user');
  assert.equal(toIconType('user_profile.svg', 'icon'), 'icon-user-profile');
  assert.equal(toIconType('Icon Home.svg', 'icon'), 'icon-icon-home');
  assert.equal(toIconType('24/Arrow.Left.svg', 'app'), 'app-arrow-left');
});

test('listSvgFiles recursively returns sorted svg files only', async () => {
  const dir = await createTempDir();
  await mkdir(path.join(dir, 'nested'));
  await writeFile(path.join(dir, 'b.svg'), svgWithBody('<path d="M0 0h1v1z"/>'));
  await writeFile(path.join(dir, 'a.txt'), 'not svg');
  await writeFile(path.join(dir, 'nested', 'a.SVG'), svgWithBody('<path d="M0 0h2v2z"/>'));

  const files = await listSvgFiles(dir);

  assert.deepEqual(
    files.map((file) => path.relative(dir, file)),
    ['b.svg', path.join('nested', 'a.SVG')],
  );
});

test('parseSvgFile accepts icons over warning threshold and flags a warning', async () => {
  const dir = await createTempDir();
  const repeated = '<path d="M0 0h1v1z"/>'.repeat(1600);
  const file = path.join(dir, 'large.svg');
  await writeFile(file, svgWithBody(repeated));

  const result = await parseSvgFile(file, {
    inputDir: dir,
    prefix: 'icon',
    warnSizeKb: 10,
    maxSizeKb: 100,
  });

  assert.equal(result.status, 'accepted');
  assert.equal(result.icon.type, 'icon-large');
  assert.ok(result.icon.sizeBytes > 10 * 1024);
  assert.ok(result.icon.warnings.some((warning) => /exceeds warning threshold/.test(warning)));
});

test('parseSvgFile skips icons over max threshold', async () => {
  const dir = await createTempDir();
  const repeated = '<path d="M0 0h1v1z"/>'.repeat(3000);
  const file = path.join(dir, 'too-big.svg');
  await writeFile(file, svgWithBody(repeated));

  const result = await parseSvgFile(file, {
    inputDir: dir,
    prefix: 'icon',
    warnSizeKb: 1,
    maxSizeKb: 10,
  });

  assert.equal(result.status, 'skipped');
  assert.match(result.reason, /exceeds max size/);
});

test('parseSvgFile derives viewBox from numeric width and height', async () => {
  const dir = await createTempDir();
  const file = path.join(dir, 'fallback.svg');
  await writeFile(file, svgWithBody('<path d="M0 0h12v16z"/>', 'width="12" height="16"'));

  const result = await parseSvgFile(file, {
    inputDir: dir,
    prefix: 'icon',
    warnSizeKb: 50,
    maxSizeKb: 100,
  });

  assert.equal(result.status, 'accepted');
  assert.equal(result.icon.viewBox, '0 0 12 16');
  assert.ok(result.icon.warnings.some((warning) => /Derived viewBox/.test(warning)));
});

test('parseSvgFile preserves safe root presentation attributes for symbols', async () => {
  const dir = await createTempDir();
  const file = path.join(dir, 'stroke-root.svg');
  await writeFile(
    file,
    svgWithBody(
      '<path d="M4 12h16"/>',
      'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" onclick="alert(1)"',
    ),
  );

  const result = await parseSvgFile(file, {
    inputDir: dir,
    prefix: 'icon',
    warnSizeKb: 50,
    maxSizeKb: 100,
  });

  assert.equal(result.status, 'accepted');
  assert.deepEqual(result.icon.symbolAttrs, {
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
});

test('parseSvgFile adds outline fallback for CSS-styled open-path icons', async () => {
  const dir = await createTempDir();
  const file = path.join(dir, 'theme-sun.svg');
  await writeFile(
    file,
    svgWithBody('<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M2 12h2M20 12h2"></path>'),
  );

  const result = await parseSvgFile(file, {
    inputDir: dir,
    prefix: 'icon',
    warnSizeKb: 50,
    maxSizeKb: 100,
  });

  assert.equal(result.status, 'accepted');
  assert.deepEqual(result.icon.symbolAttrs, {
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
});

test('parseSvgFile keeps no-paint closed path icons as filled icons', async () => {
  const dir = await createTempDir();
  const file = path.join(dir, 'filled-square.svg');
  await writeFile(file, svgWithBody('<path d="M2 2h20v20H2z"></path>'));

  const result = await parseSvgFile(file, {
    inputDir: dir,
    prefix: 'icon',
    warnSizeKb: 50,
    maxSizeKb: 100,
  });

  assert.equal(result.status, 'accepted');
  assert.deepEqual(result.icon.symbolAttrs, {});
});

test('parseSvgFile strips unsafe elements, event attributes, and external references', async () => {
  const dir = await createTempDir();
  const file = path.join(dir, 'unsafe.svg');
  await writeFile(
    file,
    svgWithBody(`
      <script>alert(1)</script>
      <foreignObject><div>bad</div></foreignObject>
      <path onclick="alert(1)" onmouseover='alert(2)' href="https://example.com/x" d="M0 0h1v1z"/>
      <use xlink:href="http://example.com/icon.svg#bad"/>
      <path fill="url(#local-gradient)" d="M1 1h1v1z"/>
    `),
  );

  const result = await parseSvgFile(file, {
    inputDir: dir,
    prefix: 'icon',
    warnSizeKb: 50,
    maxSizeKb: 100,
  });

  assert.equal(result.status, 'accepted');
  assert.doesNotMatch(result.icon.body, /<script|foreignObject|onclick|onmouseover|https:\/\/|http:\/\//);
  assert.match(result.icon.body, /url\(#local-gradient\)/);
});

test('assertUniqueIconTypes fails on duplicate generated types', () => {
  assert.throws(
    () => assertUniqueIconTypes([
      { type: 'icon-add-user', source: 'add-user.svg' },
      { type: 'icon-add-user', source: 'add_user.svg' },
    ]),
    /Duplicate icon type: icon-add-user/,
  );
});
