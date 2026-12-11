# 0023: Requests through a host's own server

Status: proposed. Tracking issue: [#45](https://github.com/MapCairn/mapcairn/issues/45).

## Goal

Fix, before `1.0.0`, the public shapes a host whose data sits behind a login or behind its own server depends on: one error family that says access was refused, stable feature ids across a server round trip, and a load result with room for a server's truncation flag. The request hook itself waits until a host asks for it (see "Later, when a host asks").

## Ground rules

- From `#45`: the SDK never shows a sign-in screen and never stores a credential, and no credential goes into a URL, the permalink, storage, an announcement or an error.
- The reference site's requests and `PRIVACY.md` do not change.
- `sites/docs/docs/guides/public-api.md` decides what is breaking: a new member of a union a host consumes breaks after `1.0.0`, unless that guide names the union open. Both steps are breaking and land before the last breaking change for `1.0.0`.
- The SDK makes network requests only through the map engine in `adapter-maplibre`. Layer sources, search, suggestions, routing, feature queries and the runtime catalogue loader are written by the host (the reference host's are in `packages/web/src/adapters`), so the host already chooses their headers and credentials. What the SDK owes them is the error kind and the words.
- Plan 0024 ([#1603](https://github.com/MapCairn/mapcairn/pull/1603)) builds on this plan's error family and ids.

## Design

### The error family

In `packages/core/src/ports/errors.ts`:

```ts
/** What went wrong with a request, the same for every port. Open: kinds may be added in 1.x. */
export type RequestFailureKind = "network" | "unauthorised" | "rate-limited" | "server" | "invalid";

/** The base of every port's error. `status` is the HTTP status when an answer came, never a URL or header. */
export class ServiceError<K extends string = string> extends Error {
  readonly kind: K;
  readonly status?: number;
}

/** The kind for a status that is not a success. Throws a `RangeError` for 2xx. */
export function failureKindForStatus(status: number): RequestFailureKind;
```

`network` is no answer at all (refused connection, CORS, offline). 401 and 403 are `unauthorised`, 429 `rate-limited`, 5xx `server`, and every other status `invalid`, including 400 and 404 (a request that does not fit the service, which `serving-layers.md` treats as the host's configuration), 1xx and a 3xx that reached the caller.

`SearchError`, `LayerError`, `RoutingError` and `FeatureQueryError` extend `ServiceError`. Each kind union becomes `RequestFailureKind` plus the kinds only that port has: `empty` and `aborted` (layers), `no-route`, `unsupported` and `aborted` (routing), `unsupported` and `aborted` (feature query). Search keeps cancelling with `PortAbortError`. `CatalogueFailure` becomes `RequestFailureKind`, read from a `ServiceError` the loader throws (any other throw stays `network`). `SearchError` loses `failed` and `offline`: no answer is `network`, and whether the device is offline is read from `DevicePreferences` by the interface, as a layer already does. The failure-kind unions are declared open in `public-api.md` and in the exempt list in `scripts/release/apiChanges.mjs`, so a host handles a default branch.

Before and after, for a host's layer source and search provider:

```ts
// Before
if (!response.ok) throw new LayerError("network");
throw new SearchError(navigator.onLine ? "failed" : "offline");

// After
if (!response.ok) throw new LayerError(failureKindForStatus(response.status));
throw new SearchError("network");
```

The interface gives each new kind its own words, one announcement through `LiveRegion` and the existing Try again; nothing retries on its own.

| Key                                    | English                                                  |
| -------------------------------------- | -------------------------------------------------------- |
| `layers.status.loadFailedUnauthorised` | Could not load: access was refused.                      |
| `layers.status.loadFailedServer`       | Could not load: the provider had a problem.              |
| `layers.status.loadFailedRateLimited`  | Could not load: too many requests. Wait a moment.        |
| `announce.layerUnauthorised`           | {name} could not load: access was refused.               |
| `announce.layerServerFailed`           | {name} could not load: the provider had a problem.       |
| `announce.layerRateLimited`            | {name} could not load: too many requests. Wait a moment. |
| `error.search.network`                 | Search service not reachable. Check your connection.     |
| `error.search.unauthorised`            | Access to search was refused.                            |
| `error.search.server`                  | Search had a problem. Try later.                         |
| `error.routing.unauthorised`           | Access to the routing service was refused.               |
| `error.routing.server`                 | Routing service had a problem. Try later.                |

`error.search.failed` goes with its kind; `invalid` takes its wording. The reference host's adapters adopt the split, so an error status there says what happened in place of "Check your connection".

### Ids and the load result

- **Stable ids.** `LayerFeature.id` is the string of the provider's `fields.id` value, unchanged across loads and the same in a `FeatureRef` a server keeps, when that value is unique in the provider's answers. The ids the SDK makes take a form no provider id can: a feature with no usable id (`decoders.ts`) becomes `~<position>`, a duplicate kept when two answers are joined across the antimeridian (`joinResponses` in `feed.ts`) becomes `~<n>~<id>`, and a provider id that starts with `~` gains one more `~`. A tapped feature and an identify answer use the same id.
- **The load result.** `LayerSource.load` resolves to `readonly LayerFeature[]`, as today, or to `{ features, truncated? }`, where `truncated` says more exist without the extra feature that `{limit}` asks for. A host's existing source keeps compiling. `FakeLayerSource` cannot script `truncated` yet; the interface test builds the result directly.
- **Filters stay strings.** `ControlValues` stays `Record<string, string>`, so every control value can reach a server as a URL parameter (`#62`).

### Options rejected

- Only `unauthorised` added to each union: cheaper, but a 5xx would still say "Check your connection", and after `1.0.0` no kind could be added.
- Keeping `failed` deprecated through `1.x`: a dead member for a whole major version.
- A load result object only: it would break every host's source; the union does not.

## Tests

1. `failureKindForStatus`: each range above, and a property test over 100 to 599.
2. Contract suites: the fakes fail with each `RequestFailureKind`, every error is a `ServiceError` of its port's union, and `status` is only ever a number. The reference host's adapters map a `401`, `404`, `429`, `500` and a dropped connection to the right kind.
3. Interface, with fake ports: each new kind shows its status and announces once; search says offline only when `DevicePreferences` does; `{ features, truncated: true }` says to zoom in as the extra feature does.
4. Ids: a missing id, a joined duplicate and a provider id starting with `~` get the forms above, and a unique provider id is unchanged across two loads.

## Order of work

1. **The error family** (breaking). `ports/errors.ts`, the `LayerSource` remark in `ports/layers.ts`, contracts, fakes, `messages/en-GB.ts`, the layer, search and routing messages in `packages/map`, `packages/web/src/adapters`, `public-api.md`, `apiChanges.mjs`, API reports. Tests 1 to 3.
2. **Ids and the load result** (breaking). `decoders.ts`, `feed.ts`, `ports/layers.ts`, `ports/selection.ts`, the interface's reading of the result. Test 4 and the result part of test 3. The pull request of whichever step merges last deletes this plan and its entry in `docs/plans/README.md`, and moves what still governs the code into `ARCHITECTURE.md`.

## Documents to update

- Step 1: `ARCHITECTURE.md` ("Ports"), `public-api.md` (open unions), `extending.md` and `browser-route.md` (the errors a provider throws), the release notes.
- Step 2: `ARCHITECTURE.md` ("Data layers"), `serving-layers.md` (stable ids, `truncated`).

## Risks

- Hosts must change their `switch` statements and `SearchError` throws: contained by the Before and After in the release notes.
- An id change moves a saved reference to an id-less feature: such ids were never stable, and the port says so.

## Later, when a host asks

Tracked under `#45`, with no design fixed here. A `requests` option on the MapLibre adapter, `mountMap` and the element could add headers and a credentials mode to the engine's requests, rewrite a provider's URLs to the host's own proxy, and call an `onUnauthorised` hook once before one retry, with a documentation recipe for the proxy and a test that no credential leaks. The one shape `1.0.0` must not preclude: a list of rules, each scoped to one origin and path prefix, with an optional `rewrite`, `credentials` and a `headers` function; every type above leaves room for it.

## Decided and open

Decided (2026-12-11): the full error family with open unions; `failed` and search's `offline` removed; the load result as the array or `{ features, truncated? }`; the request hook later, as above; no proxy package; the reference site adopts the new words.

Open: none.
