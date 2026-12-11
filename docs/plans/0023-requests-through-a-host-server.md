# 0023: Requests through a host's own server

Status: proposed. Tracking issue: [#45](https://github.com/MapCairn/mapcairn/issues/45).

## Goal

A host whose map data sits behind a login, or that sends every request through its own server, can do so without forking the SDK. It can add credentials to the map engine's requests for chosen origins only, send provider traffic through a proxy on its own origin, and learn from a typed error when access is refused, with one refresh and one retry. The reference site does not change: its browser still talks to the providers directly.

## Ground rules

- From `#45`: the SDK never shows a sign-in screen and never stores a credential. No credential, token or session value goes into a URL the SDK writes, the permalink, settings storage, an announcement or an error the SDK raises or reports.
- The reference site keeps its non-goal ("Proxying layers" in `ROADMAP.md`) and `PRIVACY.md` does not change. Everything here is for other hosts.
- No new package and no new runtime dependency. The proxy is a documentation recipe.
- Core stays free of the engine and browser globals: the request types are engine-neutral, and only `adapter-maplibre` maps them to MapLibre's `transformRequest`.
- `sites/docs/docs/guides/public-api.md` decides what is breaking. A new member of a union a host consumes (an error kind) is breaking after `1.0.0`; a new optional option or member is not. The last breaking change lands around 17 December 2026, before `1.0.0`.
- Merges with `#195`: its proposed `requestPolicy` hook becomes the `requests` option below, so there is one request hook, and its retry and limit settings arrive later as optional members of the same object.
- Heavy work belongs on the server (maintainer's principle, see "Decided and open"): where a contract is touched, it accepts data a server prepared rather than asking the browser to compute it.

## Design

### What the SDK fetches today

The SDK makes network requests in one place only: the MapLibre adapter, through the engine. That covers the style, its sources, sprites and glyphs, basemap tiles, data layer tiles (`DataLayerTileRequests` in `packages/adapter-maplibre/src/dataLayerTileRequests.ts` sets `referrerPolicy: "no-referrer"` and a cache mode on them) and the second map that `toImage` draws (`renderMapOpener.ts` passes the same `transformRequest`). The engine fetches raster tiles with `fetch` as soon as a request carries a header other than `accept` (`doImageRequest` in `maplibre-gl` 6.21), so headers and the credentials mode reach image tiles too.

Every other request is made by a port the host supplies: `LayerSource`, `SearchProvider`, `SuggestionProvider`, `RoutingProvider`, `FeatureQuery` and the loader of `createRuntimeLayerCatalogue`. The SDK ships no fetch adapter for any of them (`FetchLayerSource`, `NominatimSearchProvider`, `PhotonSuggestionProvider` and `ValhallaRoutingProvider` are in `packages/web`), and the browser bundle stands in fakes when a page gives none (`packages/sdk/src/browser/services.ts`). A host's own adapter already chooses its URL, headers and credentials mode. So for the ports the SDK owes a host only two things: an error kind that says access was refused, and an interface that says so.

### Options

1. **Error kinds only, plus guidance.** Add `unauthorised` to each port's error union and leave everything else to the host. Cheapest, but the engine's requests stay out of reach: a host cannot add a header to a tile request, rewrite a tile URL to its proxy, or react to a `401` on a tile, because `createMapLibreMapAdapter` takes only `loadWorkerUrl`.
2. **Error family, plus one `requests` option on the adapter, `mountMap` and the element** (recommended). A shared error base with the same failure kinds on every port, and a data-shaped list of per-origin request rules with an `onUnauthorised` hook, applied by the adapter to every engine request. Ports stay host-written. Costs one core type file, a composition step in `DataLayerTileRequests`, a single-flight refresh in the adapter and a property on two entry points.
3. **Option 2, plus fetch adapters shipped in the SDK** (a `FetchLayerSource`, search and routing over HTTP in `adapter-maplibre` or the umbrella, taking the same `requests`). Hosts would write less, but the SDK would take on decoders, size limits, the response cache and provider-specific search and routing formats as public API before `1.0.0`. Not now; the open question below keeps the door open, and the `requests` type is designed so such an adapter could take it unchanged.
4. **A free `transformRequest` function** in place of rules (the engine's own shape). Most flexible, but credentials are not scoped by construction: one careless function sends a bearer token to every basemap host. Rejected for `1.0.0`; a rule list covers headers, credentials and proxying, and a function can be added later as an optional member if a host needs signing.

### The error family (breaking, before `1.0.0`)

A shared base in `packages/core/src/ports/errors.ts`:

```ts
/** What went wrong with a request, the same for every port. */
export type RequestFailureKind =
  | "network" // no answer: offline, refused connection, blocked by CORS
  | "unauthorised" // 401 or 403
  | "rate-limited" // 429
  | "server" // any other error status
  | "invalid"; // an answer that could not be read

/** The base of every port's error. */
export class ServiceError<K extends string = string> extends Error {
  readonly kind: K;
}

/** The failure kind for an HTTP status that is not a success. */
export function failureKindForStatus(status: number): RequestFailureKind;
```

`SearchError`, `LayerError`, `RoutingError` and `FeatureQueryError` extend `ServiceError`, and each kind union becomes `RequestFailureKind` plus the kinds only that port has (`empty`, `no-route`, `unsupported`, `aborted`, and `offline` for search). `CatalogueFailure` becomes `RequestFailureKind`: `createRuntimeLayerCatalogue` reads the kind of a `ServiceError` its loader throws, and any other throw stays `network` as today. `offline` is not in the shared set, because it is not a request outcome: the interface reads it from `DevicePreferences`, as a layer does now, and only search keeps it, as today. No existing kind is removed or renamed: `SearchError`'s `failed` stays, read as `network`, marked `@deprecated` and removed in `2.0.0`. `MapEngineError` keeps its `reason` and gains an optional `failure?: RequestFailureKind` (additive) for a style or basemap refused by its server. `MapTileLayerUnavailable` is also the type of the slow, recovered and wrong-format events (they are aliases of it), so the field goes on a new `MapTileLayerFailure extends MapTileLayerUnavailable`, which only `tileLayerUnavailable` carries.

| Port error                     | Before                                                                     | After (added)                                  |
| ------------------------------ | -------------------------------------------------------------------------- | ---------------------------------------------- |
| `SearchErrorKind`              | `offline`, `rate-limited`, `failed`                                        | `network`, `unauthorised`, `server`, `invalid` |
| `LayerErrorKind`               | `network`, `invalid`, `empty`, `aborted`                                   | `unauthorised`, `rate-limited`, `server`       |
| `RoutingErrorKind`             | `network`, `invalid`, `no-route`, `rate-limited`, `aborted`, `unsupported` | `unauthorised`, `server`                       |
| `FeatureQueryErrorKind` (beta) | `network`, `invalid`, `unsupported`, `aborted`                             | `unauthorised`, `rate-limited`, `server`       |
| `CatalogueFailure`             | `network`, `invalid`                                                       | `unauthorised`, `rate-limited`, `server`       |

`network` narrows: it is no answer at all, and an error status is now `server` (the `LayerSource` remark that `network` "includes 401 and 403" until `unauthorised` exists is rewritten). A host's adapter keeps compiling; a host's exhaustive `switch` over a kind does not, which is why this lands before `1.0.0`. The reference host's own adapters adopt the split, so its requests and privacy stay as they are but an error status there says "the provider had a problem" in place of "Check your connection" (open question 7).

Before and after, for a host that writes a layer source:

```ts
// Before: every error status is "network".
if (!response.ok) throw new LayerError("network");

// After: the status says which.
if (!response.ok) throw new LayerError(failureKindForStatus(response.status));
```

And for a host that switches over a search error:

```ts
// Before
switch (error.kind) { case "offline": case "rate-limited": case "failed": ... }
// After: add the new kinds, or handle the shared ones once.
if (error instanceof ServiceError && error.kind === "unauthorised") { ... }
```

### The `requests` option (additive; names proposed now)

One engine-neutral type in core (`packages/core/src/ports/requests.ts`), taken under the one name `requests` by `createMapLibreMapAdapter`, by `mountMap` and by the browser bundle's element (a JavaScript property only, since it holds functions). The element `@mapcairn/map` defines never builds an adapter, so a host on the npm route sets `requests` on its own `createMapLibreMapAdapter` call:

```ts
export interface RequestRule {
  /** An https URL prefix: an origin, or an origin and path, such as "https://tiles.example.org/private/". */
  readonly match: string;
  /** Replaces the matched prefix: an https URL prefix, or a path starting with one "/" on the page's own origin. */
  readonly rewrite?: string;
  /** The fetch credentials mode for these requests. Left out, the browser's default (`same-origin`). */
  readonly credentials?: "same-origin" | "include";
  /** Headers for these requests, read on every request so a fresh token is used. */
  readonly headers?: (url: string) =>
    | Readonly<Record<string, string>>
    | Promise<Readonly<Record<string, string>>>;
}

export interface RequestOptions {
  /** The first rule that matches applies; a request no rule matches is sent unchanged. */
  readonly rules?: readonly RequestRule[];
  /**
   * Called when a request a rule matched is refused (401 or 403). The map
   * calls it once for any number of refusals at the same time, waits for it,
   * then asks again once for what was refused.
   */
  readonly onUnauthorised?: (failure: { readonly url: string }) => Promise<void>;
}
```

- **Scoped by construction.** Headers and a credentials mode reach only URLs a rule matches. A URL matches when its parsed origin equals the rule's origin exactly and its path starts with the rule's path on a `/` boundary, so `https://tiles.example.org` never matches `https://tiles.example.org.other.net/`, and `/private` never matches `/private-x`. A pure core function checks the rules (an `https` origin, no query or fragment, a `rewrite` that is `https` or one leading `/`) and returns the problems; the adapter throws a plain `Error` with them, and `mountMap` and the element raise a `MountMapError` that names the rule. A basemap host the page did not name gets nothing.
- **Proxying.** `rewrite` sends a provider's requests to the host's own server: `{ match: "https://tiles.example.org/", rewrite: "/map-proxy/tiles/" }`. Definitions keep the provider's `https` URLs, so `validateLayerDefinition`, `detail.origins` and `identifyRequestUrl` stay as they are, and the same definitions work with and without a proxy. A rewrite to a path resolves against the page, which also serves `http://localhost` in development. For a same-origin proxy the browser sends the host's cookies by default, so a cookie session needs no `headers` at all.
- **Composition in the adapter.** `DataLayerTileRequests.transform` matches its templates against the original URL first (no referrer and the cache mode for a data layer's tiles stay the SDK's), then the first matching rule rewrites the URL and adds headers and credentials. The export map uses the same transform. A rule cannot change `referrerPolicy`: a provider that requires a `Referer` gets it from the proxy.
- **Single flight.** The adapter reads the status of a refused engine request, holds one pending `onUnauthorised` call for all of them, then asks once more: a tile, vector tile or heatmap layer through the adapter's own `refreshLayer` (the path in "Refreshing one layer", `ARCHITECTURE.md`), a basemap by loading its style again. A second refusal reports the layer `tileLayerUnavailable` with `failure: "unauthorised"`, or the basemap's `MapEngineError` with the same `failure`, and the hook is not called again until a request succeeds.
- **Ports.** A host's own `LayerSource`, `SearchProvider` or `RoutingProvider` adds its own headers, refreshes and retries once before it throws `unauthorised`; the guide shows it with the same `onUnauthorised` function, which the host makes single-flight. The SDK adds no hook to `Services` for this, because only the engine hides its responses from the host.
- **Wiring.** `mountMap` builds its adapter at module level today (`BUNDLE_DEFAULTS` in `packages/sdk/src/browser/mountMap.ts`, not exported from the entry point). `MapServicesInput` (`packages/map/src/element/defaults.ts`) gains `requests`, read from the option or the property, and the bundle's `buildServices` builds `createMapAdapter` from it for each map. `MapAdapterFactory` stays `() => MapAdapter`.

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

A session that ends while the map is open fails per layer: each layer shows its own status, the basemap keeps drawing what it has, and the rest of the map works. The Afrikaans is a draft for review in the step's pull request; the existing "Could not load" keys and `announce.layerLoadFailed` are reused for `network` and `invalid` only.

### Content Security Policy

A host that proxies everything can shrink `connect-src` and `img-src` to `'self'` (and the proxy's origin, if it is another): the engine's worker fetches under its own response's policy, so the list covers it as it does today. A header on a cross-origin request makes the browser send a preflight, so a provider reached directly with `headers` must answer `OPTIONS` with `Access-Control-Allow-Headers`, and `credentials: "include"` needs `Access-Control-Allow-Credentials` and a named origin, not `*`. A same-origin proxy needs neither. `worker-src` and `script-src` do not change.

### The proxy recipe (documentation only)

A new guide, `sites/docs/docs/guides/requests-through-your-server.md`, with two recipes: a Cloudflare Worker, and a generic reverse proxy. Both:

- Forward only to a fixed list of upstream origins, matched on the whole origin, so the proxy is never an open relay. Only `GET` and `HEAD`.
- Strip the visitor's cookies and `Authorization` before forwarding to a third party, and add what the provider's terms require (a `Referer` or a `User-Agent` naming the host), with nothing else about the visitor.
- Cache by the upstream's `Cache-Control`, and limit requests per client and per upstream, answering `429` with `Retry-After` once over the limit, so the proxy never loads a public service more than browsers would.
- Pass the upstream status through, so the SDK's error kinds stay right.

The guide also says what changes in the host's own privacy notice: the provider then sees the host's server, not the visitor.

### Server-prepared data: what the contract accepts

The SDK accepts work a server has done and does not redo it in the browser.

- **Filters.** A layer's control values reach the provider as URL template parameters, which is the server-side filter. `ControlValues` stays `Record<string, string>`: the new control kinds in `#62` and the per-layer opacity and order in `#176` (multi-select, text, from and to) serialise to strings (a comma-separated list, two parameters for a range; opacity and order are the person's view and never reach a provider), and a client-side filter over loaded features is only for a provider that cannot filter. Forced now: `ControlValues` is not widened to arrays in `1.x`.
- **Truncation and paging.** A query asks for `{limit}`, which is `maxFeatures` plus one, and one extra feature back means "more exist" (`serving-layers.md`). `LayerSource.load` keeps returning `readonly LayerFeature[]`; a result object with a `truncated` flag or a cursor would break every host's source. A later need goes into an optional method, which `public-api.md` rule 1 allows. `FeatureQuery` and `FeatureSelection` are `@beta`, so a flag there can wait for plan 0007.
- **Stable ids.** `LayerFeature.id` is the string of the provider's `fields.id` value, unchanged across loads and the same in a `FeatureRef` (`layerId`, `featureId`) a server keeps; a feature whose provider gives no id gets its position in the answer, which is not stable, and the port documents it. Forced now: this wording, in `ports/layers.ts` and `ARCHITECTURE.md`, before `#49` and `#1507` build on it.
- **Clustering and simplification.** A server may answer a query with clusters and with geometry simplified for the view. Both are additive: a `{zoom}` placeholder in a query URL and a definition field naming a cluster's count (`#183`). The SDK clusters on the client only for a feed.
- **Routes, areas, catalogues and images.** Routes and travel-time areas already come from a `RoutingProvider`, definitions from `createRuntimeLayerCatalogue`, and a server-rendered image is `#53`. Nothing changes here.

## Tests

The work starts with these failing tests:

1. `failureKindForStatus` (core): 401 and 403 are `unauthorised`, 429 `rate-limited`, other 4xx and 5xx `server`, a success throws; a property test over 100 to 599.
2. Contract suites (`packages/core/src/contracts`): the fakes of search, routing, layers and feature query can be scripted to fail with each `RequestFailureKind`, and every error is a `ServiceError` with a kind of its port's union. The reference host's adapters (`packages/web/src/adapters`) map a scripted `401`, `429`, `500` and a dropped connection to the right kind, with a test each.
3. Interface: a layer that fails `unauthorised` shows its own status and announces once; search and routing show their messages; `network` keeps "Check your connection". Fake ports, no browser.
4. Rules (adapter, against `FakeMapLibreMap`): headers and credentials reach only matching URLs, `rewrite` keeps path and query, the data-layer referrer and cache mode survive, the export map uses the same transform, a non-`https` `match` is refused, and a rule for `https://tiles.example.org` sends nothing to `https://tiles.example.org.other.net/` or to a sibling path such as `/private-x` for `/private`.
5. Single flight: twenty refused tiles call `onUnauthorised` once, then refresh each source once; a second refusal reports `failure: "unauthorised"` and does not call the hook again.
6. No leak: a header provider returns a sentinel token; after loads, a refusal, a retry, an export, a permalink write and an error, the sentinel appears in no URL the fake engine was asked for, no `UrlState` or `SettingsStore` write, no announcement and no error message or `mapcairn-error` detail.
7. Browser (`packages/web/e2e`, a fixture page, not the reference site): with Playwright route interception, a rule's header reaches the matching origin and no other, a rewritten tile is served from the page's origin, and the sentinel is in no request URL, `localStorage`, `sessionStorage` or client error report body.
8. Docs: the recipes are type-checked (`ts check` blocks) where they are TypeScript, and the guide's claims are read by `review-docs`.

## Order of work

1. **The error family** (breaking, before 17 December). `ServiceError`, `RequestFailureKind`, `failureKindForStatus`, the widened unions, the deprecated `failed`, the fakes and contract suites, the reference host's adapters, the new message keys in English and Afrikaans, the interface states. Files: `packages/core/src/ports/errors.ts`, `ports/layers.ts` (the remark), `contracts/`, `fakes/`, `messages/en-GB.ts`, `languages/af.ts`, the layer status and search and routing messages in `packages/map`, `packages/web/src/adapters/*`, API reports. Title with `!`.
2. **Reserved wording** (before 17 December, may join step 1). The stable-id promise on `LayerFeature.id` and `FeatureRef`, and the string-valued `ControlValues` rule, in `ports/layers.ts`, `ports/selection.ts` and `ARCHITECTURE.md` ("Data layers").
3. **`requests` on the adapter** (additive). `ports/requests.ts`, the rule check, composition in `dataLayerTileRequests.ts`, single-flight `onUnauthorised` and the optional `failure` fields in `adapter-maplibre`, tests 4 to 6.
4. **`requests` on `mountMap` and the element** (additive). `MapServicesInput` gains `requests` and the bundle's `buildServices` builds the adapter from it; the element property; the browser fixture and test 7.
5. **The guide and recipes**: `requests-through-your-server.md`, and updates to the CSP, serving-layers, extending and browser-route guides. This step's pull request deletes this plan and its entry in `docs/plans/README.md`, and moves what still governs the code into `ARCHITECTURE.md` and the guides.

Steps 3 to 5 may ship in `1.0.0` if ready, or in a `1.x` release; their names are proposed here so they are settled once.

Issues for `split-plan` to file, one for each step: step 1 (error family, breaking, labelled for the `1.0.0` milestone); step 2 its own small issue unless it joins step 1's pull request; step 3, which also closes the hook part of `#195`; step 4; step 5. `#45` stays the tracker.

## Documents to update

- Step 1: `ARCHITECTURE.md` ("Ports": the error family), `sites/docs/docs/guides/extending.md` (errors in a search provider), `browser-route.md` (the error classes a provider imports), the release notes for the breaking change.
- Step 2: `ARCHITECTURE.md` ("Data layers"), `sites/docs/docs/guides/serving-layers.md` (stable ids).
- Steps 3 and 4: `ARCHITECTURE.md` ("The map adapter"), `browser-route.md` and `embed-a-map.md` (the option), `public-api.md` if a surface row changes.
- Step 5: the new guide and its entry in `sites/docs/sidebars.ts` and the README, `content-security-policy.md`, `serving-layers.md` ("The app sends no cookies" becomes conditional).
- Not changed: `PRIVACY.md`, `ROADMAP.md` non-goals, the reference site's headers.

## Risks

- **An open proxy or SSRF from a copied recipe.** Contained by an origin allow-list in both recipes, `GET` and `HEAD` only, and a review with `review-security` of the guide.
- **Credentials sent to the wrong host.** Contained by rules matched on the exact origin and a `/` path boundary, no catch-all, and tests 4, 6 and 7.
- **A refresh loop** on a permanently refused token. Contained by one retry and no second hook call until a success (test 5).
- **Tight timing for step 1.** Six days to the last breaking change. Step 1 is mechanical over existing unions; steps 3 to 5 do not block `1.0.0`.
- **Engine change.** If a later MapLibre stops passing statuses or async transforms, the adapter test against `FakeMapLibreMap` does not see it; the browser test does.
- **Afrikaans wording** of new keys may be off; flagged for review in step 1.

## Decided and open

Decided:

- Proxy scope (maintainer, 2026-12-11): SDK options and documentation recipes only. No proxy package, the reference site unchanged, `PRIVACY.md` untouched.
- Server-prepared data (maintainer, 2026-12-11): heavy work belongs on the server, so contracts accept data a server prepared ("Server-prepared data" above).
- No credential in a URL: rules carry headers, never query parameters (from `#45`).

Open, each with a recommendation:

1. **Error kinds** (needed by 17 December): option 2's family with `server` split from `network`, or only `unauthorised` added to each union. Recommendation: the family; the extra kinds cost a few message keys and are the last chance to add them.
2. **`SearchError`'s `failed`**: keep it deprecated until `2.0.0`, or remove it now. Recommendation: keep it, so a host's provider that throws it still compiles.
3. **`LayerSource.load`'s return**: keep the array with the `{limit}` convention, or return `{ features, truncated }` now. Recommendation: keep the array; a later need goes into an optional method.
4. **Signed URLs** (a token in the query string, as some tile services require): not offered, by the rule above. Recommendation: leave out of `1.0.0`; a host that needs it proxies and signs on its server.
5. **A proxy package later**: whether a small published proxy (a Worker module) is warranted once hosts use the recipes. Recommendation: wait for two hosts that copied the recipe and hit the same gap; the recipe costs nothing to keep in step.
6. **Fetch adapters in the SDK** (option 3): ship a `FetchLayerSource` taking `requests`. Recommendation: not before `1.0.0`; revisit when an adopter asks for it.

7. **The reference site's error words**: the reference host's adapters adopt the split, so an error status there reads "the provider had a problem" in place of "Check your connection"; no request or privacy change. Recommendation: adopt it, as the words are truer.
8. **The names**: one option named `requests` (type `RequestOptions`, rules `RequestRule`, hook `onUnauthorised`) on the adapter, `mountMap` and the bundle's element, with `#195`'s `requestPolicy` folded into it, and `ServiceError` and `RequestFailureKind` for the error family. Public names are the maintainer's call (`public-api.md`, "Who decides"). Recommendation: these names.
