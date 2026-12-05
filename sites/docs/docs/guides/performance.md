---

title: Performance
sidebar_label: Performance
description: What the SDK loads and costs, measured, and how to keep a host fast.
---

# Performance and Lighthouse

What a MapCairn page costs to load, measured on the reference site's product page and map, and what was tried and left alone so that nobody repeats an experiment. It is tracked in [#8](https://github.com/MapCairn/mapcairn/issues/8), then [#329](https://github.com/MapCairn/mapcairn/issues/329) for the product page and [#385](https://github.com/MapCairn/mapcairn/issues/385) for the map page.

## What to expect in your host

- **The engine is most of the cost.** `maplibre-gl.mjs` is 1.1 MB as MapLibre ships it, and its evaluation, style processing and first draws are most of the start-up CPU time (total blocking time).
- **Largest contentful paint waits for the map.** On a first visit the welcome card is the largest text, and it appears only once the engine's first `idle` event has fired, after the first view's tiles and glyphs. The wait is deliberate: the card must never show over the message for a map without WebGL (plan 0004), and showing it sooner was measured and does not lift the mobile score (see "The map page").
- **Layout does not shift.** CLS is 0 in every run, because the server-rendered skeleton holds the chrome's boxes.
- **Another language costs nothing until it is used.** A language other than the host's default loads the first time a visitor uses it (`LanguageCatalogue.load` may return a promise). The default is in the main bundle. While another loads, the interface keeps showing the previous one, so a slow connection never shows blank text. The reference host's `hostLanguages.ts` imports `af.ts` and `afLayerTemplates.ts` only when Afrikaans is requested. The size of the SDK's browser bundle is a checked budget ("The size of the browser bundle" below); a host's language catalogues are a loading boundary held to by the code.
- **Keep the engine out of a server bundle.** The reference Worker only renders pages, so `vite.config.ts` answers the engine's imports with an empty module in the Worker's environment, and `workerBundle.test.ts` fails when a Worker bundle holds a MapLibre file. The Worker is one module, about 0.63 MB of script and 52 KB of CSS as built, and `workerBundle.test.ts` holds its whole folder under 710,000 bytes.
- **A page without the map is much lighter.** The product page builds no services and loads no layer definition, engine code or engine styles, opens no connection to another host of its own, runs no framework script ("The product page") and draws its artwork as inline SVG.

## How it was measured

Lighthouse 13.4.1 against the production build served as CI serves it (`npm run preview -w @mapcairn/web`), mobile (the CI preset) and desktop, three runs each, medians. The local machine is slower than Lighthouse's reference device, so compare states, not machines. The figures below are the production build with the browser bundle as `@mapcairn/sdk` ships it, with accessibility, best practices and SEO at 100 on every page (the three mobile runs of `/map` scored 54, 61 and 62):

| Page and form factor | Performance | LCP    | TBT    | CLS |
| -------------------- | ----------- | ------ | ------ | --- |
| `/map`, mobile       | 61          | 15.0 s | 112 ms | 0   |
| `/map`, desktop      | 84          | 2.7 s  | 0 ms   | 0   |
| `/`, mobile          | 99          | 2.0 s  | 0 ms   | 0   |

Two things to know when you read an audit of your own host:

- Byte counts overstate transfer. The local preview server and, for the installed Chrome used here, Cloudflare's edge send script and style bodies uncompressed (`x-content-encoding-over-network`), while other clients receive zstd or Brotli. A change that only saves bytes looks larger in the audit than it is.
- Stylesheets block the first paint, and the production CSP forbids inlining them, so a page's stylesheets are on the way to its first paint whatever their size.

## Ground rules

Improve the Lighthouse scores where the cause is real, and stop where the remaining gains would need tricks.

- Fix measured causes only, one change at a time, with before and after numbers. A change that does not move the numbers is reverted.
- Do not defer content a visitor needs to hide its cost, remove a feature, or change what visitors see.
- Do not change how the audit is served or throttled, and do not lower a threshold.

### Comparing two builds

