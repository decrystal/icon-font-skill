# Iconfont JS CLI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `iconfont-js-cli`, a Codex skill, and verified E2E coverage for generating Ant Design `createFromIconfontCN` compatible local iconfont scripts from SVG files.

**Architecture:** The CLI is an ESM Node package under `cli/`, with small modules for argument parsing, filesystem scanning, SVG sanitization, iconfont script rendering, and preview rendering. `SKILL.md` stays concise and delegates deterministic work to the CLI.

**Tech Stack:** Node.js `>=18`, ESM, built-in `node:test`, no production runtime dependencies.

---

## File Structure

- Create `cli/package.json`: npm manifest, bin mapping, scripts, package metadata.
- Create `cli/bin/iconfont-js-cli.mjs`: executable entry that calls `runCli`.
- Create `cli/src/cli.mjs`: parse arguments, validate command options, dispatch commands.
- Create `cli/src/fs-utils.mjs`: recursive SVG scan and write helpers.
- Create `cli/src/svg.mjs`: filename normalization, size checks, SVG parsing and sanitization.
- Create `cli/src/iconfont-script.mjs`: render and parse generated `iconfont.js`.
- Create `cli/src/visualize.mjs`: render standalone `preview.html`.
- Create `cli/test/*.test.mjs`: unit and integration tests for CLI behavior.
- Create `cli/e2e/iconfont-e2e.test.mjs`: E2E test that generates assets and validates browser rendering with Ant Design.
- Create `SKILL.md`: skill instructions for Codex users.
- Create `agents/openai.yaml`: UI metadata.

### Task 1: CLI Skeleton And Argument Validation

**Files:**
- Create: `cli/package.json`
- Create: `cli/bin/iconfont-js-cli.mjs`
- Create: `cli/src/cli.mjs`
- Create: `cli/test/cli.test.mjs`

- [ ] **Step 1: Write failing tests**

Add tests that call `runCli` with missing commands, unknown commands, missing `--input`, and `--help`.

- [ ] **Step 2: Verify tests fail**

Run: `cd cli && npm test -- --test-name-pattern="cli"`

Expected: FAIL because files do not exist.

- [ ] **Step 3: Implement CLI skeleton**

Implement `runCli(argv, io)` returning exit codes, printing help, validating required inputs, and dispatching placeholder command handlers.

- [ ] **Step 4: Verify tests pass**

Run: `cd cli && npm test -- --test-name-pattern="cli"`

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add cli/package.json cli/bin/iconfont-js-cli.mjs cli/src/cli.mjs cli/test/cli.test.mjs docs/superpowers/plans/2026-06-01-iconfont-js-cli.md
git commit -m "feat: scaffold iconfont cli"
```

### Task 2: SVG Discovery And Sanitization

**Files:**
- Create: `cli/src/fs-utils.mjs`
- Create: `cli/src/svg.mjs`
- Create: `cli/test/svg.test.mjs`

- [ ] **Step 1: Write failing tests**

Cover filename-to-type normalization, recursive `.svg` discovery, `50 KiB` warning, `100 KiB` skip, fallback `viewBox` from width/height, unsafe element stripping, event attribute stripping, and duplicate type detection through exported helpers.

- [ ] **Step 2: Verify tests fail**

Run: `cd cli && npm test -- --test-name-pattern="svg|fs"`

Expected: FAIL because implementation is absent.

- [ ] **Step 3: Implement minimal helpers**

Implement recursive scanner and SVG normalization/sanitization helpers with no external production dependencies.

- [ ] **Step 4: Verify tests pass**

Run: `cd cli && npm test -- --test-name-pattern="svg|fs"`

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add cli/src/fs-utils.mjs cli/src/svg.mjs cli/test/svg.test.mjs
git commit -m "feat: parse and sanitize svg icons"
```

### Task 3: Generate Command And Iconfont Runtime

**Files:**
- Create: `cli/src/generate.mjs`
- Create: `cli/src/iconfont-script.mjs`
- Create: `cli/test/generate.test.mjs`
- Modify: `cli/src/cli.mjs`

- [ ] **Step 1: Write failing tests**

Cover `generate --input`, default output path, generated symbol IDs, metadata comment, duplicate type fatal error, no accepted SVG fatal error, skipped oversized SVG summary, custom `--max-size-kb`, and deterministic replacement-safe sprite runtime text.

- [ ] **Step 2: Verify tests fail**

Run: `cd cli && npm test -- --test-name-pattern="generate|iconfont"`

