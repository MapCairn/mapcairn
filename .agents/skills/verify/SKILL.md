---
name: verify
description: See a MapCairn change work from a fresh clone, headless and with test data only. Use to confirm a change in the real app or SDK, not only in unit tests, when no screenshots are needed. For visual or layout changes use visual-check.
---

# Verify

1. Install: `pnpm install --frozen-lockfile` (add `--ignore-scripts` in a git worktree, where lefthook cannot install), then `pnpm run build:sdk`.
2. Run the fast checks: `pnpm run lint && pnpm run typecheck && pnpm run test`.
3. Exercise the changed part. For one unit: `pnpm exec vitest run path/to/file.test.ts`. For the app: `pnpm --filter @mapcairn/web run playwright:install` once, then `pnpm --filter @mapcairn/web run test:e2e e2e/<spec>.spec.ts`. The e2e suite mocks tiles, styles and Nominatim, so it needs no network or account.
4. Try something that should fail: feed the changed code an input it must reject, or break the behaviour on purpose and watch the test go red, then restore it.
5. Show the command output in your report. Anything that needs a started server, screenshots or a real device belongs to `visual-check`.
