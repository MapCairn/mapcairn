---

title: Performance
sidebar_label: Performance
description: What the SDK loads and costs, measured, and how to keep a host fast.
---

# Performance and Lighthouse

What a MapCairn page costs to load, measured on the reference site's product page and map, and what was tried and left alone so that nobody repeats an experiment. It is tracked in [#8](https://github.com/MapCairn/mapcairn/issues/8), then [#329](https://github.com/MapCairn/mapcairn/issues/329) for the product page and [#385](https://github.com/MapCairn/mapcairn/issues/385) for the map page.

## What to expect in your host

- **The engine is most of the cost.** `maplibre-gl.mjs` is 1.1 MB as MapLibre ships it, and its evaluation, style processing and first draws are most of the start-up CPU time (total blocking time).
- **Layout does not shift.** CLS is 0 in every run, because the server-rendered skeleton holds the chrome's boxes.
- **Another language costs nothing until it is used.** A language other than the host's default loads the first time a visitor uses it (`LanguageCatalogue.load` may return a promise). The default is in the main bundle. While another loads, the interface keeps showing the previous one, so a slow connection never shows blank text. The reference host offers English only, so it loads nothing else. The size of the SDK's browser bundle is a checked budget ("The size of the browser bundle" below); a host's language catalogues are a loading boundary held to by the code. The SDK ships English alone, so the browser bundle holds no other language, and a page pays only for a language it adds.
- **Keep the engine out of a server bundle.** The reference Worker only renders pages, so `vite.config.ts` answers the engine's imports with an empty module in the Worker's environment, and `workerBundle.test.ts` fails when a Worker bundle holds a MapLibre file. The Worker is one module, about 0.6 MB of script and CSS as built, and `workerBundle.test.ts` holds its whole folder under 665,000 bytes.
- **A page without the map is much lighter.** The product page builds no services and loads no layer definition, engine code or engine styles, opens no connection to another host of its own, runs no framework script ("The product page") and draws its artwork as inline SVG.

## How it was measured

Lighthouse 13.4.1 against the production build served as CI serves it (`pnpm --filter @mapcairn/web run preview`), mobile (the CI preset) and desktop, three runs each, medians. The local machine is slower than Lighthouse's reference device, so compare states, not machines. The figures below are the production build with the browser bundle as `@mapcairn/sdk` ships it, with accessibility, best practices and SEO at 100 on every page (the three mobile runs of `/map` scored 54, 61 and 62):

| Page and form factor | Performance | LCP    | TBT    | CLS |
| -------------------- | ----------- | ------ | ------ | --- |
| `/map`, mobile       | 61          | 15.0 s | 112 ms | 0   |
| `/map`, desktop      | 84          | 2.7 s  | 0 ms   | 0   |
| `/`, mobile          | 99          | 2.0 s  | 0 ms   | 0   |

The `/map` rows were taken on a local machine before the interface changed. The Lighthouse job in CI measures `/map` on every push to `main` with real basemap tiles, and at `e720a269c` its three mobile runs scored 30, 33 and 32, with a largest contentful paint of 17.0 to 17.5 s, a total blocking time of 2.7 to 4.8 s and a layout shift of 0. Read the CI job's table for the current figures; the two machines differ, so compare states on one of them.

Two things to know when you read an audit of your own host:

- Byte counts overstate transfer. The local preview server and, for the installed Chrome used here, Cloudflare's edge send script and style bodies uncompressed (`x-content-encoding-over-network`), while other clients receive zstd or Brotli. A change that only saves bytes looks larger in the audit than it is.
- Stylesheets block the first paint, and the production CSP forbids inlining them, so a page's stylesheets are on the way to its first paint whatever their size.

## Ground rules

Improve the Lighthouse scores where the cause is real, and stop where the remaining gains would need tricks.

- Fix measured causes only, one change at a time, with before and after numbers. A change that does not move the numbers is reverted.
- Do not defer content a visitor needs to hide its cost, remove a feature, or change what visitors see.
- Do not change how the audit is served or throttled, and do not lower a threshold.

### Comparing two builds

