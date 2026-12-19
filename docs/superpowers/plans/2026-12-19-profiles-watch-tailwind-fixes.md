# Profiles Watch / Tailwind Fixes Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans. Steps use checkbox (`- [x]`).

**Goal:** Make Tailwind utilities work in profiles, watch asset/font additions, and remove `profiles:dev` race under `pnpm dev`.

**Architecture:** Compile each profile `badge.css` through Tailwind v4 (theme + utilities only, explicit `@source` globs) in an esbuild `onLoad` plugin. Add a recursive `fs.watch` helper for `src/<slug>/assets/**` and `src/fonts/**` that reruns asset/font copy on change. Make `profiles:dev` depend on `profiles:build` in Nx.

**Tech Stack:** esbuild, Tailwind v4 programmatic API (`@tailwindcss/node` `compile`, `@tailwindcss/oxide` `Scanner`), Node `fs.watch`, Vitest, Nx.

## Global Constraints
- No new runtime deps; Tailwind packages are devDependencies of `packages/profiles`.
- Do not reset/overwrite user's existing uncommitted WIP. No git commits.
- Compiled CSS must keep relative font URLs untouched and must NOT include Tailwind preflight.

## Review Focus
- New class added to existing `Badge.tsx` appears in compiled CSS on next watch rebuild.
- New file added under `src/<slug>/assets/` or `src/fonts/` triggers copy during watch.
- Non-asset source edit does not trigger asset watcher callback.
- `pnpm nx run-many -t dev --projects=backend,profiles --parallel` schedules `profiles:build` before both dev targets.

---

### Task 1: Tailwind compile helper

**Files:**
- Create: `packages/profiles/scripts/tailwind-css.mjs`
- Test: `packages/profiles/src/tailwind-css.test.ts`

**Interfaces:**
- Produces: `compileProfileCss(cssPath, { sourceGlobs? }) -> Promise<{ css: string, watchFiles: string[] }>`

- [x] **Step 1: Write failing test** вЂ” fixture dir under `packages/profiles/.twtest-*` with `Badge.tsx` using `bg-red-500 w-full` and `badge.css` with custom rule. Assert compiled CSS contains `.bg-red-500`, `.w-full`, custom rule, no preflight; `watchFiles` includes both files. Second test: edit fixture TSX to add `bg-blue-600`, recompile, assert included.
- [x] **Step 2: Run test, watch fail** вЂ” `pnpm --dir packages/profiles test -- src/tailwind-css.test.ts`.
- [x] **Step 3: Implement `compileProfileCss`** вЂ” prepend `@import "tailwindcss/theme.css" layer(theme);`, `@import "tailwindcss/utilities.css" layer(utilities);`, `@source` lines, raw CSS; call `compile` with `{ base, onDependency, shouldRewriteUrls: false }`; scan via `new Scanner(...)`; return `compiler.build(scanner.scan())` and deduped watchFiles.
- [x] **Step 4: Add devDeps** `tailwindcss`, `@tailwindcss/node`, `@tailwindcss/oxide` to `packages/profiles/package.json`; run `pnpm install --offline`.
- [x] **Step 5: Run test green.**

### Task 2: Wire Tailwind plugin into build

**Files:**
- Modify: `packages/profiles/scripts/build.mjs`

- [x] **Step 1: Add esbuild `onLoad` plugin** filtering `\.css$`, calling `compileProfileCss(args.path)`, returning `{ contents: css, loader: 'text', watchFiles }`.
- [x] **Step 2: Verify** вЂ” run `pnpm --dir packages/profiles build`, then `node -e` check built `dist/index.cjs` contains compiled `.w-full` / `.absolute` utilities (or grep output).

### Task 3: Asset watch

**Files:**
- Create: `packages/profiles/scripts/asset-watcher.mjs`
- Test: `packages/profiles/src/asset-watcher.test.ts`
- Modify: `packages/profiles/scripts/build.mjs`

**Interfaces:**
- Produces: `isAssetChange(relativePath) -> boolean`; `watchAssetDirs(srcDir, onChange, { debounceMs? }) -> { close() }`

- [x] **Step 1: Write failing test** вЂ” temp dir with `demo/assets`; start watcher; write file in `demo/assets`; assert callback fires within timeout. Write non-asset file in `demo/foo.txt`; assert no callback. Also `fonts/x.otf` fires.
- [x] **Step 2: Run test, watch fail.**
- [x] **Step 3: Implement helper** using `fs.watch(srcDir, { recursive: true })`, filter path segments, debounce.
- [x] **Step 4: Wire into `build.mjs`** `if (watch)` branch: start watcher calling `copyProfileAssets(); copyFonts();`, close on SIGINT.
- [x] **Step 5: Run test green + build script kill check.**

### Task 4: Nx dev ordering

**Files:**
- Modify: `packages/profiles/project.json`

- [x] **Step 1: Add `"dependsOn": ["build"]` to `dev` target.**
- [x] **Step 2: Verify graph/schedule** вЂ” `pnpm exec nx run-many -t dev --projects=backend,profiles --parallel --dry-run` (or graph stdout) shows `profiles:build` preceding `profiles:dev` and `backend:dev`.
- [x] **Step 3: Full suite** вЂ” `pnpm --dir packages/profiles test`, `pnpm --dir packages/profiles build`, `pnpm --dir backend test --runInBand`.

