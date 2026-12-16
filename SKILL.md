---
name: icon-font-skill
description: Find, compare, reuse and preview existing icons for UI states and actions before designing or generating new ones. Use for icon lookup, 图标查找、状态图标、按钮设计、图标复用, iconfont.cn migration and local Ant Design createFromIconfontCN SVG generation with iconfont-js-cli.
---

# Icon Font Skill

## Lookup first, including during design discussions

1. Establish the target version, screen, control, state **versus** next action, and applicable design decision. Find the visible text, localized key or accessible label, then trace its actual component and conditions. Prefer the existing component, including its visibility, rotation, color and loading behavior. Sometimes the correct answer is text or a progress indicator, not a new glyph.
2. If the project provides an icon catalog (look for `iconfont.config.json` or project instructions), use the project's pinned `iconfont-js-cli` with `search --config iconfont.config.json --query "<terms>"` (0.2.0+). Use `--preview <new.html>` for a static original-shape comparison. The optional `uses` records are local search clues, not proof of runtime behavior. Separate matches by screen and action; never guess by filename alone.
3. If search is unavailable, incomplete or empty, check exact symbol IDs in each runtime loaded by the target, neighboring screens, local SVGs, approved designs and the team's existing library. Try translated text, synonyms, shape and identifiers. Distinguish a missing resource or incorrect loader from a genuinely missing design. Provide the screen, original image or screenshot when applicable, component/type and evidence. Mark unverified candidates explicitly.
4. For discussion, stop here. Do not invent a replacement, install a library, regenerate assets or change loaders. If no match fits, explain why and request an approved, licensed source before adding an icon. Keep project paths and business terms in that project's config, not in this skill or the published CLI.

## Generate only when approved

Preserve the project's loader, copies, namespace and entry points. For a new integration, a typical Ant Design setup is:

```ts
import { createFromIconfontCN } from '@ant-design/icons';

const IconFont = createFromIconfontCN({
  scriptUrl: '/iconfont-js/iconfont.js',
});

export default IconFont;
```

## Workflow

1. Locate the frontend project root and SVG icon directory.
2. Generate the local iconfont runtime:

```bash
npx iconfont-js-cli generate --input <svg-dir> --visualize
```

3. If the project uses a different public directory, pass it explicitly:

```bash
npx iconfont-js-cli generate --input <svg-dir> --output <project-public-dir>/iconfont-js --visualize
```

4. Update `createFromIconfontCN({ scriptUrl })` to the generated public path, usually:

```ts
scriptUrl: '/iconfont-js/iconfont.js'
```

5. Open or report the generated preview:

```text
public/iconfont-js/preview.html
```

## CLI Rules

- `generate` and `visualize` require `--input`. `search` requires `--config`; it can read the generated format and literal classic iconfont.cn exports without executing either file.
- Default output is `public/iconfont-js/iconfont.js`.
- Icon types are generated from filenames:
  - `add-user.svg` -> `icon-add-user`
  - `user_profile.svg` -> `icon-user-profile`
- SVG files over `50 KiB` are included with warnings.
- SVG files over `100 KiB` are skipped by default.
- Raise the hard limit only when the project intentionally uses complex SVG icons:

```bash
npx iconfont-js-cli generate --input <svg-dir> --max-size-kb 200 --visualize
```

- Duplicate generated icon types are fatal. Rename source SVG files before regenerating.
- Use a custom prefix when the project expects a different `type` namespace:

```bash
npx iconfont-js-cli generate --input <svg-dir> --prefix app --visualize
```

## Visualization

Generate a preview from an existing generated script:

```bash
npx iconfont-js-cli visualize --input public/iconfont-js/iconfont.js
```

The preview is a standalone `preview.html` that works from `file://` and shows type, source filename, size, and warning state for each icon.

## Verification

After generation:

1. Check CLI output for skipped files and warnings.
2. Inspect `preview.html` and search for expected icon types.
3. Confirm the frontend imports the generated script from the public path.
4. Use `<IconFont type="icon-example" />` with a known generated type in the app.

Do not reimplement SVG scanning or sprite generation inline. Use `iconfont-js-cli` as the source of truth.
