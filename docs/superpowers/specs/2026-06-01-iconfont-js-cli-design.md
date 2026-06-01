# Iconfont JS CLI Skill Design

## Goal

Create a Codex skill plus a public npm CLI named `iconfont-js-cli` that lets frontend projects generate a local IconfontCN-compatible JavaScript sprite from project SVG files. The consuming React code keeps the existing Ant Design usage pattern:

```ts
import { createFromIconfontCN } from '@ant-design/icons';

const IconFont = createFromIconfontCN({
  scriptUrl: '/iconfont-js/iconfont.js',
});

export default IconFont;
```

Consumers render icons with:

```tsx
<IconFont type="icon-add-user" />
```

## Context

Ant Design documents `createFromIconfontCN` as a helper for iconfont.cn-generated `scriptUrl` resources. The resource provides SVG sprite symbols, and the component renders icons through `<use>`. This project replaces the remote iconfont.cn asset with a locally generated `iconfont.js` while preserving the same component contract.

The target directory `/Users/decrytal-ade/work/work-skills/icon-font-skill` is currently empty. The implementation should create a complete skill folder and a nested npm package that can be published independently.

## Recommended Approach

Use a deterministic Node.js CLI that scans SVG files, normalizes each icon into a `<symbol>`, and emits a JavaScript file that injects a hidden SVG sprite into the document. Put the reusable implementation in the CLI, and keep `SKILL.md` concise: when the skill triggers, Codex should install or run the CLI, generate the local `iconfont.js`, update the frontend `scriptUrl`, and verify the preview.

This avoids browser automation against iconfont.cn, avoids changing application call sites, and keeps generated assets source-controlled in the target project.

## Package And Skill Layout

```text
icon-font-skill/
  SKILL.md
  agents/
    openai.yaml
  cli/
    package.json
    bin/
      iconfont-js-cli.mjs
    src/
      cli.mjs
      generate.mjs
      svg.mjs
      iconfont-script.mjs
      visualize.mjs
      fs-utils.mjs
    test/
      generate.test.mjs
      svg.test.mjs
      visualize.test.mjs
```

Responsibilities:

- `SKILL.md`: concise operating guide for Codex agents using this skill in frontend projects.
- `agents/openai.yaml`: UI metadata for the skill.
- `cli/package.json`: npm package manifest for `iconfont-js-cli`.
- `bin/iconfont-js-cli.mjs`: executable bin entry.
- `src/cli.mjs`: argument parsing and command dispatch.
- `src/generate.mjs`: SVG discovery, validation, collision checks, and output writing.
- `src/svg.mjs`: SVG parsing, symbol extraction, filename-to-type conversion, and size filtering.
- `src/iconfont-script.mjs`: render the IconfontCN-compatible JavaScript runtime.
- `src/visualize.mjs`: parse generated JS metadata and render `preview.html`.
- `src/fs-utils.mjs`: small filesystem helpers for recursive scanning and path handling.
- `test/*.test.mjs`: Node test runner coverage for behavior that must not regress.

## CLI Commands

### Generate

```bash
iconfont-js-cli generate --input ./src/assets/icons
```

Required input:

- `--input <dir>` is mandatory and points to the SVG source directory.

Defaults:

- `--output public/iconfont-js`
- `--file iconfont.js`
- `--prefix icon`
- `--warn-size-kb 50`
- `--max-size-kb 100`
- `--recursive true`
- `--visualize false`

Supported options:

```bash
iconfont-js-cli generate \
  --input ./src/assets/icons \
  --output ./public/iconfont-js \
  --file iconfont.js \
  --prefix icon \
  --warn-size-kb 50 \
  --max-size-kb 100 \
  --visualize
```

Behavior:

- Recursively scan `.svg` files under `--input`.
- Ignore non-SVG files.
- Skip SVG files larger than `--max-size-kb`.
- Include SVG files over `--warn-size-kb` but report them as warnings.
- Convert file names to icon types by default:
  - `add-user.svg` -> `icon-add-user`
  - `user_profile.svg` -> `icon-user-profile`
  - `Icon Home.svg` -> `icon-icon-home`
- Fail on duplicate generated icon types.
- Fail when no SVG files are accepted.
- Write `public/iconfont-js/iconfont.js` by default.
- If `--visualize` is set, also write `public/iconfont-js/preview.html`.
- Print a summary with counts for accepted, warned, skipped, and failed files.

### Visualize

```bash
iconfont-js-cli visualize --input ./public/iconfont-js/iconfont.js
```

Required input:

- `--input <file>` is mandatory and points to a generated `iconfont.js`.

Defaults:

- `--output` defaults to the same directory as `--input`.
- `--file preview.html`

Behavior:

- Read metadata embedded in the generated `iconfont.js`.
- Generate a standalone `preview.html`.
- Render each icon with its type, source filename, byte size, and warning state.
- Include a small search/filter input in the preview page.
- Work from `file://` without a dev server.

## Generated JavaScript Contract

