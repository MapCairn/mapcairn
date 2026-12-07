## What and why

<!-- One or two sentences. Link the issue: "Fixes #123" or "Part of #123". -->

## Checks

- [ ] `pnpm run lint`, `pnpm run typecheck` and `pnpm run test:coverage` pass
- [ ] Tests are added or changed for this change, or this description says why none are needed
- [ ] For map or interface changes, the Playwright specs that cover the change pass (`pnpm --filter @mapcairn/web run test:e2e <spec name>`), and so do the full `pnpm run e2e` and `pnpm run a11y` when the change is to layout, the map engine, the test seam or a component's colour, focus or semantics
- [ ] I have the right to submit this work under Apache-2.0, and the description names any part that is someone else's, with its licence
- [ ] Copy is in British English, and the README and docs are updated for the change, or this description says why none needed it
- [ ] Anything the change sends over the network is in `PRIVACY.md` and the privacy page

## Screenshots

<!-- For visible changes: say what you saw at phone, tablet and desktop sizes, in both themes. Contributors attach screenshots, and a reviewer can ask for any that are missing. An agent describes them and does not attach them. -->
