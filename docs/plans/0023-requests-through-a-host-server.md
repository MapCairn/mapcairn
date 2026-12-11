# 0023: Requests through a host's own server

Status: proposed. Tracking issue: [#45](https://github.com/MapCairn/mapcairn/issues/45).

## Goal

A host whose map data sits behind a login, or that sends every request through its own server, can do so without forking the SDK. It can add credentials to the map engine's requests for chosen origins only, send provider traffic through a proxy on its own origin, and learn from a typed error when access is refused, with one refresh and one retry. The reference site's requests do not change: its browser still talks to the providers directly.

## Ground rules

- From `#45`: the SDK never shows a sign-in screen and never stores a credential. No credential, token or session value goes into a URL the SDK writes, the permalink, settings storage, an announcement or an error the SDK raises or reports.
- The reference site keeps its non-goal ("Proxying layers" in `ROADMAP.md`) and `PRIVACY.md` does not change. Everything here is for other hosts.
- No new package and no new runtime dependency. The proxy is a documentation recipe.
- Core stays free of the engine and browser globals: the request types are engine-neutral, and only `adapter-maplibre` maps them to MapLibre's `transformRequest`.
- `sites/docs/docs/guides/public-api.md` decides what is breaking. A new member of a union a host consumes is breaking after `1.0.0` unless that guide names the union as open; a new optional option or member is not. The last breaking change lands around 17 December 2026, before `1.0.0`.
- Merges with `#195`: its proposed `requestPolicy` hook becomes the `requests` option below, so there is one request hook, and its retry and limit settings arrive later as optional members of the same object. Its request signing is dropped (see "Decided and open").
- Plan 0024, a server contract ([#1603](https://github.com/MapCairn/mapcairn/pull/1603)), uses this plan's error family, rules and stable ids, and proposes the one fetching `LayerSource` the SDK would ship; that source takes the same rules.
- Heavy work belongs on the server (maintainer's principle, see "Decided and open"): where a contract is touched, it accepts data a server prepared rather than asking the browser to compute it.

## Design

### What the SDK fetches today

The SDK makes network requests in one place only: the MapLibre adapter, through the engine. That covers the style, its sources, sprites and glyphs, basemap tiles, data layer tiles (`DataLayerTileRequests` in `packages/adapter-maplibre/src/dataLayerTileRequests.ts` sets `referrerPolicy: "no-referrer"` and a cache mode on them) and the second map that `toImage` draws (`renderMapOpener.ts` passes the same `transformRequest`). The engine fetches raster tiles with `fetch`, not an `<img>`, because a raster source asks with `supportImageRefresh` on by default (`doImageRequest` in `maplibre-gl` 6.21), so headers and the credentials mode reach image tiles too. The browser bundle also loads parts of itself with a dynamic `import()` (`embeddedWorker.ts`), which `script-src` already allows for the bundle's own origin.

Every other request is made by a port the host supplies: `LayerSource`, `SearchProvider`, `SuggestionProvider`, `RoutingProvider`, `FeatureQuery` and the loader of `createRuntimeLayerCatalogue`. The SDK ships no fetch adapter for any of them (`FetchLayerSource`, `NominatimSearchProvider`, `PhotonSuggestionProvider` and `ValhallaRoutingProvider` are in `packages/web`), and the browser bundle stands in fakes when a page gives none (`packages/sdk/src/browser/services.ts`). A host's own adapter already chooses its URL, headers and credentials mode, so for the ports the SDK owes a host an error kind that says access was refused, an interface that says so, and the rule matcher to reuse.

### Options

1. **Error kinds only, plus guidance.** Add `unauthorised` to each port's error union and leave everything else to the host. Cheapest, but the engine's requests stay out of reach: a host cannot add a header to a tile request, rewrite a tile URL to its proxy, or react to a `401` on a tile, because `createMapLibreMapAdapter` takes only `loadWorkerUrl`.
2. **Error family, plus one `requests` option on the adapter, `mountMap` and the element** (chosen). A shared error base with the same failure kinds on every port, and a data-shaped list of per-origin request rules with an `onUnauthorised` hook, applied by the adapter to every engine request. Ports stay host-written. Costs one core type file, a composition step in `DataLayerTileRequests`, a single-flight refresh in the adapter and an option on the mount.
3. **Option 2, plus fetch adapters shipped in the SDK** for search and routing too. Hosts would write less, but the SDK would take on provider-specific search and routing formats as public API before `1.0.0`. Not now; only plan 0024's layer source is proposed.
4. **A free `transformRequest` function** in place of rules (the engine's own shape). Most flexible, but credentials are not scoped by construction: one careless function sends a bearer token to every basemap host. Rejected; a rule list covers headers, credentials and proxying.

### The error family (breaking, before `1.0.0`)

A shared base in `packages/core/src/ports/errors.ts`:

```ts
/** What went wrong with a request, the same for every port. Open: kinds may be added in 1.x. */
export type RequestFailureKind =
  | "network" // no answer: refused connection, blocked by CORS, offline
  | "unauthorised" // 401 or 403
  | "rate-limited" // 429
  | "server" // 5xx
  | "invalid"; // any other status, or an answer that could not be read

/** The base of every port's error. */
export class ServiceError<K extends string = string> extends Error {
  readonly kind: K;
  /** The HTTP status, when an answer came. Never a URL or a header. */
  readonly status?: number;
}

/** The failure kind for an HTTP status that is not a success. Throws a `RangeError` for 2xx. */
export function failureKindForStatus(status: number): RequestFailureKind;
```

`failureKindForStatus`: 401 and 403 are `unauthorised`, 429 `rate-limited`, 500 to 599 `server`, and every other status `invalid`, including 400 and 404 (the request did not fit the service, which `serving-layers.md` treats as the host's configuration), 1xx, and a 3xx that reached the caller (a fetch follows redirects, so one that arrives was not followed).

`SearchError`, `LayerError`, `RoutingError` and `FeatureQueryError` extend `ServiceError`, and each kind union becomes `RequestFailureKind` plus the kinds only that port has (`empty`, `no-route`, `unsupported`, `aborted`). `CatalogueFailure` becomes `RequestFailureKind`: `createRuntimeLayerCatalogue` reads the kind of a `ServiceError` its loader throws, and any other throw stays `network` as today. `MapEngineError` keeps its `reason` and gains an optional `failure?: RequestFailureKind` for a style refused by its server. `MapTileLayerUnavailable` is also the type of the slow, recovered and wrong-format events (they are aliases of it), so the field goes on a new `MapTileLayerFailure extends MapTileLayerUnavailable`, which only `tileLayerUnavailable` carries.

`SearchError` loses `failed` and `offline`. A search that got no answer is `network`; whether the device is offline is read from `DevicePreferences` by the interface, as a layer does now, so the reference host's search adapters drop their `isOnline` option (`createServices.ts`). The failure-kind unions are declared open in `public-api.md` beside the five unions already exempt, so a host handles a default branch and a later kind is additive.

| Port error                     | Before                                                                     | Removed             | Added                                          |
| ------------------------------ | -------------------------------------------------------------------------- | ------------------- | ---------------------------------------------- |
| `SearchErrorKind`              | `offline`, `rate-limited`, `failed`                                        | `offline`, `failed` | `network`, `unauthorised`, `server`, `invalid` |
| `LayerErrorKind`               | `network`, `invalid`, `empty`, `aborted`                                   | none                | `unauthorised`, `rate-limited`, `server`       |
| `RoutingErrorKind`             | `network`, `invalid`, `no-route`, `rate-limited`, `aborted`, `unsupported` | none                | `unauthorised`, `server`                       |
| `FeatureQueryErrorKind` (beta) | `network`, `invalid`, `unsupported`, `aborted`                             | none                | `unauthorised`, `rate-limited`, `server`       |
| `CatalogueFailure`             | `network`, `invalid`                                                       | none                | `unauthorised`, `rate-limited`, `server`       |

`network` narrows to "no answer"; an error status is now one of the other kinds (the `LayerSource` remark that `network` "includes 401 and 403" until `unauthorised` exists is rewritten). The reference host's adapters adopt the split, so its requests and privacy stay as they are but an error status there says what happened in place of "Check your connection".

Before and after, for a host that writes a layer source:

```ts
// Before: every error status is "network".
if (!response.ok) throw new LayerError("network");

// After: the status says which.
if (!response.ok) throw new LayerError(failureKindForStatus(response.status));
```

And for a host's search provider and a host that reads its errors:

```ts
// Before
throw new SearchError(navigator.onLine ? "failed" : "offline");
switch (error.kind) { case "offline": case "rate-limited": case "failed": ... }

// After: no answer is "network"; handle the shared kinds once, with a default branch.
throw new SearchError("network");
if (error instanceof ServiceError && error.kind === "unauthorised") { ... }
```

### The `requests` option (additive)

One engine-neutral type in core (`packages/core/src/ports/requests.ts`), taken under the one name `requests`:

```ts
export interface RequestRule {
  /** An origin, or an origin and a path, such as "https://tiles.example.org/private/". */
  readonly match: string;
  /** Replaces the matched prefix: a URL prefix, or a path starting with one "/" on the page's own origin. */
  readonly rewrite?: string;
  /** The fetch credentials mode for these requests. Left out, the browser's default (`same-origin`). */
  readonly credentials?: "same-origin" | "include";
  /** Headers for these requests, read on every request so a fresh token is used. */
  readonly headers?: (url: string) =>
    | Readonly<Record<string, string>>
    | Promise<Readonly<Record<string, string>>>;
}

export interface MapRequestOptions {
  /** The first rule that matches applies; a request no rule matches is sent unchanged. */
  readonly rules?: readonly RequestRule[];
  /** Called when a request a rule matched is refused. See "Single flight". */
  readonly onUnauthorised?: (failure: {
    readonly url: string;
    readonly status: 401 | 403;
  }) => Promise<void>;
}

/** The rule that applies to a URL, for a host's own ports to reuse. */
export function matchRequestRule(rules: readonly RequestRule[], url: string): RequestRule | undefined;

/** The problems with a list of rules, as `rules[i].field: message` lines; empty when they are usable. */
export function checkRequestRules(rules: readonly RequestRule[]): readonly string[];
```

**Where it is given.** `createMapLibreMapAdapter({ loadWorkerUrl, requests })`; `mountMap(element, { requests })`; the `requests` property of the browser bundle's element. `requests` is a member of `MapCairnOptions` in `@mapcairn/map`, which both mounts read, and `MapServicesInput` (`packages/map/src/element/defaults.ts`) gains it, so the bundle's `buildServices` builds `createMapAdapter` from it for each map (`BUNDLE_DEFAULTS` in `packages/sdk/src/browser/mountMap.ts` builds one adapter factory at module level today). `MapAdapterFactory` stays `() => MapAdapter`. The `@mapcairn/map` element never builds an adapter: its host passes the same object to its own `createMapLibreMapAdapter`, and the element, given `requests` while its services already hold `createMapAdapter`, warns once with that fix. On both elements the property is read once, when the map mounts; the guide says to set it before the element is connected, and a change afterwards applies at the next mount.

**Matching.** A URL matches when its parsed origin equals the rule's origin exactly and its path starts with the rule's path on a `/` boundary, so `https://tiles.example.org` never matches `https://tiles.example.org.other.net/`, and `/private` never matches `/private-x`. `match` is `https`, or `http` on `localhost`, `127.0.0.1` or `[::1]` for development, with no query or fragment. `matchRequestRule` is exported so a host's own layer source, search and routing scope their headers the same way, and plan 0024's layer source takes the rules unchanged.

**Checking.** `checkRequestRules` is pure. `mountMap` and the elements run it first and throw a `MountMapError` that names the rule. The adapter, which rejects only with `MapEngineError` (`ports/errors.ts`), rejects `mount` with reason `load-failed` and the problem lines in its message, and sends no request.

**Proxying.** `rewrite` sends a provider's requests to the host's own server: `{ match: "https://tiles.example.org/", rewrite: "/map-proxy/tiles/" }`. Definitions keep the provider's URLs, so `validateLayerDefinition`, `detail.origins` and `identifyRequestUrl` stay as they are, and the same definitions work with and without a proxy. A path `rewrite` is resolved against the page's `document.baseURI` once, on the main thread, when the option is read, so the transform deals only in absolute URLs; the bundle's engine worker is a `blob:` and could not resolve a path itself. A same-origin proxy gets the host's cookies by default, so a cookie session needs no `headers` at all.

**Composition in the adapter.** `DataLayerTileRequests.transform` matches its templates against the original URL first (no referrer and the cache mode for a data layer's tiles stay the SDK's), then the matching rule rewrites the URL and adds headers and credentials. The export map uses the same transform. A rule cannot change `referrerPolicy`: a provider that requires a `Referer` gets it from the proxy.

**Redirects.** A browser drops `Authorization` when a request is redirected to another origin, but keeps any other header. The guide tells a host to carry a bearer token in `Authorization` only, never in a custom header, and a test proves the cross-origin redirect case.

**Single flight.** Each adapter keeps one flight; its export map shares it.

- The transform records, for each request a rule matched, the generation it was sent in. A refusal (401 or 403) of a request from the current generation starts a flight if none is pending: the adapter calls `onUnauthorised` once with the URL and status, and every refusal while it is pending joins it. A refusal of a request sent before the last flight began is answered by that flight, not counted as a second.
- When the hook resolves, the generation moves on and the adapter asks once more: a tile, vector tile or heatmap layer through its own `refreshLayer` (the path in "Refreshing one layer", `ARCHITECTURE.md`), a basemap by loading its style again.
- A style refused while the map is mounting does not go to `failPending` (`failureDetection.ts`) straight away: with a matching rule and a hook, the pending load waits for the flight and loads the style once more; a second refusal fails it with `MapEngineError("load-failed")` and `failure: "unauthorised"`.
- A refusal from the new generation is final: the layer reports `tileLayerUnavailable` with `failure: "unauthorised"`, and the hook is not called again until a matched request succeeds or the person presses Try again, which re-arms it.
- A hook that rejects counts as a final refusal. A hook that has not settled after a wait (a named constant, set in step 3 by measuring a token refresh) counts as one too, and its late answer is ignored.
- Several maps on one page each keep their own flight. The guide's hook is itself single-flight, so one token refresh serves them all and the host's own ports.

**Ports.** A host's own `LayerSource`, `SearchProvider` or `RoutingProvider` adds its own headers through `matchRequestRule`, refreshes and retries once before it throws `unauthorised`; the guide shows it with the same hook. The SDK adds no hook to `Services`, because only the engine hides its responses from the host.

### What a person sees

Every surface already has a failed state; `unauthorised`, `server` and `rate-limited` get their own words in it, the same controls (Try again only when the person asks) and one announcement through `LiveRegion`. Nothing retries on its own beyond the one retry after `onUnauthorised`, which is silent. A host with a sign-in replaces the words through its catalogue.

| Key                                    | English (en-GB)                                          | Afrikaans (af)                                                 |
| -------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------- |
| `layers.status.loadFailedUnauthorised` | Could not load: access was refused.                      | Kon nie laai nie: toegang is geweier.                          |
| `layers.status.loadFailedServer`       | Could not load: the provider had a problem.              | Kon nie laai nie: die verskaffer het 'n probleem gehad.        |
| `layers.status.loadFailedRateLimited`  | Could not load: too many requests. Wait a moment.        | Kon nie laai nie: te veel versoeke. Wag 'n oomblik.            |
| `announce.layerUnauthorised`           | {name} could not load: access was refused.               | {name} kon nie laai nie: toegang is geweier.                   |
| `announce.layerServerFailed`           | {name} could not load: the provider had a problem.       | {name} kon nie laai nie: die verskaffer het 'n probleem gehad. |
| `announce.layerRateLimited`            | {name} could not load: too many requests. Wait a moment. | {name} kon nie laai nie: te veel versoeke. Wag 'n oomblik.     |
| `error.search.unauthorised`            | Access to search was refused.                            | Toegang tot die soektog is geweier.                            |
| `error.search.server`                  | Search had a problem. Try later.                         | Die soektog het 'n probleem gehad. Probeer later.              |
| `error.routing.unauthorised`           | Access to the routing service was refused.               | Toegang tot die roetediens is geweier.                         |
| `error.routing.server`                 | Routing service had a problem. Try later.                | Die roetediens het 'n probleem gehad. Probeer later.           |

`error.search.failed` is removed with its kind; search's `network` reuses `error.search.offline` when the device reports offline and a new `error.search.network` ("Search service not reachable. Check your connection.", "Soekdiens is nie bereikbaar nie. Kyk na jou verbinding.") otherwise, and `invalid` reuses the wording of `error.search.failed`. The existing "Could not load" keys and `announce.layerLoadFailed` are reused for `network` and `invalid` only. A session that ends while the map is open fails per layer: each layer shows its own status, the basemap keeps drawing what it has, and the rest of the map works. The Afrikaans is a draft for review in the step's pull request.

### Content Security Policy

A host that proxies everything can shrink `connect-src` and `img-src` to `'self'` (and the proxy's origin, if it is another). The engine fetches in its worker: the browser bundle's worker is a `blob:` and inherits the page's policy, and a worker loaded from a URL takes its own response's policy (`content-security-policy.md`), so the same list must cover it there. A header on a cross-origin request makes the browser send a preflight, so a provider reached directly with `headers` must answer `OPTIONS` with `Access-Control-Allow-Headers`, and `credentials: "include"` needs `Access-Control-Allow-Credentials` and a named origin, not `*`. A same-origin proxy needs neither. `worker-src` and `script-src` do not change.

### The proxy recipe (documentation only)

A new guide, `sites/docs/docs/guides/requests-through-your-server.md`, with two recipes: a Cloudflare Worker, and a generic reverse proxy. Both:

- Forward only to a fixed list of upstream origins, matched on the whole origin, so the proxy is never an open relay. Only `GET` and `HEAD`, and no redirect followed to an origin off the list.
- Strip the visitor's cookies and `Authorization` before forwarding to a third party, and add what the provider's terms require (a `Referer` or a `User-Agent` naming the host), with nothing else about the visitor.
- Cache by the upstream's `Cache-Control`, and limit requests per client and per upstream, answering `429` with `Retry-After` once over the limit, so the proxy never loads a public service more than browsers would.
- Pass the upstream status through, so the SDK's error kinds stay right.

The guide also says what changes in the host's own privacy notice: the provider then sees the host's server, not the visitor.

### Server-prepared data: what the contract accepts

The SDK accepts work a server has done and does not redo it in the browser.

- **Filters.** A layer's control values reach the provider as URL template parameters, which is the server-side filter. `ControlValues` stays `Record<string, string>`: the new control kinds in `#62` (multi-select, text, from and to) serialise to strings, a multi-select as its values each percent-encoded and joined with `,` (so a comma inside a value is `%2C`), a range as two parameters. A client-side filter over loaded features is only for a provider that cannot filter. `#176`'s opacity and order are the person's view and never reach a provider. Forced now: `ControlValues` is not widened to arrays in `1.x`.
- **Truncation and paging.** A query asks for `{limit}`, which is `maxFeatures` plus one, and one extra feature back means "more exist" (`serving-layers.md`). `LayerSource.load` may resolve to `readonly LayerFeature[]`, as today, or to `{ features, truncated?, next? }`: `truncated` says more exist without the extra feature, and `next` is reserved for a later page (the SDK reads it in no `1.x` release until a step adds it). The interface reads both shapes; a host's existing source keeps compiling. `FeatureQuery` and `FeatureSelection` are `@beta`, so a flag there can wait for plan 0007.
- **Stable ids.** `LayerFeature.id` is the string of the provider's `fields.id` value, unchanged across loads and the same in a `FeatureRef` (`layerId`, `featureId`) a server keeps, when that value is unique in the provider's answers. Two ids the SDK makes take a form no provider id can: a feature with no usable id takes its position (`decoders.ts`), and a duplicate kept when two answers are joined across the antimeridian is renamed (`joinResponses` in `feed.ts`). Both become `~` followed by a digit (`~3`, and `~1~` before the original id), and a provider id that starts with `~` gains one more `~`, so an SDK-made id is never stable and never equals a provider's. A tapped feature's `featureId` is the same `LayerFeature.id` (the `mapcairn:id` property the adapter draws), and a tile layer's identify answer takes its ids from the `identify.fields.id` path by the same rule. Forced now: this form and wording, in `ports/layers.ts`, `ports/selection.ts` and `ARCHITECTURE.md`, before `#49` and `#1507` build on it.
- **Clustering and simplification.** A server may answer a query with clusters and with geometry simplified for the view. Both are additive: a `{zoom}` placeholder in a query URL and a definition field naming a cluster's count (`#183`). The SDK clusters on the client only for a feed.
- **Routes, areas, catalogues and images.** Routes and travel-time areas already come from a `RoutingProvider`, definitions from `createRuntimeLayerCatalogue`, and a server-rendered image is `#53`. Nothing changes here.

## Tests

The work starts with these failing tests:

1. `failureKindForStatus` (core): 401 and 403 `unauthorised`, 429 `rate-limited`, 5xx `server`, 1xx, 3xx and other 4xx `invalid`, 2xx a `RangeError`; a property test over 100 to 599.
2. Contract suites (`packages/core/src/contracts`): the fakes of search, routing, layers and feature query can be scripted to fail with each `RequestFailureKind`, every error is a `ServiceError` with a kind of its port's union, and a `status` never holds anything but a number. The reference host's adapters (`packages/web/src/adapters`) map a scripted `401`, `404`, `429`, `500` and a dropped connection to the right kind, with a test each.
3. Interface: a layer that fails `unauthorised`, `server` or `rate-limited` shows its own status and announces once; search and routing show their messages; search's `network` says offline only when `DevicePreferences` does; a load that resolves to `{ features, truncated: true }` says to zoom in as the extra feature does. Fake ports, no browser.
4. Ids (core): a missing id becomes `~<position>`, a joined duplicate `~<n>~<id>`, a provider id `~x` becomes `~~x`, and a unique provider id is unchanged across two loads.
5. Rules (core and adapter, against `FakeMapLibreMap`): headers and credentials reach only matching URLs; `https://tiles.example.org` sends nothing to `https://tiles.example.org.other.net/`, and `/private` nothing to `/private-x`; `http://localhost` is accepted and other `http` refused; a path `rewrite` becomes an absolute URL on the page's origin and keeps path and query; the data-layer referrer and cache mode survive; the export map uses the same transform; a bad rule rejects `mount` with `MapEngineError` and sends nothing.
6. Single flight: twenty refused tiles call `onUnauthorised` once with a status, then refresh each source once; a refusal of a request sent before the flight does not count as a second; a second refusal reports `failure: "unauthorised"` and does not call the hook again until a matched success or Try again; a rejecting or never-settling hook ends as a final refusal; a style refused at mount waits for the flight before it fails.
7. No leak: a header provider returns a sentinel token; after loads, a refusal, a retry, an export, a permalink write and an error, the sentinel appears in no URL the fake engine was asked for, no `UrlState` or `SettingsStore` write, no announcement and no error message, `status` or `mapcairn-error` detail.
8. Browser (`packages/web/e2e`, a fixture page, not the reference site): with Playwright route interception, a rule's header reaches the matching origin and no other, a rewritten tile is served from the page's origin, a cross-origin `302` from a matched origin reaches the other origin without `Authorization`, and the sentinel is in no request URL, `localStorage`, `sessionStorage` or client error report body.
9. Docs: the recipes are type-checked (`ts check` blocks) where they are TypeScript, and the guide's claims are read by `review-docs`.

## Order of work

1. **The error family** (breaking, before 17 December). `ServiceError`, `RequestFailureKind`, `failureKindForStatus`, the widened unions, `failed` and search's `offline` removed, the unions declared open in `public-api.md` and in the list `release:plan` exempts (`scripts/release/apiChanges.mjs`), the fakes and contract suites, the reference host's adapters, the message keys in English and Afrikaans, the interface states. Files: `packages/core/src/ports/errors.ts`, `ports/layers.ts` (the remark), `contracts/`, `fakes/`, `messages/en-GB.ts`, `languages/af.ts`, the layer status and search and routing messages in `packages/map`, `packages/web/src/adapters/*`, API reports. Title with `!`. Tests 1 to 3.
2. **Ids and results** (breaking, before 17 December). The id form in `decoders.ts` and `feed.ts`, the stable-id wording, the union result of `LayerSource.load` read by the interface, and the string-valued `ControlValues` rule, in `ports/layers.ts`, `ports/selection.ts` and `ARCHITECTURE.md` ("Data layers"). Test 4 and the result part of test 3.
3. **`requests` on the adapter** (additive). `ports/requests.ts` with `matchRequestRule` and `checkRequestRules`, composition in `dataLayerTileRequests.ts`, the single flight and the optional `failure` fields in `adapter-maplibre`. Tests 5 to 7.
4. **`requests` on `mountMap` and the elements** (additive). `MapCairnOptions` and `MapServicesInput` gain `requests`, the bundle's `buildServices` builds the adapter from it, the `@mapcairn/map` element's warning, the browser fixture. Test 8.
5. **The guide and recipes**: `requests-through-your-server.md`, and updates to the CSP, serving-layers, extending and browser-route guides. This step's pull request deletes this plan and its entry in `docs/plans/README.md`, and moves what still governs the code into `ARCHITECTURE.md` and the guides.

Steps 3 to 5 may ship in `1.0.0` if ready, or in a `1.x` release; their names are settled here either way.

Issues for `split-plan` to file, one for each step, `#45` staying the tracker: steps 1 and 2 in the `1.0.0` milestone, labelled breaking; step 3, which also closes the hook part of `#195`; step 4; step 5.

## Documents to update

- Step 1: `ARCHITECTURE.md` ("Ports": the error family), `sites/docs/docs/guides/public-api.md` (the open unions), `extending.md` (errors in a search provider), `browser-route.md` (the error classes a provider imports), the release notes for the breaking change.
- Step 2: `ARCHITECTURE.md` ("Data layers"), `serving-layers.md` (stable ids, `truncated`), `layer-definitions.md` (how a multi-select value is written, when `#62` adds it).
- Steps 3 and 4: `ARCHITECTURE.md` ("The map adapter"), `browser-route.md` and `embed-a-map.md` (the option, set before connecting), `public-api.md` if a surface row changes.
- Step 5: the new guide and its entry in `sites/docs/sidebars.ts` and the README, `content-security-policy.md`, `serving-layers.md` ("The app sends no cookies" becomes conditional).
- Not changed: `PRIVACY.md`, `ROADMAP.md` non-goals, the reference site's headers.

## Risks

- **An open proxy or SSRF from a copied recipe.** Contained by an origin allow-list in both recipes, `GET` and `HEAD` only, no redirect off the list, and a review with `review-security` of the guide.
- **Credentials sent to the wrong host.** Contained by rules matched on the exact origin and a `/` path boundary, no catch-all, `Authorization` for tokens because browsers drop it on a cross-origin redirect, and tests 5, 7 and 8.
- **A refresh loop** on a permanently refused token. Contained by one retry per generation, a final refusal when the hook rejects or stalls, and no second hook call until a matched success or Try again (test 6).
- **Tight timing for steps 1 and 2.** Six days to the last breaking change. Both are mechanical over existing unions and decoders; steps 3 to 5 do not block `1.0.0`.
- **Engine change.** If a later MapLibre stops passing statuses or async transforms, the adapter test against `FakeMapLibreMap` does not see it; the browser test does.
- **Afrikaans wording** of new keys may be off; flagged for review in step 1.

## Decided and open

Decided:

- Proxy scope (maintainer, 2026-12-11): SDK options and documentation recipes only. No proxy package, the reference site's requests unchanged, `PRIVACY.md` untouched.
- Server-prepared data (maintainer, 2026-12-11): heavy work belongs on the server, so contracts accept data a server prepared ("Server-prepared data" above).
- The full error family, with `server` split from `network` and the unions open (maintainer, delegated, 2026-12-11).
- `SearchError`'s `failed` removed now rather than kept dead through `1.x`; search's `offline` follows layers and is read from `DevicePreferences` (2026-12-11).
- `LayerSource.load` resolves to the array or to `{ features, truncated?, next? }`: additive now, grows later (2026-12-11).
- No signed URLs and no request signing: a token never goes in a URL, and a host that needs signing signs on its proxy. `#195`'s signing is dropped (2026-12-11).
- No proxy package until hosts ask for one (2026-12-11).
- No fetch adapters in the SDK beyond the layer source plan 0024 proposes, which takes these rules (2026-12-11).
- The reference site adopts the new error words; its requests and privacy do not change (2026-12-11).
- The names: `requests` (type `MapRequestOptions`, rules `RequestRule`, hook `onUnauthorised`, helpers `matchRequestRule` and `checkRequestRules`), `ServiceError` and `RequestFailureKind`; `#195`'s `requestPolicy` folds into `requests` (2026-12-11).

Open: none.