`packages/web/scripts/speed/measureSpeed.ts` times two builds of the playground by those rules, in Chromium with the processor four times slower than the machine's and a Pixel 7 viewport: first contentful paint, largest contentful paint, when the interface is drawn, when the map settles, and from a click until the map starts moving to a searched place, the sheet is open, a layer is on and Settings is open, each until a frame has followed. The search is one typed word answered by the browser tests' Nominatim mock, with the header a real answer carries. It runs the two builds in turn on one machine, swapping which goes first each round, and prints each measure's median and range. Basemap styles and tiles come from the browser tests' mocks, so the map's figure leaves the network and most of the engine's drawing out. Serve each build from its own checkout, on a port of its own, then compare them:

```bash
MAPCAIRN_E2E_PORT=<port> pnpm --filter @mapcairn/web run start
pnpm --filter @mapcairn/web run measure:speed --base <address> --change <address> --rounds 11
```

The processor alone is throttled unless the network is asked for too: `--kbps 1600 --latency 150` holds each page's requests to the build's server to the 1.6 Mbit/s link this page cites, with 150 ms added to each (a delay chosen for these comparisons). `vite preview` sends scripts and style sheets uncompressed, so a page takes longer over that link than from a server that compresses them, and the difference between two builds is what to read.

It finds the page by role, accessible name and `data-testid`, so the same command compares any two commits that keep them. The move of the interface to Lit was measured with it against `193343e3`, the last commit in which nothing imports Lit.

## The size of the browser bundle

`@mapcairn/sdk/browser` is one self-contained bundle: the interface, the MapLibre adapter, Lit and the engine. Three ceilings hold it, a fourth holds the packed `@mapcairn/map`, and the checks that read them are `pnpm run pack:check` and `pnpm run consumer:check` (`docs/guides/releasing.md` has the rules):

- `BUNDLE_CEILINGS.sdk` in `scripts/release/packCheck.mjs`: every `browser*` file of the tarball and the notices file, each gzipped alone and added up.
- `browser first load` in `scripts/release/consumerCheck.mjs`: what a page downloads before the engine.
- `browser engine and worker` in the same file: the chunks loaded after that.
- `SIZE_CEILINGS.map` in `packCheck.mjs`: the packed `@mapcairn/map` tarball.

Where the gzipped bytes of the bundle are (each file alone, as the pack check counts them):

