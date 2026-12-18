---
name: visual-check
description: Confirm a MapCairn map or interface change visually. Run the app on its own port, take screenshots at phone, tablet and desktop sizes in light and dark themes over more than one basemap, say what looks wrong or hard to use, fix it, and stop everything started. Use for any change that alters what the app shows, before opening a pull request, and whenever someone asks to look at, screenshot or verify the running app.
---

# Visual check

`AGENTS.md` ("Definition of done") requires this for every map or interface change; tests and linters cannot see that something looks bad or is hard to use. A change with no visible effect says so in its report and skips the rest.

The model that does this check must be able to read images. The Claude models used here (haiku, sonnet, opus) can; other models vary, so check one before relying on it by asking it to describe a screenshot in one line. An agent that cannot read images does not do this check. It still runs the `e2e` and `a11y` checks and the accessibility-tree checks, says plainly under **Seen** that it did not look at the screen and why, and never claims to have seen anything. When **Seen** says the screen was not looked at, the caller starts `ui-verifier` on a model that can read images (the person who started the agent directly does this if there is no caller). In Claude Code that is sonnet; in other tools the caller picks the model, because the generated agent files set none. The caller makes sure this happens before the pull request is called done, and **Seen** then names the agent that looked. Only if no such agent can be used, or something needs a human (a real device, a real screen reader, a decision that is theirs), is the person asked, with exactly what is needed.

Example: a change moves the layer key. Shoot the map with the key open at 390x844 and 1440x900 in both themes on Bright, then on Streets at phone size in the dark theme, and note that the key's close button sits under the credits at 390 wide.

## 1. Start the app

1. Install the browsers once if they are missing: `pnpm --filter @mapcairn/web run playwright:install`.
2. Pick a port nobody uses, not 5173 or 4173 (say 5190), and check that nothing listens on it with `node scripts/agents/port.mjs 5190` (exit 0 means free, on every system). Another agent may be running a server, so never reuse a port that is taken.
3. Run `pnpm --filter @mapcairn/web run dev --port 5190 --strictPort` in the background, so it fails instead of moving to another port. Note how you can stop it later: the process id your tool reports when it starts a background process, or the tool's own stop or kill-task handle if it gives no id. Wait for its ready line, then run the port check again: it must now say the port is in use, and because the port was free before, that server is yours. Load `http://localhost:5190/map` once and let it finish (the map is the playground at `/map`; `/` is the product page): the first load compiles the app and shows an unstyled page. Development does not apply the production headers; the e2e suite covers those.
4. The map fetches real tiles. If the network is blocked and the map stays blank, say so and judge only the interface around it.

## 2. Take the screenshots

Save every image under `.tmp-visual/` (ignored by git) in a name that says size, theme and basemap, such as `phone-dark-bright.png`.

| Size | Viewport |
| --- | --- |
| Phone | 390x844 |
| Tablet | 820x1180 |
| Desktop | 1440x900 |

- Default basemap: all three sizes in both themes (six images).
- At least one other basemap: Streets, plus Dark, at phone and desktop in the theme where it matters. A basemap is chosen with `&basemap=<id>` in the address hash, for example `http://localhost:5190/map#map=10.00/-33.92000/18.42000&basemap=osm`. The ids the site offers are in `HOST_BASEMAP_IDS` in `packages/web/src/basemaps/hostBasemaps.ts`.
- Put the app in the state the change affects first (open the panel, turn the layer on, start the tool), and show that state, not only the bare map.

If your tool has Playwright browser tools, use them to set the window size and colour scheme, open the address, wait for the map to finish loading and save a screenshot to a named file. Otherwise use the Playwright CLI from the repository root for each combination:

```bash
pnpm exec playwright screenshot --viewport-size=390,844 --color-scheme=dark "--wait-for-selector=[data-zoom][aria-busy=false]" --wait-for-timeout=6000 "http://localhost:5190/map#map=10.00/-33.92000/18.42000&basemap=bright" .tmp-visual/phone-dark-bright.png
```

The map is ready when `[data-zoom][aria-busy=false]` matches; the extra 6 seconds lets the credits, which open for the first five seconds, close. The flag covers the style and the basemap's tiles only, so with a data layer on it can match while that layer's tiles or feed are still arriving: keep the wait, raise it for a slow provider, and look at the image to see that the layer has drawn (a feed layer's row in the Layers section says "Updated" once it has). Screenshot them open too if the change touches them. If a state needs clicks, use a short script in `.tmp-visual/` (git ignores it) and run it with `node .tmp-visual/shot.mjs` from the repository root. Change the size, theme and address for each combination:

```js
import { chromium } from "playwright";

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  colorScheme: "dark",
});
const page = await context.newPage();
await page.goto("http://localhost:5190/map#map=10.00/-33.92000/18.42000&basemap=bright");
await page.locator('[data-zoom][aria-busy=false]').waitFor();
// Click or type here to reach the state the change affects.
await page.screenshot({ path: ".tmp-visual/phone-dark-state.png" });
await browser.close();
```

Read each image; do not assume it is right because it was produced.

## 3. Judge and fix

Look for: overlap or clipping (especially the bottom row at 390 wide), text or icons with weak contrast, touch targets that are too small, controls hidden under the sheet or the credits, a layout that differs between themes, a map that is empty or still loading, and anything that breaks the harmony of the design in `DESIGN.md`. At phone size, walk the top task the change touches (`docs/guides/personas.md`) and say where a first-time person would get stuck. Write down each problem with its image name. Fix what is in scope, take the affected images again, and repeat until none remain. A problem outside the change becomes an issue (`create-issue` skill).

## 4. Clean up and report

1. Stop the dev server and every browser you started, and nothing else. Stop only the server you started. Use your tool's own stop or kill-task command; `npm` runs the server as a child, so the whole tree must end. Where you have a process id, `taskkill /PID <pid> /T /F` does it on Windows, and `kill <pid>` plus its children elsewhere. Then run `node scripts/agents/port.mjs 5190` and confirm it says the port is free.
2. Check `git status` shows no image; `.tmp-visual/` must stay uncommitted.
3. Report under **Seen** (the report in `AGENTS.md`, "Definition of done"): the sizes, themes and basemaps covered, what looked wrong and what you fixed, and what remains. Give the folder's absolute path in the report to your caller only, never in the pull request. An agent does not attach images (`gh` cannot upload them); the pull request describes in words what was seen, as `land-pr` section 1 says.
