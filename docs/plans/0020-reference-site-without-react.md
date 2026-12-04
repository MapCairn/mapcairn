# 0020: Run the reference site on Hono, without React

Status: proposed. Tracking issue: [#1038](https://github.com/MapCairn/mapcairn/issues/1038).

## Goal

The reference site sends no React and no React Router to the browser, and the Worker renders no React. A Hono app on the Worker answers every route, renders pages as HTML with escaping done for it, and each page loads only the plain TypeScript it needs. The `<mapcairn-map>` element on `/map` is the one a customer uses. Visitors see and do the same things. The site is meant to be a small, tested example of how to build an application on the SDK.

## Ground rules

- `main` deploys on every merge, so each step leaves the whole site working. Hono answers a moved route itself and passes the paths still on React Router to it, by an explicit list, until the last step.
- The strict Content Security Policy (a per-request nonce, the three pinned inline-script hashes, no `unsafe-inline`), the security headers, redirects, page heads, languages, client error reporting, accessibility and the behaviour the browser specs hold do not get weaker. A change to what the privacy page says, or to `PRIVACY.md`, is the maintainer's.
- `hono` is an approved host dependency, never an SDK dependency; it goes in through a real `npm install` and a real `npm ci --ignore-scripts`, and the pull request names what was added. Nothing else is added without asking; the one other approved addition is `@phosphor-icons/core`, as a development dependency for the icons. The host does not add `lit` as its own dependency.
- vanilla-extract, the tokens, Vite and `examples/embed` (a React app, so that using the element from React stays checked) are unchanged. The SDK packages and the `<mapcairn-map>` API do not change for this work.

## Baseline

Production build of `main` at 0.3.0, medians of 7 rounds, Pixel 7 viewport, processor four times slower (`measure:speed` and a plain paint script, one server for both sides, so the spread is noise):

| Page       | JS preloaded          | React and React Router in it                | FCP, CPU throttle | FCP, 1.6 Mbit/s and 150 ms |
| ---------- | --------------------- | ------------------------------------------- | ----------------- | -------------------------- |
| `/`        | none (inline scripts) | none                                        | 92 ms             | 956 ms                     |
| `/privacy` | 370 KB raw, 118 KB gz | 334 KB raw, 105 KB gz (about 90% of the JS) | 96 ms             | 1284 ms                    |
| `/map`     | 393 KB raw, 123 KB gz | the same 334 KB raw, 105 KB gz              | 100 ms            | 1280 ms                    |

The map engine and its worker load on demand and are not part of this. The Worker bundle is 2.8 MB raw (745 KB gz); `server-build` is 1.96 MB of it, of which an estimated 0.35 to 0.45 MB is React and React Router. A spike measured Hono and its HTML helper at about 22 KB raw, 9 KB gz in the Worker. These are estimates until step 4 measures the same figures again.

Lighthouse is part of the baseline and of the acceptance. CI audits `/` and `/map` through `packages/web/lighthouserc.json`, and step 1 adds `/privacy`. Fresh medians on `main` at 0.3.0 (Lighthouse 13.4.1, production build served by `vite preview`, local machine, so compare states and not machines; accessibility, best practices and SEO were 100 on every page and run):

| Page       | Mobile performance (5 runs) | FCP / LCP, mobile | Desktop performance (3 runs) |
| ---------- | --------------------------- | ----------------- | ---------------------------- |
| `/`        | 98 (98 to 99)               | 1.7 s / 2.1 s     | 100                          |
| `/privacy` | 65 (65 to 70)               | 5.4 s / 5.7 s     | 95                           |
| `/map`     | 54 (50 to 60)               | 6.5 s / 18.5 s    | 76                           |

The rule for every step: no page scores lower than its baseline in any category, `/` keeps its 0.95 floor and its 1s, and the aim is to raise `/privacy` and `/map`. Step 4 records before and after.

A visitor to `/privacy` downloads a router and a UI runtime to read a document, and `/` already ships no script file. That is enough reason to go on, and the maintainer has decided to.

## Design

### Hono on the Worker

`workers/app.ts` becomes a Hono app. `/health`, the moved-page redirects, the security headers (including the response headers `entry.server.tsx` sets today: `Content-Type`, `Cache-Control: no-cache`, and the nonce policy set before the body so the default is not applied) and the last-resort 500 keep their behaviour, as middleware. Pages and the text routes are Hono routes. React Router handles only an explicit list of paths still to move, so Hono, not React Router, answers an unknown path with the not-found page and a wrong method with 405 and an `Allow` header, neither of them logged (`serverErrors.ts`). A route moves by registering it, removing it from the list and deleting its React Router module.

Hono's own router is used: it has no dependencies, is MIT and is small. `log-error` keeps its checks in order (Origin, `Content-Length`, size, then body) as middleware before the body is read.

### Rendering: `hono/jsx` on the server

Pages are components in `hono/jsx`, rendered to a string on the Worker, with no client runtime. It escapes text and attribute values and quotes attributes, and the present components port closely (`ProductPage.tsx` 524 lines, `FoundationSections.tsx` 395); React-only props (`className`, `defaultChecked`, camelCase SVG attributes, `charSet`, `crossOrigin`) are checked by renderer tests rather than assumed. Each file takes `/** @jsxImportSource hono/jsx */`; step 1's first test proves that on Workers and under Vitest, where `@vitejs/plugin-react` is in use.

Raw output is the one escape hatch (`dangerouslySetInnerHTML`). Its sources are named and few: the theme bootstrap, the two product-page scripts, the skeleton markup (`chromeSkeletonHtml`), highlighted code samples and JSON-LD. JSON-LD must escape `<` and U+2028/2029, tested with a `</script>` payload. Biome's `noDangerouslySetInnerHtml` stays on, with its exemptions only in those places; no new lint check is written.

Rejected: `hono/html`, a tagged template, because it does not quote attribute values (the spike produced `title=a onmouseover=alert(1)` from an unquoted placeholder); it is the fallback if `hono/jsx` fails on Workers. Rejected: Lit server rendering (`@lit-labs/ssr` is a labs package, and the element draws only in a browser), Astro and other content frameworks (a second build system, a hash-only policy), and a smaller React-compatible runtime (the compatibility risk this plan removes).

### Assets, heads and the policy

A Vite plugin, in the style of `elementsPreload` (which it absorbs, so the map page's elements-chunk preload comes from the same place), emits one client entry per page and exposes `{ script, preload[], css[] }` for each as a virtual module the Worker imports. A spike showed this works with `@cloudflare/vite-plugin`: the client environment builds before the Worker, the URLs are inlined hashed, the CSS-only chunks must be read after Vite drops the empty ones (`writeBundle`, not `generateBundle`), and in dev the module answers with source URLs and `/@vite/client`. The Cloudflare plugin is then used in dev too, so `cf dev` runs the Worker that production runs. The spike ran beside `reactRouter()` in the one client build, which is the arrangement steps 1 to 3 need; a test stand-in for the virtual module serves Vitest.

One `Document` component writes the head for every page from the page's data: `lang`, `dir` and `data-fixed-language` on fixed-language pages (the pinned bootstrap reads it), the two `theme-color` tags, the pinned bootstrap, the tags `buildPageMeta` builds today (its tests carry over), the font preloads, JSON-LD, the page's assets and preloads. The nonce comes from `generateNonce` and the policy from `buildContentSecurityPolicy`, unchanged. The three inline scripts stay inline and hashed: the bootstrap, the copy buttons and the old map-link redirect (which must run before paint); `/` still loads no script file (`e2e/product.spec.ts` checks it).

### The browser side: plain TypeScript

No framework in the browser. A shared host module (the message store, language, `lang` and `dir`, the tab title, `installErrorReporting`, reload) is installed by every page that follows the visitor's language or reports errors, and lands in step 1 so later steps reuse it. A page with more behaviour loads one entry that calls tested functions: the error page's reload, and on `/map` the services, the element and its properties, the `Brand` placed into the element's brand slot, the element's `dir`, the placeholder hand-over, the reload on `mapcairn-notice-action` and the WebMCP tools (a hook today, a function after). Entries stay thin so the coverage floor measures behaviour, not wiring.

The privacy page's text in the visitor's language is an open question below. Icons are the other: `@phosphor-icons/react` goes.

## Tests

- Escaping: text and attribute values with `& < > " '` and a payload such as `" onmouseover=`; nested components; `null` and arrays; the React-only props above; raw output only from the named sources. Written before the renderer, and read by a security review.
- Each moved page: head, status, headers, the nonce on every script tag, language and direction, compared with today's output; `PrivacyPage.english.snap.html` is the oracle for the privacy text. 404 and 405 answers and the log rule.
- `inlineScriptsBuild.test.ts`, which guards the pinned hashes against bundler rewrites, is rewritten in step 1 to render through the built Worker entry instead of React Router's server build, keeping its per-page counts.
- The asset plugin: built HTML names files that exist, with their preloads; a page's client build holds no `react`.
- The existing browser and accessibility specs run unchanged against each step. A spec changes only when it tests React itself (`__reactRouterContext` in `e2e/product.spec.ts`, `e2e/app-shell.spec.ts`).
- Unit tests built on React Router stubs or Testing Library port with their page. Step 4 extends `scripts/noReact.mjs` (it already takes manifest packages) as its failing check first: no React in the host's manifests, client build or server build.
- Coverage stays at the `packages/web` floor, with no exclusion added except the Worker's and a client entry's thin wiring where the reason is written beside it.

## Order of work

1. **Foundation, the shared host module and the privacy page.** Hono app and middleware, 404/405, the not-found and error page Hono answers with, drawn in full in every offered language (not a minimal page), with its reload icon path pasted in, the asset plugin and per-page entries, `Document`, the escaping tests, dev through the Cloudflare plugin, the shared browser host module (language, title, error reporting, reload), the text routes (`robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt`, `index.md`) and `/privacy`, the build-output CSP test. Files: `workers/app.ts`, `vite.config.ts`, `vite/`, new `src/server/`, `src/host/`, `src/app/PrivacyPage.tsx`. Reviewed and merged before steps 2 and 3 start.
2. **Product page, the error pages and `log-error`.** `/` with its two inline scripts and the old map-link redirect; the not-found and error pages complete, replacing the React `ErrorPage` and the Worker error page's duplicate of it and its pasted reload icon path with the generated icon; client error reports. Files: `src/product/`, `src/app/ErrorPage*`, `src/routes/`, `src/composition/errorReporting.ts`.
   Left for the later steps: the React `ErrorPage`, `useErrorPageMessages`, the root error boundary and `entry.client.tsx` still serve the paths left on React Router (`/map` and the style guide), so the Worker's error page and the React one coexist until step 4. The Worker has its own `server/Icon.tsx` (the icons are Phosphor's outlines pasted as paths, because step 2 added no icon package) and `server/Brand.tsx` beside the React `parts/Icon` and `app/Brand.tsx` that `/map` and the style guide use; step 3 or 4 removes the React ones.
3. **The map page and the design guide**, which draw the same element with the same services (development and e2e builds only for the guide, gated by mode so `verifyNoTestSeam.mjs` passes both ways). The document, skeleton, skip link, services, element, languages, WebMCP tools, no-script notice and no layout shift. Full `npm run e2e` and `npm run a11y`; an independent review of the policy and header changes. Files: `src/routes/map.tsx`, `src/app/HostMap.tsx`, `src/webmcp/`, `src/designGuide/`.
4. **Remove React.** Delete `react`, `react-dom`, `react-router`, `@react-router/dev`, `@vitejs/plugin-react`, the React testing tools and the icon package; replace `react-router build` and `react-router typegen` in the `build:e2e` and `typecheck` scripts with Vite and `tsc`; drop the React chunk groups and stubs from `vite.config.ts`; measure again as in the baseline and record before and after, and lower the Worker bundle ceiling in `src/workerBundle.test.ts`, raised in step 1 to 3.1 MB; update the documents; delete this plan.

Steps 2 and 3 may run in parallel once step 1 has merged: the router, `Document`, the host module and the reload helper are all in step 1. Both edit the route list and the entry list, so each rebases on the other, and a reviewer reads the merged result for duplicates.

## Documents to update

Step 1: the paragraph on the Worker entry in `AGENTS.md` and `ARCHITECTURE.md` (layers, composition, lines on the design guide). Step 4: `README.md`, `AGENTS.md` (commands, the host paragraph, the bootstrap-hash rule), `ARCHITECTURE.md`, `DESIGN.md` (icons, React mentions), `docs/guides/repository-reference.md`, `docs/assurance-case.md`, the docs-site guides `content-security-policy`, `add-to-the-reference-site`, `performance` and `capability-matrix`, `.github/dependabot.yml`, the security and UI review skill files (then `npm run agents:sync`), and a new guide, "How the reference site is built". `PRIVACY.md` and the privacy page's text do not change.

## Risks

- A rendering helper is a security surface. It is Hono's, covered by our escaping tests, a short list of raw sources and a security review in step 1 and again for the map page's policy.
- The build is the part most likely to surprise: dev and production differ, and the spike found two ordering traps. Step 1 carries it and its tests, so a failure shows before pages move.
- Behaviour React held for free: focus, announcements, the language switch, the placeholder hand-over on `/map`. Native scroll restoration replaces `ScrollRestoration`; the pages are separate documents, so no change is expected. The specs on these run each step.
- Two agents in steps 2 and 3 can drift in style or collide on shared files; step 1 carves the shared code out, and the merged result is reviewed.
- Page weight could rise if a page loads shared code it does not need; the baseline table is the check in step 4.

## Decided and open

Decided: go ahead (the maintainer); Hono as the router and its JSX for server rendering; `hono` approved as a host dependency; four steps; no `lit` dependency in the host; the privacy page has the server write English as the page and each other offered language in a `<template>` inside `main`, which the browser clones into place (the specs hold one `main` and one `lang`); host icons are generated as inline SVG the way `packages/map` does, with `@phosphor-icons/core` as a host development dependency, and the icon rule in `.dependency-cruiser.cjs`, `DESIGN.md`, the harmony rules and Biome changes with it (step 4 removes `@phosphor-icons/react`); `@hono/zod-validator` is not added, because `log-error` checks Origin, length and size before it reads a body, so it keeps `schema.parse` in the handler.

Open:

- **Release.** The host is not a published package, so this ships as host changes. Whether release notes mention it is the maintainer's call.