| File                                                   | Raw (bytes) | Gzipped (bytes) |
| ------------------------------------------------------ | ----------- | --------------- |
| `browser-engine-<hash>.js` (`maplibre-gl`)             | 1,123,946   | 304,523         |
| `browser-worker-<hash>.js` (the engine's worker)       | 525,935     | 151,986         |
| `browser-shared-<hash>.js`                             | 389,500     | 127,389         |
| `browser-elements-<hash>.js`                           | 225,950     | 71,678          |
| `browser.d.ts`                                         | 139,206     | 38,209          |
| `browser.css`                                          | 192,942     | 23,557          |
| `THIRD-PARTY-NOTICES.md`                               | 91,068      | 8,745           |
| `browser.js`, `browser-element.js`, their declarations | 426         | 380             |
| Total                                                  |             | 726,467         |

The engine and its worker are 456,509 of that (63%) and cannot be made smaller by MapCairn. The rest is the interface: in `browser-shared`, about 274 KB of `core`'s code, 271 KB of `map`'s, 71 KB of the adapter and 15 KB of `theme`'s, and in `browser-elements`, the private elements (about 285 KB of `map`), Lit (27 KB) and `core` (24 KB; these are approximate shares from the bundler's per-module figures, taken before the whitespace was removed from the chunks and not measured again, so they add up to more than the files' raw sizes above). The first load is 222,941 gzipped bytes: `browser-shared`, `browser-elements`, the stylesheet and the two small entry files.

What shapes the figure:

- Nothing in the bundle is safe to remove. The engine and its worker are fixed. The clipboard stand-in is about 0.4 KB and the search and location stand-ins about 1.5 KB each; the layer definition checks run on every page's layers. The readers of GeoJSON, GPX, KML, CSV and WKT files stay in the first load, though a page of the bundle gives the map no file opener: loading them when a file is first imported would make an import fail on a connection that has gone since the page loaded.
- Source maps are the weight of `@mapcairn/map`. Its tarball has 349 source maps, 462 kB unpacked and 195 kB gzipped file by file. They hold the mappings and no source text (`sourcesContent` is left out), and name each source by its path in the package under a `sourceRoot` that is the repository at the version's tag, so a debugger still shows the original file names and lines (`docs/guides/releasing.md`).

The first load, the bundle in the tarball and `map` have ceilings at the measured size plus 1%, rounded up to the next 1,000. The engine and worker group, and the other builds the consumer check budgets, keep their larger margins, so that a new version of the engine or a small growth in `core` or the adapter does not fail them.

## Panning and zooming

How smooth a drag pan and a wheel zoom are on the map, measured the same way before and after each change that touches them ([#1328](https://github.com/MapCairn/mapcairn/issues/1328), measuring spec [#1326](https://github.com/MapCairn/mapcairn/issues/1326)). The Lighthouse sections above measure how a page loads; they say nothing about a gesture.

```bash
pnpm --filter @mapcairn/web run perf:pan-zoom
MAPCAIRN_PERF_RUNS=5 MAPCAIRN_E2E_PORT=<port> pnpm --filter @mapcairn/web run perf:pan-zoom
```

The spec is `packages/web/e2e/pan-zoom-perf.spec.ts`, tagged `@perf`. The default `e2e` and `test:e2e` runs leave `@perf` out, so CI does not run it; the command above builds the end-to-end bundle, serves it as the browser tests do (or reuses a server on `MAPCAIRN_E2E_PORT`) and runs only that spec in desktop Chromium. Each run loads `/map` on the mocked basemap, sets the processor four times slower than the machine's, drags the map by 80 pointer moves, waits for it to settle, then turns the wheel 24 notches and moves the pointer 80 times with no button down. `MAPCAIRN_PERF_RUNS` is the number of runs (3 unless set). It prints one table, pooled over the runs:

- The gaps are the milliseconds between consecutive animation frames while the gesture ran, taken from a `requestAnimationFrame` loop in the page: the median, the 95th percentile (nearest rank) and the worst, over every frame of every run.
- Long frames are `long-animation-frame` entries (frames over 50 ms), the median count in a run.
- Layouts, style recalculations, script time and layout and style time are what the browser's own counters (`Performance.getMetrics`) gained during the gesture, as a median over the runs. They are the figures to compare two builds by: the counts are the same from run to run, and they fall when the interface does less. `TaskDuration` is not reported, because under a throttled processor it is wall time and so is near the gesture's length whatever the page does.

The spec fails only on a loose budget, `BUDGET` in the spec: a median gap of 200 ms, a 95th percentile of 250 ms and a worst gap of one second. On the machine below the gaps are 33, 50 and about 100 ms in every run, so the limits are six, five and ten times those. They catch a gesture that stops drawing, and a slower runner does not trip them. Frame gaps in headless Chromium come in steps of the 16.7 ms frame (33, 50, 67, 83, 100), so a small gain in a gap does not show in them; the counters are what a change is judged by, and the table is the target, not the budget.

The test machine is a shared cloud container with a software-rendered GPU, so compare builds on one machine, interleaved, and read the table as relative. Build `main` before a change and the change after it, serve each on its own port, and run the command against each in turn.

Figures, five runs each, medians over the runs, on one machine. Where two repeats were taken the range is shown. The first row is `main` at `0f451cc`; each later row adds one change to the one above it.

| Build                                        | Pan layouts | Pan style recalculations | Pan layout and style | Pan script   | Zoom script | Pan 95th percentile gap |
| -------------------------------------------- | ----------- | ------------------------ | -------------------- | ------------ | ----------- | ----------------------- |
| `main`                                       | 163         | 327                      | 765 to 787 ms        | 1385 to 1459 | 407 to 417  | 50 ms                   |
| Skip writes of unchanged values              | 83          | 246 to 248               | 446 to 476 ms        | 1409 to 1487 | 388 to 424  | 50 ms                   |
| Draw only the readout and credits for a move | 83          | 247 to 248               | 410 to 431 ms        | 1113 to 1183 | 360 to 392  | 33 to 50 ms             |

Script times are milliseconds a run. A drag of 80 pointer moves ran 163 layouts and 327 style recalculations on `main`, about two of each for every move. Skipping unchanged writes halved the layouts and the layout and style time. It left the script time alone, which the next change cut by about 20 percent by building and rendering only the parts that read the view. Long animation frames stayed at 0 in every build. The median gap stays at 33 ms in this setup, which is the frame the headless browser produces, so it is not a figure to compare builds by.

Not kept, measured and reverted: drawing the scale bar, coordinates and credits at most 20 times a second. Interleaved with the build without it, three runs of five each way, twice, the drag's script time was 1148 ms (1046 to 1271) without and 1008 ms (963 to 1027) with it, the two ranges touching in the second pair, the wheel zoom's did not move, layout and style time did not move, and style recalculations rose from about 247 to about 319. Guarding the scale bar's `data-idle` write was tried and changed no count, so it was left out.

## The visitor journey on a phone profile

[#1480](https://github.com/MapCairn/mapcairn/issues/1480) measures what a visitor does on `/map`: open it, search a place, open the sheet, turn on a layer, open Settings, then pan, zoom and move the pointer. Two commands cover it, both on the end-to-end build served by `pnpm --filter @mapcairn/web run start` (not the production build), with basemap styles, tiles and the geocoder answered by the browser tests' mocks, so no figure depends on a network and the map's own drawing is mostly left out:

- `measure:speed` ("Comparing two builds") for the load and the taps, on a Pixel 7 viewport. Give `--base` and `--change` the same address to measure one build; the two columns are then two interleaved sets of runs of it, which shows the spread.
- `perf:pan-zoom` ("Panning and zooming") for the pan, the wheel zoom and a hover of 80 pointer moves with no button down.

Figures at `d7649fa74`, medians with the range over 10 runs (`measure:speed`, five rounds of two) or 15 runs (three repeats of five, `perf:pan-zoom`), processor four times slower, one machine, nothing else running. The map's time to settle comes from the mocked style, which has no tiles, so "time to first tile" is not measured here; the CI Lighthouse job has the real-tile load.

| Step                          | Processor only      | Processor and a 1,600 kbit/s link with 150 ms added to each request |
| ----------------------------- | ------------------- | ------------------------------------------------------------------- |
| First contentful paint        | 128 ms (96 to 132)  | 2,168 ms (2,156 to 2,188)                                           |
| Largest contentful paint      | 208 ms (96 to 212)  | 2,168 ms (2,156 to 2,188)                                           |
| Interface drawn               | 193 ms (187 to 198) | 4,871 ms (4,870 to 4,879)                                           |
| Map settled                   | 393 ms (377 to 412) | 13,915 ms (13,913 to 13,928)                                        |
| Search: the map starts moving | 81 ms (79 to 84)    | 80 ms (78 to 88)                                                    |
| Open the sheet                | 45 ms (44 to 47)    | 44 ms (43 to 46)                                                    |
| Turn on a layer               | 40 ms (37 to 41)    | 40 ms (37 to 41)                                                    |
| Open Settings                 | 15 ms (11 to 25)    | 19 ms (11 to 24)                                                    |

With the link slowed, the first paint and the interface wait on downloading the page's own script and style, since `vite preview` sends them uncompressed, and the map waits on the engine. Without it, every tap answers in under 100 ms. The gestures, over three repeats of five runs, medians of the repeats:

| Gesture      | Layouts a run | Style recalculations a run | Script (ms) a run | Layout and style (ms) a run | Median gap |
| ------------ | ------------- | -------------------------- | ----------------- | --------------------------- | ---------- |
| Drag pan     | 82            | 90 to 91                   | 191 to 204        | 78 to 85                    | 17 ms      |
| Wheel zoom   | 32 to 34      | 117 to 118                 | 125 to 140        | 55 to 56                    | 17 ms      |
| Pointer move | 82            | 32                         | 68 to 97          | 42 to 48                    | 17 ms      |

On this machine the gaps are one 60 Hz frame in every run and long animation frames are 0, so they cannot rank changes; the counters can. A hover of 80 moves costs about one layout each (the readout's text) and under 1.5 ms of script each.

### The load waterfall in CI

The `Lighthouse CI` job runs `/map` with the mobile preset against real basemap tiles, and its job summary ends with a "Load waterfall: /map" section for the run with the median LCP of the three. It is read from the Lighthouse report the job already makes: no extra request, and no change to what the page sends. Read it in this order:

- The LCP line names the element, its time and Lighthouse's phases (time to first byte, load delay, load time, render delay).
- The engine line says how long after the interface chunk ends the engine chunk starts. A gap near zero or a positive one means the engine waits for the interface before it is fetched.
- The request table is every request by start in milliseconds from navigation start, with end, transfer and size, type, a role for the engine, its worker and the interface chunk, and the initiator where Lighthouse recorded one. Lighthouse records an initiator only for part of the requests (the page's own files and what the engine chunk then fetches), so some rows have none: read the start order and the role column instead. Request times are observed on the runner without throttling, while the LCP and the task times are Lighthouse's simulated mobile values, so the two are on different time scales: read the order of the requests and the gaps between them, not their times against the LCP. The table stops at 80 rows and says how many it left out.
- The main-thread part lists the longest tasks (Lighthouse reports those over 50 ms) and the scripts with the most processor time, by file or page. `Unattributable` is work no script owns, such as style, layout and paint.

The full reports are in the job's uploaded artifact. The job runs on pull requests and on pushes to `main`. Both run on shared runners over the real network, and the section shows one run, the median of three, so a difference between two sections smaller than the run-to-run spread ("Ground rules") is noise.

## What was tried

The change below was not kept, and was measured on the host's earlier React build.

- **Engine preload.** The engine's `import("maplibre-gl")` started in the map's mount effect, after the whole app had rendered, so the download and the first render ran one after the other. `MapAdapterFactory` gained an optional `preload`, called at the top of the app's first render, so `maplibre-gl` downloaded while the chrome rendered. A first comparison, taken an hour apart on a shared machine, suggested observed LCP fell from 5.1 s to 3.7 s. Interleaved on one machine (main, change, main, change; 3 mobile runs each), it was 3.6 s (2.9 to 4.1) against 3.3 s (2.9 to 3.9) in the clean round. The scores moved by a point or two either way, and TBT could not fall from starting a download earlier.

What is left is the engine itself, the first view's tiles and glyphs, and byte savings the audit overstates. A real gain would need a lighter engine, which is out of scope.

## The product page

Lighthouse CI audits `/`, the product page, and `/map` (`packages/web/lighthouserc.json`). The two have their own assertions: `/` must score 0.95 or more for performance and 1 for accessibility, best practices and SEO, each failing the run, and `/map` keeps a looser budget (the next section). The figures above are the map's.

### The page runs no framework script

The product page's mobile score was 65 on the preview build, three runs in CI and locally alike (largest contentful paint 5.9 s, first contentful paint 4.8 s, total blocking time near 0). Everything it needs to read is server-rendered HTML and CSS, but the framework router then in use still sent it about 640 KB of script (uncompressed, as the audit counts it): the framework, the map package's components, the Phosphor icons and the root and route modules, each listed in a `modulepreload` link.

Lighthouse's mobile score is simulated from one unthrottled trace. The simulation counts every request that was made before the trace's first paint, scripts included, whatever their priority, and replays them over the 1.6 Mbit/s link. So script that starts loading with the document delays the simulated first paint, though the real first paint waits for the stylesheets and font only. Moving the preload links to the end of the body only reordered them. Variants measured against the same production build, three mobile runs each:

| Variant                                            | Performance | First paint  | Largest paint |
| -------------------------------------------------- | ----------- | ------------ | ------------- |
| Scripts and preloads as shipped before             | 65, 65, 69  | 4.8 to 5.4 s | 5.1 to 5.9 s  |
| No font preload                                    | 64, 64, 64  | 5.7 s        | 5.9 s         |
| One merged stylesheet                              | 63, 66, 66  | 5.3 to 5.6 s | 5.6 to 6.5 s  |
| No `modulepreload` links, scripts still loaded     | 77, 79, 72  | 2.9 to 3.5 s | 4.5 to 5.6 s  |
| Scripts loaded after the page's `load` event       | 79, 88, 97  | 1.8 to 2.9 s | 2.3 to 4.6 s  |
| No script at all                                   | 98, 98, 98  | 1.7 s        | 2.0 s         |
| No script, one merged stylesheet                   | 99, 99, 99  | 1.2 s        | 2.0 s         |
| No script, one merged stylesheet, no favicon links | 99, 99, 99  | 1.2 s        | 1.8 s         |

The font preload and the stylesheet count did not move the score while the scripts were there, so they were left alone. Loading the scripts after the `load` event moved it by anything from 14 to 32 points between identical runs, because whether the download counts depends on how the trace's paint and load timestamps fall, so it is noise and not a fix.

What shipped is the "no script" row. The Worker renders the page (`server/pages/ProductDocument.tsx`) and links its stylesheets with no script and no `modulepreload` link (`Document`'s `stylesOnly`). The page is plain anchors, native `details` and native radios, so nothing but the copy buttons needed script. Those are server-rendered `hidden`, and one fixed inline script (`app/copyCodeScript.ts`, allowed by its own SHA-256 in the content security policy) shows and wires them: it copies with the browser's clipboard and falls back to `execCommand("copy")`, shows the outcome on the button, and announces it in the page's own live regions. The experiment above measured that variant, with the audit's accessibility, best practices and SEO at 100; the page as served now has not been re-measured here. A page that reads without script had no use for the framework's script. A visitor with script loses nothing they could see: the copy buttons appear as soon as the document is parsed. The page does not install the client error reporting, so a script error on it is not reported; its only scripts are the three fixed inline ones (the theme bootstrap, the map-link redirect and the copy script).

What is left is bytes. In the experiment the document was 64 KB, the eight stylesheets 49 KB and the font 47 KB, all uncompressed in the audit because the preview server sends them as they are. One merged stylesheet raises the score to 99 (measured by merging the eight in front of the build). 100 took two further changes together: the contour lines are 23 KB of the document, drawn twice (the hero motif and the closing strip, 11 KB of path data each), and with one merged stylesheet and no path data at all, the document at 38 KB, it scored 100 (first contentful paint 1.1 s, largest 1.8 s). Neither alone is enough: with the paths removed and the eight stylesheets kept it is 99 (FCP 1.5 s), with one stylesheet and the second copy of the contours removed and the rest as relative one-decimal coordinates (46 KB) it is 99, and merging only the five smallest stylesheets, with or without the paths, is 99. The audit's link allows six connections to one origin, so the number of files matters as much as their bytes. Neither half is a small change: the build splits CSS along its script chunks, which the map page shares, so one stylesheet for `/` means regrouping chunks the map depends on (a single stylesheet for the whole build would send the map's styles to the product page), and the contours are the page's picture, which cannot go without a design decision. So the budget for `/` stays at 0.95, an error, three points below what the experiment scored.

Any new script on the page raises the same cost: a framework script put back on `/` takes the score back to the 60s, and the assertion fails the run.

### The documentation site

Lighthouse CI also audits two documentation pages, a guide and an API page (`sites/docs/lighthouserc.json`), served from the build as the Worker serves it. Three runs each: performance 95, accessibility 100 and best practices 100 on both, and SEO 100 on the guide (largest contentful paint 2.8 to 2.9 s, total blocking time 70 to 110 ms), where best practices had been 96 because every page asked for `/favicon.svg`, which the documentation site did not serve (a 404 in the console). The file is now in `sites/docs/static`, and the build check fails when a built page links a file that was not built, icons and stylesheets included, not only anchors.

Accessibility and best practices are asserted at 1 on both pages, and SEO at 1 on the guide, and fail the run. The API page is for a single symbol, which asks search engines not to index it, so its SEO score cannot be 1: each of the category's other checks (title, description, status, links, `robots.txt`, language links and canonical address) is asserted instead. Performance is asserted at 0.95 and only warns: CI measures 79 to 93 (total blocking time of 150 to 540 ms, which moves with the runner's load), where the local server measures 95, so a warning there is not a regression by itself. What holds it is the Docusaurus runtime, about 270 KB of gzip script that the page needs to navigate, search and switch theme. With every script removed from a guide page the score is 98, not 100 (first contentful paint 1.8 s), so the runtime is not the only cost. A documentation site that is fast without its runtime would be a different site, so the budget stays where it is and the score is not forced.

### The map page

The figures for `/map` on this page were measured on a map that drew a first-visit welcome card, which the SDK no longer has. The page has not been measured since, so read the largest contentful paint and the scores as those of a map with a welcome card.

On `/map`: mobile 61 and desktop 84 ("How it was measured"). The same build has moved by ten points on one machine under load, so a difference of a few points between two builds is noise. Preloading the basemap style, a merged stylesheet, the font preload and removing the preloads did not separate from it.

What the mobile score is made of: layout shift (25%) and total blocking time (30%) score full marks, while first contentful paint (10%) and largest contentful paint (25%) score near 0. First contentful paint is far later in the simulation than as observed, because the simulation counts every script and stylesheet requested before the first paint over the 1.6 Mbit/s link, the same effect as on the product page. The largest contentful paint element in these runs was the welcome card's paragraph.

**Fewer glyph ranges or a smaller sprite.** The first view asked for 10 Noto Sans Regular ranges in these runs (Latin, Greek, Cyrillic, Georgian, Ethiopic, punctuation and presentation forms, about 450 KB) and the 2x sprite (119 KB, because the audit emulates a high pixel ratio). The ranges come from the basemap's own labels: the symbol layers' `text-field` is `name:latin` and `name:nonlatin`, so every script that has a label at the world view needs its range. Leaving ranges out changes which labels draw, a smaller sprite or a 1x pixel ratio blurs the icons, and `localIdeographFontFamily` serves CJK only, which is not among them. All of that changes what visitors see, which the ground rules rule out. It would also gain nothing: the whole of the tiles, glyphs and sprite is the 3.6 s that showing the card without waiting removed from the largest contentful paint, and that moved no score. The remaining mobile score is bounded by the script before the first paint.

### The map page: what the first paint costs

Measured for [#980](https://github.com/MapCairn/mapcairn/issues/980) after the host lost React (plan 0020): the production build, Lighthouse 13.4.1 on a machine with nothing else running, five runs each, the page served as the previous sections describe. The map page is now a server-rendered skeleton and one nonced module, `page-map`, that loads the map element and the engine dynamically.

| State           | Performance (each run)  | FCP   | Speed Index | LCP    | TBT           | CLS |
| --------------- | ----------------------- | ----- | ----------- | ------ | ------------- | --- |
| Mobile, 5 runs  | 62, 62, 62, 58, 58 (62) | 5.0 s | 5.0 s       | 15.0 s | 105 to 235 ms | 0   |
| Desktop, 5 runs | 83, 83, 84, 84, 83 (83) | 1.0 s | 1.0 s       | 2.7 s  | 0 to 13 ms    | 0   |

Accessibility, best practices and SEO are 100 in every run. Two things explain the spread on mobile. The runs of 58 had a total blocking time of 220 to 235 ms against about 105 ms in the runs of 62, and nothing else differed: every run asked for the same 12 requests (763 KB uncompressed) before the observed first paint. The engine is never among them: it is requested after the first paint in every run. With nothing else running on the machine, five further runs of the same build scored 62 every time. A single cold first run once scored 28 and has not been reproduced.

**What is requested before the first paint** (the same in every run, as the audit counts them, uncompressed):

| Request                                                          | KB  | Needed for                                          |
| ---------------------------------------------------------------- | --- | --------------------------------------------------- |
| The document, with the chrome's skeleton and its inline icons    | 16  | First paint                                         |
| IBM Plex Sans (latin)                                            | 45  | First paint (the skeleton's labels and placeholder) |
| `elements`, `global`, `page-map` and two small stylesheets       | 74  | First paint (the skeleton's classes)                |
| `page-map.js`, the entry: services, messages, tools, engine glue | 425 | Starting the map                                    |
| `elements.js`, the Lit elements for the chrome and its panels    | 194 | Starting the map                                    |
| `pageMarkup.js` and one empty module for a stylesheet            | 7   | Starting the map                                    |
| `site.webmanifest`                                               | 1   | Neither (the browser asks for it)                   |

That is 137 KB that the first paint needs and 626 KB of script that only what follows the first paint needs. Everything the engine needs comes after the paint: `maplibre-gl.js` (1,076 KB), its stylesheet (70 KB), its worker, then the style, sprite, tiles and glyphs from the tile host. The simulation's first paint (5.0 s) is the 763 KB over the 1.6 Mbit/s link, which is why the observed 82 ms and the simulated 5.0 s differ.

**What the score can gain.** Layout shift (25%) and total blocking time (30%) are at full marks, and largest contentful paint (25%) is 0 at 15 s. Its element in these runs was a paragraph of the welcome card, which the map element then drew after the engine's first `idle`, so no byte saved before the first paint reached it; the element is not known for a page without the card. Only first contentful paint (10%) and Speed Index (10%) can move, and they move together because the simulated Speed Index equals the first paint here. Together they are worth 7.4 points now and 20 at most, so the page's ceiling without a faster engine and basemap is the mid-70s.

To find how much a byte buys, a throwaway copy of the build had a comment appended to `page-map.js` (the bytes are counted, the code is unchanged), five mobile runs each:

| Added to `page-map.js` | FCP and Speed Index | Performance, 5 runs |
| ---------------------- | ------------------- | ------------------- |
| Nothing                | 5.0 s               | 62, 62, 62, 62, 62  |
| 150 KB                 | 5.7 s               | 60, 60, 60, 60, 60  |
| 300 KB                 | 6.5 s               | 59, 58, 59, 59, 59  |

About 0.5 s of first paint for each 100 KB of script, and from 5.0 s a first paint 0.5 s earlier is worth about 1.4 points (the audit's own scoring curve gives 8.8 points for FCP and Speed Index at 4.5 s, against 7.4 now). Nothing was shipped from this experiment.

**What could be saved, largest first** (raw bytes from a source map of the client build, approximate to a few hundred bytes):

| Candidate                                                                                                                                                 | KB  | Projected |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | --- | --------- |
| The tools' code in `page-map.js`: draw, import and export (WKT, KML, GPX, XML), image export, directions and its provider, measure                        | 83  | +1.2      |
| The panels' elements in `elements.js`: directions, settings, draw, layers, shapes, pin (the help card stays)                                              | 54  | +0.8      |
| Layer definitions and their validation (`core/layers`, the host's definitions), which the services need to start                                          | 58  | no change |
| The English message catalogue, which the first render needs                                                                                               | 57  | no change |
| The icons: 41, each used somewhere in the map package, and the bundle holds only those (15 KB of `elements.js`)                                           | 0   | none      |
| Stylesheets: the audit calls 35 of `elements`' 47 KB and 11 of `global`'s 15 KB unused, which are panel rules, the other theme and states not yet reached | 0   | none      |

Both rows that could move together are worth about two points, which is the size of the run-to-run spread on a busy machine, and the score does not separate them from it. They were not built, for these reasons that hold whatever the numbers:

- A tool that loads code after the first paint cannot have it before the visitor can use it. A visitor who opens Draw before the idle prefetch finishes waits on the network, and one who goes offline before it finishes loses the tool, where today both work. Closing that window means the tools' code arrives before interaction, which is what the first-paint set is.
- The code is in `@mapcairn/map`, `@mapcairn/core` and the adapter, not in the host. Making it load later changes how every consumer's bundle splits, which is an API and release decision for the maintainer and not a performance tweak to one page.
- The stylesheet rows are panel rules that the same split would have to move; moving them alone would show unstyled panels until their sheet arrived.

**Phase 2 and 3 of the issue.** The skeleton holds the chrome's boxes and one visually hidden heading and summary, none of which can be the largest contentful paint, so there is nothing real to promote and nothing to fake. The head already has `<link rel="preconnect" href="https://tiles.openfreemap.org" crossorigin>`, and the default basemap's style, tiles, glyphs and sprite all come from that one host, so a second hint has nothing to open. Its cache headers are long (a day for the style, an hour for the tile index, a week for glyphs and ten years for sprites and tiles), and `/assets/*` is already `immutable` in `public/_headers`. Nothing changed in the host.

## Decided not to do

- Split the tools' code and the panels' elements out of the map page's first-paint script. Measured, it is worth about two points of 62 for about 140 KB, it leaves a window in which a tool is not there yet or not there offline, and it changes how the published packages split ("The map page: what the first paint costs"). Revisit it if the packages are given a split of their own for hosts that want one.
- Ask the first view for fewer glyph ranges or a smaller sprite. It changes the basemap's labels or icons and, measured, would not move the score.
- Change the compression, protocol or throttling of the audit server. That would change the audit, not the site.
- `modulepreload` the MapLibre chunk in the head. It competes with the first chunks for bandwidth before the first paint (see the comment in `vite.config.ts`).
- Lazy-load the error page. It saves under 2 KB, and an error page that has to load more code can fail when the network has.
- Split the sheet's panels into chunks loaded on first open. The saving is mainly bytes, which the audit overstates, and opening a panel would then wait on the network.
- Move or remove the script preloads on `/map`. The score did not move, and the map is the page.
- Raise the CI performance threshold on `/map`. Its assertion stays a warning at 0.95, and the scores stay far below it, which the engine and tiles make out of reach without tricks.
- Start a page's scripts after its first paint to hide their cost from the audit. Whether the download counts depends on how the trace's timestamps fall, so the score moves by tens of points between identical runs and the page is no faster for a visitor.
