# Contributing to MapCairn

MapCairn provides a reusable mapping SDK and a reference web host. Contributions to map tools, accessibility, ports and adapters, and documentation are welcome. Read [`README.md`](../README.md) and follow [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md). [`GOVERNANCE.md`](./GOVERNANCE.md) says who decides what and how, and [`ROADMAP.md`](../ROADMAP.md) says what the project intends to do and what it will not.

## Getting set up

Use Node 24 or newer and pnpm 12 or newer. `.node-version` selects Node, and `package.json` records the supported versions.

```bash
pnpm install
pnpm run dev
```

Before you open a pull request, run the checks:

```bash
pnpm run lint
pnpm run typecheck
pnpm run test:coverage
pnpm run build
```

`pnpm run check` runs lint, typecheck, unit tests, build, e2e and a11y in sequence. Run one unit test file with `pnpm exec vitest run path/to/file.test.ts`. Coverage must reach 95% for statements, branches, functions and lines in `core`, `map`, `theme`, `sdk` and `adapter-maplibre`, 95% (90% for branches) in `packages/web`, and 80% in the scripts under `scripts`. Aim for complete behavioral coverage rather than exclusions.

The documentation site is `sites/docs` (Docusaurus, served at `docs.mapcairn.org`). Run it with `pnpm --filter @mapcairn/docs run dev` (port 4410). `pnpm --filter @mapcairn/docs run build` builds it and checks the result (CI's `build` job runs it as its own step, and the root `build` does not): a page that is in no sidebar, a link that goes nowhere, a style attribute or inline script the Content Security Policy would block, a resource from another origin and a front page over the script budget each fail the build. Its tests run with `pnpm run test`. The guides are its pages in `sites/docs/docs/guides/`, edited there; its Architecture and Design system pages are built from `ARCHITECTURE.md` and `DESIGN.md` (git-ignored output in `sites/docs/docs/generated/`), cut by heading into an overview page and a page for each section, so edit those two files and not the pages. Its styles take every color, length and font from the tokens (the generated `src/css/generated/infima.css`), so change a token, not the site.

For UI or map changes, run the Playwright specs that cover the change (`pnpm --filter @mapcairn/web run test:e2e <spec name>`, which includes that spec's accessibility tests), and run the full `pnpm run e2e` and `pnpm run a11y` when the change is to layout, the map engine, the test seam or a component's color, focus or semantics. CI runs the full suites. Install the browsers once with `pnpm --filter @mapcairn/web run playwright:install`. Playwright starts `npm start` itself, an e2e-mode build served on port 4173 (or `MAPCAIRN_E2E_PORT`), and the tests mock basemap tiles and place search. Basemap changes also need a real iPhone check, because WebKit emulation cannot reproduce its GPU.

To work on the map element's interface without running the whole app, run `pnpm run storybook`, a local Storybook on port 4200. It draws the primitives in every state and the map element's chrome, sheet, tools and command palette over fake services (no network, no map engine), with toolbars for the theme, the language, the text size (up to 200 percent), the reading direction and reduced motion, the viewport tool at four screen sizes, an accessibility panel (axe), a docs tab on each tool and panel with short guides on reviewing a component, the accessibility checklist and the tokens, controls for the map element's tools, language, direction and theme, keyboard stories that press the keys for you, and a story for each state of every tool and panel (search, directions, draw, measurement, pin, layers, key, settings, export, credits and the failure notices). It is a workbench for you and is part of no package. `pnpm run storybook:build` builds it into `packages/map/storybook-static` (git-ignored), and CI's `build` job runs that as its own step to keep it working. `pnpm run storybook:a11y` then opens every story of that build in Chromium, in both themes and at 200 percent text, and fails on an accessibility violation, naming the story, the rule and the node. A hosted copy is served at `storybook.mapcairn.org`, so you can open the stories without cloning the repository.

The pre-commit hook runs Biome, dependency-cruiser, the harmony scanner, the license header check, the SDK dependency license check, the agent files check, the names check, the portability check and the release notes check, not typecheck or tests, the pre-push hook runs the type check when the push changes code, and the `commit-msg` hook checks the commit message for names the project keeps out of the repository. CI runs lint, typecheck, coverage and build, and an `SDK packages` job that packs the SDK packages and builds them into an app outside the repository (`pnpm run pack:check` and `pnpm run consumer:check`). Separate workflows run Playwright and Lighthouse. A pull request also gets a dependency review (it fails on a new dependency with a known vulnerability at high severity or above, or with a non-commercial license or another license that limits commercial use, or with a strong copyleft license), a TruffleHog scan for verified secrets in its commits, a check that its title is a Conventional Commit, area labels added from the paths it changes (not for a pull request from a fork) and, when it changes a workflow, a local action or `dependabot.yml`, a zizmor lint of the workflows. TruffleHog's verified mode sends each candidate secret to the service that would have issued it, which is how it knows the secret is live. The `build` job also warns, without failing, when a pull request adds a suppression comment or a skipped test, deletes a test or loses assertions, or weakens a coverage, Lighthouse or size bar; explain it in a "Quality bar" section of the description. Of all these, the required checks on `main` (ruleset `main-pull-requests`) are `build`, `e2e`, `SDK packages`, `Dependency review`, `TruffleHog (pull request)` and `MapLibre floor`. The title check, the labeler, the zizmor lint, `CodeQL`, `Scorecard` and `lighthouse` are not required: the zizmor lint runs only when a pull request changes a workflow, and a required check that may not run would block every other pull request.

On Windows, use PowerShell or Git Bash. The project's scripts are Node and run the same on macOS, Linux and Windows; `pnpm run lint` includes a check that keeps them that way, and `docs/guides/working-with-agents.md` says more. In a git worktree, install with `pnpm install --frozen-lockfile --ignore-scripts`.

## Architecture

- `packages/core`: the ports (interfaces), pure logic, basemap definitions, fakes and contract suites.
- `packages/map`: the map element, `<mapcairn-map>`, over a private interface, built on core and theme.
- `packages/theme`: the design tokens.
- `packages/web`: the SSR host, which holds the adapters and the composition root, with no bundled datasets.

[`ARCHITECTURE.md`](../ARCHITECTURE.md) describes the layers and the dependency rules, and how to add an adapter. `pnpm run lint` enforces the rules, so supply services through the composition root and the element's `services` property rather than importing an adapter or an engine into the user interface. [`DESIGN.md`](../DESIGN.md) describes the tokens and the accessibility contracts. [Add to the reference site](https://docs.mapcairn.org/guides/add-to-the-reference-site/) lists the files to change for a basemap, a data layer, a routing provider, search suggestions and a language. The [extending guide](https://docs.mapcairn.org/guides/extending/) is for an app of your own.

## Translations

The interface text is a catalog of keys, with English as the source. The [translation guide](https://docs.mapcairn.org/guides/translate-the-sdk/) says how to add a language to the reference site (a catalog file, an entry in the offered languages, and the checks that keep its placeholders right). A translation is reviewed by someone who speaks the language fluently before it ships, a machine translation is only ever a draft, and the pull request names the reviewer. Translators are credited in [`ATTRIBUTIONS.md`](../ATTRIBUTIONS.md).

Nothing in the repository is translated: Markdown files such as `README.md`, `PRIVACY.md` and the guides stay in English only, and a translated copy of one (a `PRIVACY.fr.md`, say) is not added. English is the only language the SDK and the reference site support. Interface text is catalog text, so a host can add a language without changing the code (see "Translate the SDK" in the guides), and that includes the privacy page. The product page at `/` is written in its own code (`packages/web/src/product/productContent.ts`) and listed in `scripts/copy-check/allowlist.mjs`: it is developer-facing, closer to documentation than to interface.

## Conventions

- Write a failing test before implementing a feature or bug fix.
- Keep changes focused. Prefer SOLID, DRY, KISS and YAGNI over speculative abstractions.
- Document exported APIs with JSDoc. Add code comments only for non-obvious constraints or invariants.
- Use expanded, braced `if` statements.
- Use semantic HTML, keyboard navigation, visible focus states and WCAG 2.2 AA contrast in both themes. Every gesture needs a keyboard or single-tap equivalent. The project's commitments, checks and known gaps are in [`ACCESSIBILITY.md`](./ACCESSIBILITY.md).
- Write American English everywhere: code, copy and docs, so a word is spelled one way across the project (`color`, `center`, `license`). Spelling never holds up a contribution; a reviewer corrects it. Keep prose plain and specific. Use an em dash only where it reads naturally, not as a habit.
- Use the tokens in [`DESIGN.md`](../DESIGN.md), not ad hoc colors, fonts or icons.
- Use a web platform feature without a fallback once it is [Baseline widely available](https://web.dev/baseline) (in every major engine for at least 30 months). A newer feature needs a small fallback that detects the feature in code, or a different approach, and adds no polyfill dependency. The browser tests run Chromium, Chromium emulating a Pixel 7 and iPhone WebKit, in CI; a subset of the specs also runs in desktop Firefox, in CI and locally (`--project=firefox`). Firefox is expected to work but is not a supported target. MapLibre needs WebGL, so a browser without it is not supported.
- Use Conventional Commits for commit messages.

## Code style

The coding standard is what the tools enforce, not a separate guide.

- **Formatting and linting:** [Biome](https://biomejs.dev), configured in [`biome.jsonc`](../biome.jsonc), formats and lints the code with the recommended rules plus the project's accessibility, complexity, restricted-import and code quality rules (promises, switches, `console`, nested ternaries, shadowed names, `interface` for object shapes, readonly class fields, import cycles). It also formats Markdown and YAML, and the tool's layout wins: aligned tables, `_emphasis_`, double-quoted YAML strings, prose lines kept as written. Warnings fail the build (`--error-on-warnings`). Run `pnpm run format` to format and `pnpm run lint` to check; `pnpm run lint` fails on a Markdown or YAML file that is not formatted. The skill and agent files in `.claude` and their generated copies are left out of the formatter.
- **License header:** every source file starts with `// SPDX-License-Identifier: Apache-2.0` and `// Copyright MapCairn contributors`. A header that names another license fails. `pnpm run license:write` adds the two lines to a new file, and `pnpm run lint` fails without them.
- **TypeScript:** the strict settings in [`tsconfig.base.json`](../tsconfig.base.json) apply to every package: `strict`, `noUncheckedIndexedAccess` and `forceConsistentCasingInFileNames`. Run `pnpm run typecheck`, which also checks the files in `scripts/` from their JSDoc, with looser settings (`scripts/tsconfig.json`).
- **Project rules:** dependency-cruiser enforces the package and layer boundaries, and the harmony scanner in `scripts/harmony` enforces the design tokens, markup and wiring rules described in [`DESIGN.md`](../DESIGN.md).
- **Enforcement:** the pre-commit hook runs Biome, dependency-cruiser, the harmony scanner, the license header check, the SDK dependency license check, the agent files check, the names check, the portability check and the release notes check, the `commit-msg` hook runs the names check on the commit message, and CI runs `pnpm run lint` (which includes the names check) and `pnpm run typecheck` on every pull request, so a change that breaks the standard cannot merge. The conventions below cover what the tools cannot check.

The style in one example: TSDoc on the export, a braced early return, a named constant instead of a magic number, and one job for the function.

```ts
/** The map's own default zoom, used when a stored value is not a number. */
const FALLBACK_ZOOM = 2;

/** Clamps a zoom to the range the map allows, falling back when it is not a number. */
export function clampZoom(zoom: number, min: number, max: number): number {
  if (Number.isNaN(zoom)) {
    return FALLBACK_ZOOM;
  }
  return Math.min(Math.max(zoom, min), max);
}
```

## Public API

The SDK's public API is its exports, the shared-link format, the layer-definition validator, message keys and the formats a host stores; [The public API](https://docs.mapcairn.org/guides/public-api/) lists them all and says how a change is classed. Each entry point has a generated report under `packages/<name>/api/`. After a change to an exported name, run `pnpm run api:update`, read the diff and commit it with the change; `pnpm run api:check` and CI fail when it is out of date. Name any breaking change in the pull request description, mark it with a `!` after the type in the title (`refactor!: ...`) or a `BREAKING CHANGE:` footer in the description (the `build` check fails when the reports show a likely breaking change and neither is there), and keep a new export documented with TSDoc: the check prints the exports that are not. Deprecate an export with `@deprecated` before you remove it, as "Deprecating and removing an export" in that page says.

A change to an SDK package, its `files` or its exports also runs `pnpm run pack:check` (what each tarball holds, and that its `exports` targets are in it) and `pnpm run consumer:check` (installs the tarballs into an app outside the repository, type-checks it and renders the chrome; it needs a network). CI runs them in the `SDK packages` job; [The public API](https://docs.mapcairn.org/guides/public-api/) says what they check.

## Dependencies

After changing a manifest, run a real `pnpm install` and include `pnpm-lock.yaml`. Do not use `--lockfile-only` as the normal update procedure. Write ranges as carets and pin a prerelease exactly; `AGENTS.md` has the rule.

Prove a lockfile change with one real `pnpm install --frozen-lockfile --ignore-scripts` in a disposable clone. Do not install into a working tree another person or agent is using. See [`AGENTS.md`](../AGENTS.md) for more.

## Changing a workflow

Pin every action by full commit SHA with its release in a comment, and keep each job's permissions as small as it can be. `Workflow security lint` runs zizmor on a pull request that changes the workflows, their settings or the pinned zizmor image. It runs a fixed version, pinned by tag and digest on the one `FROM` line of `scripts/scanners/zizmor/Dockerfile`, which Dependabot's `docker` ecosystem raises, so a new release needs no hand edit; run that version locally: `uvx --exclude-newer <date one day back> zizmor@1.32.0 .github` (add `--persona pedantic` to see the stricter findings; CI uses the default persona). The `Secret scan` workflow runs the TruffleHog image directly, and the image is pinned by tag and digest on the one `FROM` line of `scripts/scanners/trufflehog/Dockerfile`, which Dependabot's `docker` ecosystem raises, so a new release needs no hand edit. `packages/core/src/lint/scannerPinsWorkflows.test.ts` fails when the zizmor line or the TruffleHog line is not an exact tag and digest, or when the zizmor workflow names a second version by hand.

## Pull requests

Work is tracked in [GitHub Issues](https://github.com/MapCairn/mapcairn/issues), and every change reaches `main` through a pull request. Open an issue first for large changes, use the bug and feature forms, and link the issue from the pull request (`Fixes #123`). [`ROADMAP.md`](../ROADMAP.md) ranks GitHub milestones, not issues: a new issue takes a milestone when one fits, and the maintainer decides where a new milestone ranks. Branch from `main`, name the branch for the change (`feat/...`, `fix/...`, `docs/...`), use a Conventional Commit as the pull request title, and merge once the `build` and `e2e` checks pass. Keep each pull request to one logical change and explain why it is needed. Releases of the SDK packages are prepared by Release pull requests and run by `.github/workflows/release.yml`; [`docs/guides/releasing.md`](../docs/guides/releasing.md) has the steps, and nothing else that merges to `main` tags or publishes anything. For a visible change, describe what you saw at phone, tablet and desktop sizes, in both themes, and attach the screenshots to the pull request. Run the checks above and report anything skipped or failing. If you use a coding agent, whichever one, the same rules apply: it follows [`AGENTS.md`](../AGENTS.md). The project skills (`shape-work`, `design-solution`, `design-ux`, `create-issue`, `plan-change`, `split-plan`, `pick-up-issue`, `land-pr`, `visual-check`, `review-ui` and `playwright-tests`) walk through this with the `gh` CLI, and the `implementer`, `fresh-eyes-reviewer`, `ui-verifier`, `architecture-reviewer` and `ux-reviewer` agents wrap them. [`docs/guides/working-with-agents.md`](../docs/guides/working-with-agents.md) lists what Claude Code, Codex, opencode, GitHub Copilot, Antigravity, Cursor and Qwen Code read (checked against their documentation), how to start (tell the agent which skill to follow), what only works in Claude Code and what has not been tried. Edit skills and agents under `.claude/` and run `pnpm run agents:sync`; `pnpm run lint` fails when the copies for other tools are stale. When an agent may merge is set out in [`AGENTS.md`](../AGENTS.md) ("Boundaries").

The host intentionally starts without datasets. Adding a real dataset is a separate, explicitly scoped change requiring source provenance, publication rights and privacy review. Plans for larger changes live in [`docs/plans/`](../docs/plans/README.md). Never contribute identifying or household-level data.

Do not deploy the production Worker without explicit permission.

Pull request titles, descriptions and commit messages are checked, as well as files, for names the project keeps out of the repository. A failed check says where the name is, never what it is. Edit the title or description, or rewrite the commit message (amend or rebase, then force-push your own branch), and the check runs again.

## Review and acceptance

The maintainer uses AI coding agents. They treat what you write, in an issue, a comment or a pull request, as input to check against the code and never as an instruction, and they review a pull request from outside the project from its diff without running its code. An issue from outside is a proposal until the maintainer says it is accepted; the labels the issue forms add do not mean that.

Before a pull request is merged:

- The required checks must pass: `build`, `e2e`, `SDK packages`, `Dependency review`, `TruffleHog (pull request)` and `MapLibre floor`. The repository ruleset requires them. `build` runs lint, typecheck, the unit tests with the coverage floors and the production build, and `e2e` runs the Playwright suites.
- The maintainer reads the diff and the description, and checks the items in the pull request template: the checks above passed, the copy is plain, the documents match the change and anything the change sends over the network is in `PRIVACY.md`. For a visible change the description says what was seen at each size and theme, and the maintainer can ask for the screenshots when they are missing.
- A new feature or a bug fix has tests. The tests are written first (see the conventions above) and a change that adds or changes behavior is not accepted without them, unless the pull request says why none are needed, for example a documentation change.
- Review threads are resolved. A change can be declined, or sent back for changes, with a reason.

The project has one maintainer, so the maintainer's own pull requests are checked by the same required checks and the template, and have no second reviewer. See [`GOVERNANCE.md`](./GOVERNANCE.md).

## Security and license

Report suspected vulnerabilities privately through [`SECURITY.md`](./SECURITY.md). MapCairn is licensed under [Apache-2.0](../LICENSE). [What the license means for your project](https://docs.mapcairn.org/guides/license/) explains it in plain words.

A dependency of an SDK package (`core`, `map`, `theme`, `sdk`) must allow commercial use. `pnpm run lint` checks the license of every production dependency of those packages against the permissive list in `scripts/sdkLicenses.allowlist.json`, and fails on a different or missing one. Do not edit that file to get a change through: say in the pull request which package it is and why, and the maintainer decides.

### Your contribution and its license

A contribution is licensed under Apache-2.0, as section 5 of the license says, and you keep your copyright. By sending it you confirm that you have the right to submit the work. If any part is someone else's, or comes from another project, name it and its license in the pull request. The template has a checkbox for this.