The generated `iconfont.js` should be self-contained and safe to load once or many times:

- Wrap runtime in an IIFE.
- Create one hidden root `<svg>` with a stable `id`, such as `__iconfont_js_cli_sprite__`.
- Insert `<symbol id="icon-add-user" viewBox="0 0 1024 1024">...</symbol>` entries.
- Preserve `viewBox` from source SVG.
- Move child SVG content into the symbol body.
- Remove unsafe or irrelevant top-level attributes such as `width`, `height`, `xmlns`, `version`, and event handler attributes.
- Avoid executing arbitrary SVG scripts.
- If the sprite root already exists, replace it with the latest generated root so repeated loads are deterministic.
- Embed a metadata block in a JavaScript comment so `visualize` can reconstruct the icon list without executing the file.

The generated asset must be usable with:

```ts
const IconFont = createFromIconfontCN({
  scriptUrl: '/iconfont-js/iconfont.js',
});
```

## SVG Handling Rules

Accepted SVG requirements:

- File extension is `.svg`.
- File size is less than or equal to `--max-size-kb`.
- Root element is `<svg>`.
- Root has a valid `viewBox`, or has numeric `width` and `height` from which a `viewBox` can be derived.
- Resulting symbol body is not empty after sanitization.

Sanitization:

- Strip `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, and `<embed>`.
- Strip attributes beginning with `on`.
- Strip external URL references where possible.
- Preserve visual attributes such as `fill`, `stroke`, `opacity`, `clip-path`, `fill-rule`, and `stroke-linecap`.
- Preserve nested `<defs>`, gradients, paths, groups, masks, and clips when safe.

Size policy:

- Default warning threshold is `50 KiB`.
- Default skip threshold is `100 KiB`.
- Rationale: most UI icons are far below 50 KiB, but multi-color or design-tool-exported icons can legitimately exceed that. The CLI should warn at 50 KiB and skip at 100 KiB by default, while allowing projects to raise the limit explicitly with `--max-size-kb`.

## Error Handling

Fatal errors:

- Missing `--input`.
- Input path does not exist.
- Input path is not a directory for `generate`.
- Input path is not a file for `visualize`.
- No accepted SVG files.
- Duplicate icon types.
- Invalid numeric options.
- Output path cannot be written.

Non-fatal warnings:

- SVG over warning threshold but under max threshold.
- SVG skipped for exceeding max threshold.
- SVG skipped because root is invalid.
- SVG required fallback `viewBox` from width and height.

Exit codes:

- `0`: success.
- `1`: fatal CLI or generation error.

## Skill Behavior

The skill should trigger when a user wants to:

- Generate a local iconfont script from project SVG files.
- Replace an Ant Design iconfont.cn URL with a local generated asset.
- Keep using `<IconFont type="...">` with `createFromIconfontCN`.
- Preview or audit generated iconfont icons.

The skill should guide Codex to:

1. Locate the frontend project root.
2. Locate the SVG icon source directory.
3. Run `npx iconfont-js-cli generate --input <svg-dir> --visualize`.
4. Update the project's `createFromIconfontCN` `scriptUrl` to the generated public path when requested.
5. Open or report the generated preview file.
6. Warn about skipped or oversized icons.

The skill should not ask Codex to rewrite the CLI logic inline. The CLI is the authoritative implementation.

## Testing Strategy

Use Node's built-in test runner to avoid unnecessary dependencies.

Core tests:

- Filename normalization creates stable `icon-*` types.
- Size thresholds warn at `> 50 KiB` and skip at `> 100 KiB` by default.
- Custom `--max-size-kb` accepts larger files.
- Duplicate generated types fail generation.
- SVG without `viewBox` derives one from width and height.
- Unsafe SVG elements and event attributes are stripped.
- `generate --visualize` writes both `iconfont.js` and `preview.html`.
- `visualize --input` reads embedded metadata and writes preview output.

Manual verification:

- Create a tiny fixture React snippet using `createFromIconfontCN`.
- Serve generated files from `public/iconfont-js`.
- Confirm `<IconFont type="icon-example" />` renders via browser inspection or a smoke page.

## Publishing Notes

Before publishing:

- Confirm `npm view iconfont-js-cli` still returns 404 or the intended package.
- Set `package.json` `name` to `iconfont-js-cli`.
- Use ESM and require Node.js `>=18`.
- Include only CLI source, bin, package metadata, and license-relevant files in the npm package.
- Run `npm test` and `npm pack --dry-run` from `cli/`.

Publishing itself requires a logged-in npm account and should be run by the maintainer:

```bash
cd cli
npm publish --access public
```

## Open Decisions Resolved

- Package name: `iconfont-js-cli`.
- Default output directory: `public/iconfont-js`.
- Generated JS filename: `iconfont.js`.
- Default warning threshold: `50 KiB`.
- Default skip threshold: `100 KiB`.
- Primary integration: Ant Design `createFromIconfontCN`.
- Primary usage: `<IconFont type="icon-xxx" />`.
