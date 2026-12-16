import { strict as assert } from 'node:assert';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runCli } from '../src/cli.mjs';
import { renderIconfontScript } from '../src/iconfont-script.mjs';

async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'lookup-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const config = path.join(dir, 'icons.json');
  const legacy = `window._iconfont_svg_string_7='<svg><symbol id="icon-X" viewBox="0 0 16 16"><path d="M2 2l12 12"/></symbol></svg>';throw new Error('never execute');`;
  const generated = renderIconfontScript({ icons: [{ type: 'icon-panel', source: 'panel.svg', viewBox: '0 0 24 24', symbolAttrs: {fill:'none'}, body: '<path stroke="currentColor" d="M1 1h10"/>' }], skipped: [] });
  await writeFile(path.join(dir, 'a.js'), legacy);
  await writeFile(path.join(dir, 'b.js'), generated);
  const uses = [
    { type: 'icon-X', scene: '关闭弹窗', at: 'Dialog.tsx', aliases: ['叉号', 'close'] },
    { type: 'icon-X', scene: '关闭工具栏', at: 'Toolbar.tsx' },
  ];
  const save = (inputs, items = uses) => writeFile(config, JSON.stringify({inputs, uses: items}));
  await save(['a.js','b.js']);
  return { dir, config, save, legacy, preview: path.join(dir, 'matches.html') };
}

async function run(...args) {
  let out = '', error = '';
  const code = await runCli(['search', ...args], {stdout: s => out += s, stderr: s => error += s});
  return {code, error, rows: out ? JSON.parse(out) : []};
}

test('search reads both formats as data, respects case in results and separates uses', async t => {
  const {config} = await fixture(t);
  const list = await run('--config', config);
  assert.equal(list.code, 0, list.error);
  assert.deepEqual(list.rows.map(x => x.type), ['icon-X','icon-panel']);
  assert.equal(list.rows[0].uses.length, 2);
  const search = q => run('--config', config, '--query', q);
  for (const q of ['叉号', '关闭 弹窗', 'CLOSE', 'Dialog.tsx']) {
    const {rows} = await search(q);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].type, 'icon-X');
    assert.deepEqual(rows[0].uses.map(u => u.at), ['Dialog.tsx']);
  }
  assert.equal((await search('panel.svg')).rows[0].input, 'b.js');
  assert.equal((await search('icon-x')).rows[0].type, 'icon-X');
  assert.deepEqual((await search('叉号 工具栏')).rows, []);
  assert.deepEqual(await search('未知'), {code:0, error:'', rows:[]});
});

test('preview is standalone, escaped and never overwrites input or existing output', async t => {
  const {dir, config, save, preview, legacy} = await fixture(t);
  await save(['a.js','b.js'], [{type:'icon-X', scene:'<script>hi</script>', at:'dialog'}]);
  const args = ['--config', config, '--preview'];
  assert.equal((await run(...args, preview)).code, 0);
  const html = await readFile(preview, 'utf8');
  assert.doesNotMatch(html, /<script|never execute/);
  assert.match(html, /&lt;script&gt;/);
  const images = [...html.matchAll(/data:image\/svg\+xml;base64,([^"]+)/g)].map(m => Buffer.from(m[1], 'base64').toString());
  assert.equal(images.length, 2);
  assert.match(images[0], /viewBox="0 0 16 16"/);
  assert.match(images[1], /fill="none"/);
  assert.match(images[1], /stroke="currentColor"/);
  assert.equal((await run(...args, preview)).code, 1);
  assert.equal((await run(...args, path.join(dir, 'a.js'))).code, 1);
  assert.equal(await readFile(path.join(dir, 'a.js'), 'utf8'), legacy);
});

test('search reports missing input, stale labels, duplicate ids and unsupported formats', async t => {
  const {config, dir, save, legacy} = await fixture(t);
  assert.match((await run()).error, /--config/);
  assert.match((await run('--config', config, '--query')).error, /--query/);
  assert.match((await run('--config', config, '--output', 'other')).error, /--output/);
  const check = async (re) => {
    const result = await run('--config', config);
    assert.equal(result.code, 1); assert.match(result.error, re);
  };
  await save([]); await check(/inputs/);
  await save(['missing.js']); await check(/missing.js/);
  await save(['b.js']); await check(/icon-X/);
  await save(['b.js'], [{type:'icon-panel',scene:'a',at:'b',aliases:'bad'}]); await check(/aliases/);
  await save(['a.js','a.js']); await check(/Duplicate.*icon-X/);
  await save(['a.js']);
  for (const bad of ['not an iconfont', legacy.replace('id=', 'data-id='), legacy.replace('</symbol>', '')]) {
    await writeFile(path.join(dir, 'a.js'), bad); await check(/a.js/);
  }
});