Expected: FAIL because generation is absent.

- [ ] **Step 3: Implement generation**

Implement `generateIconfont(options)`, `renderIconfontScript(result)`, metadata embedding/parsing, and wire `generate` into `runCli`.

- [ ] **Step 4: Verify tests pass**

Run: `cd cli && npm test -- --test-name-pattern="generate|iconfont"`

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add cli/src/generate.mjs cli/src/iconfont-script.mjs cli/src/cli.mjs cli/test/generate.test.mjs
git commit -m "feat: generate iconfont runtime"
```

### Task 4: Preview Generation

**Files:**
- Create: `cli/src/visualize.mjs`
- Create: `cli/test/visualize.test.mjs`
- Modify: `cli/src/cli.mjs`
- Modify: `cli/src/generate.mjs`

- [ ] **Step 1: Write failing tests**

Cover standalone `visualize --input`, `generate --visualize`, preview search input, icon type labels, source filenames, warning badges, and file URL compatible runtime loading.

- [ ] **Step 2: Verify tests fail**

Run: `cd cli && npm test -- --test-name-pattern="visualize|preview"`

Expected: FAIL because preview generation is absent.

- [ ] **Step 3: Implement preview**

Implement `renderPreviewHtml(metadata, options)`, `writePreviewFromScript`, wire `visualize`, and call preview generation when `generate --visualize` is set.

- [ ] **Step 4: Verify tests pass**

Run: `cd cli && npm test -- --test-name-pattern="visualize|preview"`

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add cli/src/visualize.mjs cli/src/cli.mjs cli/src/generate.mjs cli/test/visualize.test.mjs
git commit -m "feat: add iconfont preview"
```

### Task 5: Skill Packaging

**Files:**
- Create: `SKILL.md`
- Create: `agents/openai.yaml`
- Modify: `cli/package.json`

- [ ] **Step 1: Write validation target**

Create concise `SKILL.md` frontmatter and body that tells Codex when to run `npx iconfont-js-cli generate --input <dir> --visualize`, how to update `createFromIconfontCN`, and how to inspect warnings.

- [ ] **Step 2: Validate skill**

Run:

```bash
python3 /Users/decrytal-ade/.codex/skills/.system/skill-creator/scripts/quick_validate.py /Users/decrytal-ade/work/work-skills/icon-font-skill
```

Expected: PASS.

- [ ] **Step 3: Validate package metadata**

Run: `cd cli && npm pack --dry-run`

Expected: PASS and package contents include only CLI files.

- [ ] **Step 4: Commit**

Run:

```bash
git add SKILL.md agents/openai.yaml cli/package.json
git commit -m "docs: add iconfont skill packaging"
```

### Task 6: E2E Verification

**Files:**
- Create: `cli/e2e/iconfont-e2e.test.mjs`
- Modify: `cli/package.json`

- [ ] **Step 1: Write failing E2E test**

Create temporary SVG fixtures, run the bin with `generate --visualize`, install a generated smoke HTML page that mimics Ant Design sprite usage through `<svg><use href="#icon-name">`, and load it in Playwright or a browser-capable test environment to verify symbols render and preview search works.

- [ ] **Step 2: Verify E2E fails before final wiring if needed**

Run: `cd cli && npm run test:e2e`

Expected: FAIL until the E2E dependency and test wiring are complete.

- [ ] **Step 3: Implement E2E wiring**

Add dev dependency and script needed for the browser E2E path, keeping production runtime dependency-free.

- [ ] **Step 4: Verify full suite**

Run:

```bash
cd cli
npm test
npm run test:e2e
npm pack --dry-run
```

Expected: all commands exit `0`.

- [ ] **Step 5: Commit**

Run:

```bash
git add cli/e2e/iconfont-e2e.test.mjs cli/package.json cli/package-lock.json
git commit -m "test: add iconfont e2e coverage"
```

## Self-Review

Spec coverage:

- npm CLI package: covered by Tasks 1, 3, and 5.
- Required `generate --input`: covered by Tasks 1 and 3.
- Default output `public/iconfont-js`: covered by Task 3.
- `50 KiB` warning and `100 KiB` skip: covered by Task 2.
- Configurable limits and output directory: covered by Tasks 1 and 3.
- `visualize --input` and `generate --visualize`: covered by Task 4.
- Codex skill wrapper: covered by Task 5.
- E2E verification: covered by Task 6.

Placeholder scan: no unresolved placeholders remain in this plan.
