---

title: Content Security Policy
sidebar_label: Content Security Policy
description: The Content-Security-Policy a page that hosts the SDK needs, directive by directive.
---

# A content security policy for a host

A strict Content Security Policy for a page that embeds the SDK, with the reason for each directive. The map engine, MapLibre GL JS, loads styles, tiles and images from the origins its definitions name, fetches its label glyphs like other data, and runs a worker; a host's own adapters fetch from the providers its definitions name. A strict policy must allow every one of those origins and still let the engine work.

The reference host is the worked example. Its policy is `packages/web/public/_headers` for responses served straight from static assets, and `packages/web/src/constants/securityHeaders.ts` for everything else; a test keeps the two in step. The architecture behind the adapter is in [`ARCHITECTURE.md`](https://github.com/MapCairn/mapcairn/blob/main/ARCHITECTURE.md) ("The map adapter"), and adding the basemaps, layers and adapters a policy names is in [Extending MapCairn](extending.md).

## The shape of the policy

The reference host sends one strict policy on every response, in two copies: the static one in `_headers` for the responses served straight from assets, and a per-request one with a nonce added for the pages it renders (`src/server/response.ts`, which makes the nonce and puts it on each page's one module script). Development relaxes `style-src` and `connect-src` (see below). The directives:

- `default-src 'self'`, so anything not named below falls back to the site's own origin and fails closed.
- `script-src`, `style-src 'self'`, `img-src`, `font-src 'self'`, `connect-src` and `worker-src`, covered one by one below.
- `frame-src 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'none'` and `frame-ancestors 'none'`, the closing set.

Two of the closing set carry a detail worth copying. `frame-src 'none'` is written out, not inherited, so it does not fall back to `child-src`, which also governs workers (`securityHeaders.ts`). And the worker section of the policy is not idle: a worker script enforces the Content Security Policy of its own response, so the origin lists below reach the engine's fetching inside the worker too.

Besides the policy itself the host sends `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, a referrer policy, a Permissions-Policy that keeps camera and microphone off and geolocation on the same origin, `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` and the cross-origin headers (`_headers`). The policy sets neither `upgrade-insecure-requests` nor a reporting directive, and no file in the repository records a decision about either.

## script-src

Three kinds of source, each for a reason:

- `'self'`, for the app's own scripts, which the build emits as files.
- Three exact `sha256-` hashes, one for each inline script the host runs: the theme bootstrap, which sets the theme before the page paints so it does not flash (written into every page by `server/Document.tsx`, source in `src/app/themeBootstrap.ts`), and, on the product page at `/` only, the redirect that sends a map link from before the map moved to `/map` (`/#map=...`) on to the playground before the page paints (`src/app/mapLinkRedirect.ts`) and the script that makes the page's copy buttons work, because that page ships no script file (`src/app/copyCodeScript.ts`). All three hashes are written into both copies of the policy, and a test recomputes them from the scripts' source and fails when a copy is stale (`inlineScripts.test.ts`). That test hashes the source, but the theme script is made at run time from the text of core functions, which the bundler may rewrite (a rename to `resolveTheme$1`, say). `embeddedFunction` (core) writes each function into the script under its own name, so a function of the same name elsewhere in an SDK package cannot change the script or its hash, and the function must stay a `function` declaration with no outside references. A second test renders the pages from the built server bundle and checks every inline script against the policy they are sent with and against `_headers` (`inlineScriptsBuild.test.ts`; it skips without a build, and CI runs it after the build). That test fails closed: it counts `<script` in each page and fails when the reader matched fewer, renders each page twice and fails when a nonce repeats, and fails when the policy it was sent, or the one in `_headers`, gives script `'unsafe-inline'`, `'unsafe-eval'` or `'unsafe-hashes'` in `script-src`, `script-src-elem`, `script-src-attr` or, without a `script-src`, `default-src`; each check has a deliberately broken page or policy in the same file. The count raises a false alarm on a literal `<script` inside an inline script's body. The test reads `<script` elements only: markup that runs script another way (`on*=` attributes, `javascript:` URLs, `srcdoc`) is left to the policy itself, which blocks it. Any other inline script needs its own hash or a nonce; production permits no `'unsafe-inline'`.
- The script origin of any third-party script the host chooses to run. The reference host allows only its analytics beacon's script origin; a host without analytics has no entry for a third-party script.

In development the policy is relaxed in `style-src` and `connect-src` by the `development` option of `buildContentSecurityPolicy`, because the Vite dev server injects its own styles and opens a hot-reload socket. Production never sets it (`securityHeaders.ts`).

## style-src

`'self'` only, in production. Everything the page styles with comes from files the build emits: the app's stylesheets and the token stylesheet are module imports, and the adapter imports the engine's stylesheet, `maplibre-gl.css`, beside the engine (`MapLibreMapAdapter.ts`).

Without `'unsafe-inline'`, two things a host might otherwise reach for are blocked: a `<style>` element and a `style=""` attribute written into markup. Styling through the CSS object model still works. The adapter sizes the hidden container it builds an image-export map in by assigning to `element.style`, which the production policy allows, unlike a `style` attribute (`imageExport.ts`).

A host theme is a file too: `createThemeStylesheet` in `@mapcairn/theme` makes a stylesheet for the host to serve from its own origin, so `style-src 'self'` allows it with no nonce (see [Theme the SDK with your own colours](extending.md#theme-the-sdk-with-your-own-colours)). The browser test `theme-override.spec.ts` loads one under the reference policy and records no violation.

The SDK keeps style attributes out of server-rendered markup for this reason, and its tests require it: the map host, the chrome, the sheet, the readout and the served pages are each asserted to render none (in `packages/map/src`, the tests of the interface inside the element, such as `host/mapRegion.test.ts` and `chrome/ChromeSkeleton/ChromeSkeleton.test.ts`, and those of its chrome, sheet and readout, though none of them asserts it for the element as a whole; in `packages/web`, `root.test.tsx`, `home.test.tsx` and the e2e `design.spec.ts`). The one React style prop in the SDK, the fill custom property of the slider track (`Slider.tsx`), reaches the page only in the browser: the sections that hold it are not server-rendered, and the server sends a decorative skeleton in their place (`home.test.tsx`). How React applies a style prop in the browser was not checked.

## img-src

`'self'`, then `data:`, then `blob:`, then one origin per tile provider the host serves. The reference policy lists the tile hosts of its basemaps here, and its definition loop test requires a tile layer's origin in `img-src` as well as in `connect-src` and names the file to add it to (`layers.test.ts`). The repository does not say why the engine needs both, so treat both lists as required.

The two URL schemes are for the engine's own image handling: it decodes some images from data URLs and loads others from blob object URLs it creates itself. Both uses are in the engine's source, not in this repository's files, and they were not checked in a running browser; a host that trims them should watch its console for a report saying an image was refused.

Leave a tile origin out of `img-src` and those tiles do not load. That consequence was reasoned from the policy, not checked in a browser; the loop test requires the origin in this list and in `connect-src` and names the files to add it to (`layers.test.ts`).

## font-src

`'self'`, because the host serves its own type. The design tokens name IBM Plex Sans Variable. The SDK's optional `fonts.css` loads it from two `.woff2` files beside the stylesheet, so a page that opts in serves them from its own origin and needs `font-src 'self'`; a bundler set to inline fonts as `data:` URLs needs `data:` as well, though these files are 31 and 46 kilobytes, above Vite's default inline limit. The reference host bundles the face from its own font package, and preloads the Latin face from the same file its stylesheet names (`fontPreload.ts`). Map labels need no entry here: a label is drawn from glyph ranges the style's glyph server serves, which are fetched like other data, so the glyph host's origin goes in `connect-src`. The adapter draws labels only when the loaded style has a glyph source and a literal font stack, so a raster basemap asks for none (`MapLibreMapAdapter.ts`). A host that loads a font from a provider's origin adds that origin here.

Leave a font origin out and its font does not load, so the type falls back to the system font (`extending.md`).

## connect-src

`'self'`, then every origin anyone fetches from:

- Each tile origin, again: the reference host's loop test requires a tile origin in `connect-src` as well as `img-src` (`layers.test.ts`). The engine fetches inside its worker, whose policy is its own response's, so the same list has to cover the fetches as well as the image loads. Leave an origin out and the requests it carries are refused. This was checked in a browser for one basemap: the consumer check's quickstart leg draws the default basemap's real style with its sprite, glyph ranges, tile set and tiles answered locally, and the page reports a violation when the origin is taken out of `connect-src`. For the same style, taking it out of `img-src` raised none, because Bright's layers load no raster tiles; the `img-src` consequence for tiles is still reasoned from the policy.
- Each basemap's style hosts: a vector style URL is fetched, and a style brings its sprites, glyphs and terrain from hosts of its own. When you add a basemap, read the style and its tile sets for every host it requests and allow each in `connect-src` (`extending.md`). Leave a style's own host out and that basemap does not load: the adapter treats a style document that failed as a failed mount or basemap swap (`MapLibreMapAdapter.ts`).
- Each layer's feed, detail and identify origins (`layers.test.ts`).
- The origins of the host's own adapters: place search, suggestions and routing. The reference host allows one origin per adapter (`securityHeaders.ts`).
- The origins of any analytics the host runs. The reference host allows its analytics' two connect origins beside its script origin (`securityHeaders.ts`).

The reference host's list also includes the content delivery network one of its layer definitions serves its data file from (`world-countries.ts`). Every origin in the policy is named by something the host offers: a definition, an adapter or the analytics it chose. Nothing is allowed "in case".

## worker-src

`'self' blob:`, for the engine's worker. MapLibre runs its work in a web worker. The reference host's build emits the worker as a self-contained same-origin asset, so `'self'` covers it, including on iOS. The host gives the adapter that file's URL through its `loadWorkerUrl` option (`workerUrl.ts`), and the adapter tells the engine before any map exists, because without that the engine finds no worker inside a bundle and the map stays blank (`engineLoader.ts`). The `blob:` entry is kept because the engine can also start a worker from a blob URL, for example when the worker file is not on the page's origin; the browser route above uses it and is checked in a running browser. The same-origin case is checked: the consumer check's browser leg ([Public API](public-api.md)) serves a page that names only `@mapcairn/sdk` under a policy with `worker-src 'self' blob:`, and the engine's worker, fetched from the page's origin, runs with no violation reported.

The subtle part is caching. A worker script takes its policy from its own response, and the worker file is cached as immutable, so a copy fetched before the policy changed would keep enforcing the old one for as long as it is cached. The reference host adds a short cache key, derived from the policy, to the worker URL, so every policy change is a new address and no device is left on a stale policy (`workerUrl.ts` and `workerCacheKey.ts`). The adapter does not add a key itself: a host that caches the worker for a long time puts one in the URL its `loadWorkerUrl` resolves to, and keeps the worker same-origin.

A host that installs the packaged adapter writes this directive the same way: `'self'` when `loadWorkerUrl` resolves to a file on the page's own origin, which is what a Vite `?worker&url` import gives (the setup is in [Extending MapCairn](extending.md#show-a-real-map)). `blob:` is needed only if you serve the worker from another origin and the engine falls back to a blob URL.

The browser route (`@mapcairn/sdk/browser`) always starts the worker from a `blob:` URL, made once for the page from a script the bundle carries, so it needs `worker-src 'self' blob:` and serves no worker file; there is no option to point it at one. `buildContentSecurityPolicy` writes that directive. The consumer check serves the example page under that policy in Chromium and in Playwright's WebKit (the engine of Safari and every browser on iOS), and each draws with no violation and no console error; a failing WebKit fails the check on GitHub Actions. Firefox is drawn too when it is installed. Taking `blob:` out of `worker-src` produces a violation.

- **Older Safari.** Safari and iOS Safari before 15.5 do not support the `worker-src` directive (caniuse: unsupported up to 15.4, supported from 15.5, May 2022); they apply `child-src` to workers instead, so a page that wants a map in them adds `child-src blob:`. The defaults do not carry it, and those versions are outside the [support promise](supported-versions.md#the-promise-for-1x).
- **Trusted Types.** A page that enforces Trusted Types (`require-trusted-types-for 'script'`) cannot run the engine's worker from either route, because the engine creates it with `new Worker(string)`. That is no change: the reference host's file route has the same call.

Leave `worker-src` out and the engine's worker never loads, which the adapter treats as fatal, so the map stays blank (`MapLibreMapAdapter.ts`). Reasoned from the adapter's code. The browser leg was also run once with `worker-src 'none'` while it was written: the browser refused the worker, the console and the leg's violation report said so, and the map stayed in its error state. That run is not a standing test.

## The browser route

This section is about `@mapcairn/sdk/browser`, the route for a page that serves the SDK's files itself and needs no build step. A page that builds its own bundle with `defineMapCairnElement` needs the policy in [Embed a map](embed-a-map.md) instead, which differs in how the worker is served.

A page that draws its map with [`@mapcairn/sdk/browser`](browser-route.md) needs this policy for a map on the default basemaps. It is the one the release's consumer check serves the example page under (`BUNDLE_POLICY` in `scripts/release/bundleLeg.mjs`; a test keeps this block and that constant the same). Each line is one directive, and the header is these lines joined into one:

```text
default-src 'self';
script-src 'self';
style-src 'self';
img-src 'self' data: blob: https://tiles.openfreemap.org;
font-src 'self';
connect-src 'self' https://tiles.openfreemap.org;
worker-src 'self' blob:;
frame-src 'none';
object-src 'none';
base-uri 'self';
form-action 'none';
frame-ancestors 'none';
```

| Directive         | Why the route needs it                                                                                                                                                                                      |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `default-src`     | `'self'`, so a request of any kind that no other line names stays on your origin.                                                                                                                           |
| `script-src`      | `'self'`, for the files you serve from your own origin. No inline script is needed: load the tag's module, or call `mountMap` from a script file. An inline script of your own needs its own hash or nonce. |
| `style-src`       | `'self'`, for `browser.css` and your page's stylesheet. No `'unsafe-inline'` and no nonce: the map creates no `style`, `link` or `script` element while it runs, which the consumer check holds.            |
| `img-src`         | `'self'`, `data:` and `blob:` for the engine's images ([img-src](#img-src)), and the tile host. `https://tiles.openfreemap.org` serves both default basemaps, Bright and Fiord.                             |
| `font-src`        | `'self'`, for a font you serve yourself, such as the IBM Plex Sans files of `fonts.css`. The map's own files fetch no font.                                                                                 |
| `connect-src`     | `'self'`, and the host of the basemap's style, sprites, glyphs and tiles.                                                                                                                                   |
| `worker-src`      | `blob:`, because the engine's worker starts from a `blob:` URL your own page makes. Without it the browser refuses the worker and reports a violation, which the consumer check holds.                      |
| `frame-src`       | `'none'`: the map uses no frame.                                                                                                                                                                            |
| `object-src`      | `'none'`: the map uses no plug-in.                                                                                                                                                                          |
| `base-uri`        | `'self'`, so injected markup cannot move your page's relative addresses to another origin.                                                                                                                  |
| `form-action`     | `'none'`: the map submits no form. Allow your own pages' form targets here if the page has forms.                                                                                                           |
| `frame-ancestors` | `'none'`: no site may frame the page. Widen it if you mean the page to be framed.                                                                                                                           |

The policy covers the default basemaps only. Add origins for anything else you offer:

- **More basemaps.** With the `"layers"` tool and no `basemaps` option, a person can choose any built-in basemap, and some are served from `tile.openstreetmap.org` and `tiles.versatiles.org`. Allow each basemap you offer in `img-src` and `connect-src`, or pass `basemaps` with only those you allow. A basemap's style can name more hosts than its address does.
- **Layers.** A feed or query layer's origin and its detail origins go in `connect-src`. A tile layer's tile origin goes in `img-src` and `connect-src`, and the origin of its `identify` request, if it has one, in `connect-src` ([connect-src](#connect-src)).
- **Providers.** The origin your search, suggestion, location or layer source provider calls goes in `connect-src`.
- **Another origin for the files.** If the map's files are not on your origin, that origin goes in `script-src` and `style-src`. No check serves them that way.

Check a policy of your own in the browser's console, which names the directive to change. The consumer check holds this policy with the built-in Bright basemap's real style, with local stand-ins for its tile set, tile and sprite. It does not check a glyph request: its first view is the whole world, where the style draws no labels, so the check leaves that request out of what it requires (`bundleRun.mjs`). It does not cover the other basemaps, a layer, a provider or saving the map as an image. Which browsers need `child-src` too, and what Trusted Types prevents, are under [worker-src](#worker-src).

## The nonce question

A host that server-renders with a framework that injects inline scripts, such as a streaming renderer, cannot hash them: their content changes with every request. The reference host injects none (the Worker writes each page as a string and its one module script is a file), but it still makes one nonce per request, adds it to `script-src` beside the static hashes, puts it on that module script and sets the built policy on the response with the page (`src/server/response.ts`). A nonce is 16 cryptographically random bytes, base64-encoded, and a fresh one is made for every response (`securityHeaders.ts`).

A host that renders only in the browser needs no nonce. Its scripts are all files under `'self'`, and its one fixed inline script, if it has one, is covered by a hash.

## Building the policy from your definitions

`examples/embed/src/contentSecurityPolicy.ts` builds the header from the basemaps and layers a host offers, and `contentSecurityPolicy.test.ts` beside it shows what each kind of definition adds. `buildContentSecurityPolicy({ basemaps, layers, connectOrigins, scriptSources })` returns the policy string. It reads each origin from the definition with the SDK's own functions (`feedUrl`, `tileUrl` and `identifyUrl` from `@mapcairn/core`), so a definition that is added to the host's list adds its origins, and an origin nothing asks for never reaches the policy. The reference host does not use it: its policy is the string in `securityHeaders.ts`, and its loop test checks the definitions against that string.

What the function adds, by definition:

- A raster basemap's tile origin, in `img-src` and `connect-src`. A hybrid basemap's tile origin and its label style's origin the same way.
- A vector basemap's style origin, in `img-src` and `connect-src`, as the reference host's policy has `https://tiles.openfreemap.org` (`securityHeaders.ts`, `builtInBasemaps.test.ts`).
- A feed or query layer's feed origin and its detail origins, in `connect-src`.
- A tile layer's tile origin in `img-src` and `connect-src`, and the origin of its `identify` request in `connect-src`.

A definition names only the first host a request goes to, and a host's adapters are not definitions at all, so two kinds of origin are yours to pass in `connectOrigins`. Each must be a bare `https` origin (no path, wildcard or trailing slash), and the function throws on anything else, on a definition URL that is not `https` or has a placeholder in its host, and on a script source holding a semicolon, comma or space:

- The hosts a vector style requests for its sprites, glyphs and tile sets. Read the style and its tile sets for them, as [Extending MapCairn](extending.md) says.
- The origin of each adapter: place search, suggestions and routing. In the reference host these are written in the adapters' own code (`NominatimSearchProvider.ts`, `PhotonSuggestionProvider.ts`, `ValhallaRoutingProvider.ts`), not in a definition.

The rest is fixed in the function, as the sections above describe it: `default-src 'self'`, `'self'` in every list, no inline style, the worker from `'self' blob:` and the closing set. Whatever inline scripts your page runs go in `scriptSources` as a hash or a nonce, and the function adds no analytics or other third-party origin on its own.

Offer only what the page uses: the policy follows the list you pass. The SDK's `BASEMAPS` includes a basemap served from `tiles.versatiles.org`, and the reference host's policy leaves that origin out because the host does not offer that basemap (`securityHeaders.test.ts`).

Two limits. If the policy is served from more than one place, as the reference host's is (`_headers` and the Worker), keep the copies in step with a test, as it does (`securityHeaders.test.ts`). And the function takes the definitions as they are at the time it is called, so a catalogue that loads layers at runtime ([Serving layers to MapCairn](serving-layers.md)) needs the policy built after the layers are known, or the layers' origins listed ahead of time.

Then test it. The reference host's loop test checks its own definitions against its own policy (`layers.test.ts`); a host needs its own test that its policy lists the origins its definitions request ([Serving layers to MapCairn](serving-layers.md)), and building the policy from the same definitions, as above, is one way to make that test hold by construction. Last, load the page with the browser console open: a policy that misses an origin says so there, with the directive to add it to.

## What this guide does not say

It was written from the repository's own files, named beside each claim above, and from the engine's source for the engine's internal behaviour it names: the `data:` and `blob:` image loads, the blob worker, and the fetching done inside the worker, glyph ranges included. The sentences about what breaks when a directive is missing were reasoned from the adapter's code and the tests, not checked in a browser. None of the origin lists is reproduced here: read your own policy from your own files. The function in `examples/embed` is covered by unit tests on the strings it builds. The consumer check's browser legs load a page under the same directives for one basemap (see the worker section), which is the only place the policy was exercised in a browser outside the reference host's own tests. The quickstart leg builds the README's page and runs it under the README's policy line with the default basemap's real style, and the style, tile set, tile, sprite and glyph requests it makes to the one origin are covered. The tiles, sprite and glyphs it is given are stand-ins with the real shapes, not the provider's bytes, so a real glyph range or sprite image could still do something they do not. The `data:` and `blob:` image loads and a raster basemap are not covered.