`packages/web/scripts/speed/measureSpeed.ts` times two builds of the playground by those rules, in Chromium with the processor four times slower than the machine's and a Pixel 7 viewport: first contentful paint, when the interface is drawn, when the map settles, and from a click until the sheet is open, a layer is on and Settings is open, each until a frame has followed. It runs the two builds in turn on one machine, swapping which goes first each round, and prints each measure's median and range. Basemap styles and tiles come from the browser tests' mocks, so the map's figure leaves the network and most of the engine's drawing out. Serve each build from its own checkout, on a port of its own, then compare them:

```bash
MAPCAIRN_E2E_PORT=<port> npm run start -w @mapcairn/web
npm run measure:speed -w @mapcairn/web -- --base <address> --change <address> --rounds 11
```

The processor alone is throttled unless the network is asked for too: `--kbps 1600 --latency 150` holds each page's requests to the build's server to the 1.6 Mbit/s link this page cites, with 150 ms added to each (a delay chosen for these comparisons). `vite preview` sends scripts and style sheets uncompressed, so a page takes longer over that link than from a server that compresses them, and the difference between two builds is what to read.

It finds the page by role, accessible name and `data-testid`, so the same command compares any two commits that keep them. The move of the interface to Lit was measured with it against `193343e3`, the last commit in which nothing imports Lit.

## The size of the browser bundle

`@mapcairn/sdk/browser` is one self-contained bundle: the interface, the MapLibre adapter, Lit and the engine. Three ceilings hold it, a fourth holds the packed `@mapcairn/map`, and the checks that read them are `npm run pack:check` and `npm run consumer:check` (`docs/guides/releasing.md` has the rules):

- `BUNDLE_CEILINGS.sdk` in `scripts/release/packCheck.mjs`: every `browser*` file of the tarball and the notices file, each gzipped alone and added up.
- `browser first load` in `scripts/release/consumerCheck.mjs`: what a page downloads before the engine.
- `browser engine and worker` in the same file: the chunks loaded after that.
- `SIZE_CEILINGS.map` in `packCheck.mjs`: the packed `@mapcairn/map` tarball.

Where the gzipped bytes of the bundle are (each file alone, as the pack check counts them):

| File                                                   | Raw (bytes) | Gzipped (bytes) |
| ------------------------------------------------------ | ----------- | --------------- |
| `browser-engine-<hash>.js` (`maplibre-gl`)             | 1,354,351   | 327,646         |
| `browser-worker-<hash>.js` (the engine's worker)       | 553,961     | 158,638         |
| `browser-shared-<hash>.js`                             | 487,576     | 140,527         |
| `browser-elements-<hash>.js`                           | 260,106     | 73,372          |
| `browser.d.ts`                                         | 120,398     | 32,097          |
| `browser.css`                                          | 144,038     | 19,834          |
| `THIRD-PARTY-NOTICES.md`                               | 67,517      | 8,192           |
| `browser.js`, `browser-element.js`, their declarations | 572         | 480             |
| Total                                                  |             | 760,786         |

The engine and its worker are 486,284 of that (64%) and cannot be made smaller by MapCairn. The rest is the interface: in `browser-shared`, about 274 KB of `core`'s code, 271 KB of `map`'s, 71 KB of the adapter and 15 KB of `theme`'s, and in `browser-elements`, the private elements (about 285 KB of `map`), Lit (27 KB) and `core` (24 KB; these are the bundler's per-module figures before the last minification, so read them as shares). The first load is 234,007 gzipped bytes: `browser-shared`, `browser-elements`, the stylesheet and the two small entry files.

What shapes the figure:

- Nothing in the bundle is safe to remove. The engine and its worker are fixed. The tour is there because a page may pass `tour` steps; the clipboard stand-in is about 0.4 KB and the search and location stand-ins about 1.5 KB each; the layer definition checks run on every page's layers. The readers of GeoJSON, GPX, KML, CSV and WKT files stay in the first load, though a page of the bundle gives the map no file opener: loading them when a file is first imported would make an import fail on a connection that has gone since the page loaded.
- Source maps are the weight of `@mapcairn/map`. Its tarball has 322 scripts and 321 source maps. The maps are 1.75 MB unpacked and 614 kB gzipped file by file, of which the embedded sources (`sourcesContent`) are the larger part: without them the maps would be about 160 kB gzipped file by file. The tarballs ship them on purpose, so a debugger shows the source (`docs/guides/releasing.md`).

