import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseIconfontMetadata } from './iconfont-script.mjs';

// Read static strings only. Never import, eval or load a supplied script in the preview.
function readSymbols(text, input) {
  const generated = text.match(/\bvar\s+svgSprite\s*=\s*("(?:[^"\\]|\\.)*")\s*;/);
  const legacy = text.match(/\bwindow\._iconfont_svg_string_[\w$]+\s*=\s*'(<svg\b[^']*<\/svg>)'/);
  const svg = generated ? JSON.parse(generated[1]) : legacy?.[1];
  if (!svg) throw new Error(`Unsupported iconfont format: ${input}`);
  const sources = new Map();
  if (generated) {
    for (const icon of parseIconfontMetadata(text).icons) sources.set(icon.type, icon.source);
  }
  const icons = [];
  for (const [, attrs, body] of svg.matchAll(/<symbol\b([^>]*)>([\s\S]*?)<\/symbol>/g)) {
    const id = attrs.match(/\sid="([\w.:-]+)"/);
    if (!id || (generated && !sources.has(id[1]))) throw new Error(`Invalid symbol in ${input}`);
    const type = id[1];
    const image = `<svg xmlns="http://www.w3.org/2000/svg"${attrs.replace(id[0], '')}>${body}</svg>`;
    icons.push({ type, input, source: sources.get(type), uses: [], image });
  }
  if (!icons.length || icons.length !== svg.match(/<symbol\b/g)?.length || (generated && sources.size !== icons.length)) {
    throw new Error(`Incomplete symbol list in ${input}`);
  }
  return icons;
}

const hasText = value => typeof value === 'string' && value.trim().length > 0;

async function readCatalog(config) {
  const { inputs, uses = [] } = JSON.parse(await readFile(config, 'utf8'));
  if (!Array.isArray(inputs) || !inputs.length || !inputs.every(hasText)) throw new Error('Expected nonempty inputs array');
  if (!Array.isArray(uses)) throw new Error('Expected uses array');
  const icons = new Map();
  for (const input of inputs) {
    const text = await readFile(path.resolve(path.dirname(config), input), 'utf8');
    for (const icon of readSymbols(text, input)) {
      const prior = icons.get(icon.type);
      if (prior) throw new Error(`Duplicate icon type: ${icon.type} (${prior.input}, ${input})`);
      icons.set(icon.type, icon);
    }
  }
  for (const {type, scene, at, aliases = []} of uses) {
    if (![type, scene, at].every(hasText) || !Array.isArray(aliases) || !aliases.every(hasText)) {
      throw new Error('Each use needs type, scene, at and optional string array aliases');
    }
    const icon = icons.get(type);
    if (!icon) throw new Error(`Unknown icon type in uses: ${type}`);
    icon.uses.push({scene, at, aliases});
  }
  return [...icons.values()];
}

function search(icons, query) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return icons.flatMap(icon => {
    const matches = (...fields) => {
      const haystack = [icon.type, icon.source, ...fields].join(' ').toLowerCase();
      return terms.every(term => haystack.includes(term));
    };
    // Never combine unrelated uses of the same glyph to satisfy one query.
    const uses = icon.uses.filter(use => matches(use.scene, use.at, ...use.aliases));
    return matches() || uses.length ? [{ ...icon, uses }] : [];
  });
}

function preview(icons) {
  const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const cards = icons.map(icon => `<article>
    <img width="42" height="42" alt="" src="data:image/svg+xml;base64,${Buffer.from(icon.image).toString('base64')}">
    <strong>${escape(icon.type)}</strong><small>${escape(icon.input)}</small>
    ${icon.uses.map(use => `<p>${escape(use.scene)}<small>${escape(use.at)}</small></p>`).join('')}
  </article>`);
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>Icon matches</title><style>
body{font:16px/1.5 system-ui;margin:4vw;color:#172238}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(270px,100%),1fr));gap:16px}
article{border:1px solid #d7d8dd;padding:20px;border-radius:12px;overflow-wrap:anywhere}strong,small{display:block}small{color:#506079}p{margin:12px 0 0}
</style><h1>Icon matches (${cards.length})</h1><main>${cards.join('\n')}</main>`;
}

export async function runSearchCommand(args, io) {
  if (!args.values.config) throw new Error('Missing required option: --config');
  for (const flag of args.flags) throw new Error(`Missing value: --${flag}`);
  for (const key of Object.keys(args.values)) {
    if (!['config', 'query', 'preview'].includes(key)) throw new Error(`Unknown option: --${key}`);
  }
  if (args.positionals.length !== 1) throw new Error('Quote multi-word --query values');
  const {config, query = '', preview: file} = args.values;
  const matches = search(await readCatalog(config), query);
  if (file) {
    if (!/\.html$/i.test(file)) throw new Error('Expected a new .html file for --preview');
    await writeFile(file, preview(matches), {flag:'wx'});
  }
  io.stdout(JSON.stringify(matches.map(({image, ...row}) => row), null, 2));
}
