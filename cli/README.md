# iconfont-js-cli

Look up existing symbols or generate an Ant Design `createFromIconfontCN` compatible `iconfont.js` from local SVG files.

## Search existing icons (0.2.0+)

Keep a local catalog such as `iconfont.config.json` in the consuming project, not in this package. List one file per loaded sprite, not identical web and desktop copies. `inputs` are relative to the config. `uses` is optional: add a record per non-obvious use of a symbol, not a copy of the entire library.

```json
{
  "inputs": ["public/iconfont.js", "public/iconfont-js/iconfont.js"],
  "uses": [
    {"type":"icon-X", "scene":"关闭弹窗", "at":"Dialog.tsx", "aliases":["close", "叉号"]}
  ]
}
```

```bash
iconfont-js-cli search --config iconfont.config.json --query '关闭 弹窗' --preview matches.html
```

Read-only unless `--preview` is given, which creates a **new** offline HTML file in the current directory or at the specified path. Existing files are never replaced. The preview uses the original shapes as static images, not application styling, transforms or animation. No input script is executed. Use trusted local project assets.

`search` supports this CLI's generated `var svgSprite` scripts and the classic `window._iconfont_svg_string_…='<svg>…</svg>'` export with literal double-quoted symbol IDs. It does not evaluate arbitrary JS, inspect a running page, infer call sites or index standalone files. JSON stdout contains `type`, `input`, optional generated `source`, and matched `uses`. Without a query it lists the catalog. All terms must match the type, source or a single use (case insensitive); split Chinese phrases into words as needed. No results is `[]`, **not** evidence that the design is missing. Duplicate symbols, unknown labels, unsupported files and missing inputs are errors. `visualize` remains specific to generated scripts with metadata.

## Usage

```bash
npx iconfont-js-cli generate --input ./src/assets/icons --visualize
```

Default output:

```text
public/iconfont-js/iconfont.js
public/iconfont-js/preview.html
```

Use it in a frontend project:

```ts
import { createFromIconfontCN } from '@ant-design/icons';

const IconFont = createFromIconfontCN({
  scriptUrl: '/iconfont-js/iconfont.js',
});

export default IconFont;
```

Render icons by generated type:

```tsx
<IconFont type="icon-add-user" />
```

## Commands

```bash
iconfont-js-cli generate --input <svg-dir> [--output public/iconfont-js] [--visualize]
iconfont-js-cli visualize --input <iconfont-js-file>
```

Options:

- `--input <path>`: required SVG directory for `generate`, required JS file for `visualize`.
- `--output <dir>`: output directory. Defaults to `public/iconfont-js`.
- `--file <name>`: output filename. Defaults to `iconfont.js` for generate and `preview.html` for visualize.
- `--prefix <prefix>`: icon type prefix. Defaults to `icon`.
- `--warn-size-kb <n>`: warn when an SVG is larger than this. Defaults to `50`.
- `--max-size-kb <n>`: skip when an SVG is larger than this. Defaults to `100`.
- `--visualize`: generate `preview.html` after `generate`.

## Size Policy

SVG files over `50 KiB` are included with warnings. SVG files over `100 KiB` are skipped by default. Raise the limit only when complex SVG icons are intentional:

```bash
iconfont-js-cli generate --input ./icons --max-size-kb 200 --visualize
```

## Type Naming

Icon types are generated from filenames:

- `add-user.svg` -> `icon-add-user`
- `user_profile.svg` -> `icon-user-profile`

Duplicate generated types fail the command so runtime symbols are not overwritten.