The first load, the bundle in the tarball and `map` have ceilings at the measured size plus 1%, rounded up to the next 1,000. The engine and worker group, and the other builds the consumer check budgets, keep their larger margins, so that a new version of the engine or a small growth in `core` or the adapter does not fail them.

## Panning and zooming

How smooth a drag pan and a wheel zoom are on the map, measured the same way before and after each change that touches them ([#1328](https://github.com/MapCairn/mapcairn/issues/1328), measuring spec [#1326](https://github.com/MapCairn/mapcairn/issues/1326)). The Lighthouse sections above measure how a page loads; they say nothing about a gesture.

```bash
npm run perf:pan-zoom -w @mapcairn/web
MAPCAIRN_PERF_RUNS=5 MAPCAIRN_E2E_PORT=<port> npm run perf:pan-zoom -w @mapcairn/web
```

The spec is `packages/web/e2e/pan-zoom-perf.spec.ts`, tagged `@perf`. The default `e2e` and `test:e2e` runs leave `@perf` out, so CI does not run it; the command above builds the end-to-end bundle, serves it as the browser tests do (or reuses a server on `MAPCAIRN_E2E_PORT`) and runs only that spec in desktop Chromium. Each run loads `/map` on the mocked basemap, sets the processor four times slower than the machine's, drags the map by 80 pointer moves, waits for it to settle, then turns the wheel 24 notches. `MAPCAIRN_PERF_RUNS` is the number of runs (3 unless set). It prints one table, pooled over the runs:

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

## What was tried

The change below was not kept, and was measured on the host's earlier React build.

- **Engine preload.** The engine's `import("maplibre-gl")` started in the map's mount effect, after the whole app had rendered, so the download and the first render ran one after the other. `MapAdapterFactory` gained an optional `preload`, called at the top of the app's first render, so `maplibre-gl` downloaded while the chrome rendered. A first comparison, taken an hour apart on a shared machine, suggested observed LCP fell from 5.1 s to 3.7 s. Interleaved on one machine (main, change, main, change; 3 mobile runs each), it was 3.6 s (2.9 to 4.1) against 3.3 s (2.9 to 3.9) in the clean round. The scores moved by a point or two either way, and TBT could not fall from starting a download earlier.

What is left is the engine itself, the first view's tiles and glyphs, and byte savings the audit overstates. A real gain would need a lighter engine, which is out of scope. Showing the tour card before the map has loaded was measured too, and moves only the desktop score by a few points ("The map page").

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

Lighthouse CI also audits two documentation pages, a guide and an API page (`sites/docs/lighthouserc.json`), served from the build as the Worker serves it. Three runs each: performance 95, accessibility 100, best practices 100 and SEO 100 on both (largest contentful paint 2.8 to 2.9 s, total blocking time 70 to 110 ms), where best practices had been 96 because every page asked for `/favicon.svg`, which the documentation site did not serve (a 404 in the console). The file is now in `sites/docs/static`, and the build check fails when a built page links a file that was not built, icons and stylesheets included, not only anchors.

Accessibility, best practices and SEO are asserted at 1 and fail the run. Performance is asserted at 0.95 and only warns: CI measures 79 to 93 (total blocking time of 150 to 540 ms, which moves with the runner's load), where the local server measures 95, so a warning there is not a regression by itself. What holds it is the Docusaurus runtime, about 270 KB of gzip script that the page needs to navigate, search and switch theme. With every script removed from a guide page the score is 98, not 100 (first contentful paint 1.8 s), so the runtime is not the only cost. A documentation site that is fast without its runtime would be a different site, so the budget stays where it is and the score is not forced.

### The map page

On `/map`: mobile 61 and desktop 84 ("How it was measured"). The same build has moved by ten points on one machine under load, so a difference of a few points between two builds is noise. Preloading the basemap style, a merged stylesheet, the font preload and removing the preloads did not separate from it.

What the mobile score is made of: layout shift (25%) and total blocking time (30%) score full marks, while first contentful paint (10%) and largest contentful paint (25%) score near 0. First contentful paint is far later in the simulation than as observed, because the simulation counts every script and stylesheet requested before the first paint over the 1.6 Mbit/s link, the same effect as on the product page. The largest contentful paint element is the welcome card's paragraph.

**Showing the welcome card before the map's first `idle`.** An upper bound: the card shown as soon as there is no engine error, without waiting for the map to stop loading (only `map.loading` dropped from the card's condition in the chrome), interleaved with `main`, three pairs each:

| State                             | Mobile performance | Mobile LCP | Desktop performance | Desktop LCP  |
| --------------------------------- | ------------------ | ---------- | ------------------- | ------------ |
| `main`, card after the first idle | 57 (49 to 59)      | 17.7 s     | 77 to 81            | 3.0 to 3.2 s |
| Card shown without waiting        | 57 (57 to 60)      | 14.1 s     | 81 to 84            | 2.3 to 2.5 s |

On mobile the score does not move, because both metrics stay at 0: the card cannot paint before the scripts that render it have arrived over the throttled link, and that is most of 14 s. On desktop the score rises by about three points, and the two ranges touch at 81. That is too thin to decide on, and the change was not kept for a reason that holds whatever the numbers: the first moment the app knows that WebGL is missing is after the engine's code has loaded and its constructor has thrown. A card shown on "no error yet" would be announced and drawn on such a device, then withdrawn when the message for a map without WebGL takes its place, which breaks plan 0004's rule in practice and announces the card for nothing. A gate that is safe needs a signal that the engine has started and its style has loaded. The map context does not expose one (`adapter` and `loaded` arrive when the basemap's own sources are in), so keeping it means a new event on the `MapAdapter` port, its fake, the contract suite and the public API, for about three points on desktop. The rule stands.

**Fewer glyph ranges or a smaller sprite.** The first view asked for 10 Noto Sans Regular ranges in these runs (Latin, Greek, Cyrillic, Georgian, Ethiopic, punctuation and presentation forms, about 450 KB) and the 2x sprite (119 KB, because the audit emulates a high pixel ratio). The ranges come from the basemap's own labels: the symbol layers' `text-field` is `name:latin` and `name:nonlatin`, so every script that has a label at the world view needs its range. Leaving ranges out changes which labels draw, a smaller sprite or a 1x pixel ratio blurs the icons, and `localIdeographFontFamily` serves CJK only, which is not among them. All of that changes what visitors see, which the ground rules rule out. It would also gain nothing: the whole of the tiles, glyphs and sprite is the 3.6 s that showing the card without waiting removed from the largest contentful paint, and that moved no score. The remaining mobile score is bounded by the script before the first paint.

## Decided not to do

- Show the tour card before the map has loaded. Measured, it lifts the mobile score by nothing and the desktop score by about three points, and it needs a new engine-started signal on the port to avoid showing the card on a device without WebGL ("The map page").
- Ask the first view for fewer glyph ranges or a smaller sprite. It changes the basemap's labels or icons and, measured, would not move the score.
- Change the compression, protocol or throttling of the audit server. That would change the audit, not the site.
- `modulepreload` the MapLibre chunk in the head. It competes with the first chunks for bandwidth before the first paint (see the comment in `vite.config.ts`).
- Lazy-load the error page. It saves under 2 KB, and an error page that has to load more code can fail when the network has.
- Split the sheet's panels into chunks loaded on first open. The saving is mainly bytes, which the audit overstates, and opening a panel would then wait on the network.
- Move or remove the script preloads on `/map`. The score did not move, and the map is the page.
- Raise the CI performance threshold on `/map`. Its assertion stays a warning at 0.95, and the scores stay far below it, which the engine and tiles make out of reach without tricks.
- Start a page's scripts after its first paint to hide their cost from the audit. Whether the download counts depends on how the trace's timestamps fall, so the score moves by tens of points between identical runs and the page is no faster for a visitor.
