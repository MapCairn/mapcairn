# 0024: A server contract

Status: proposed. Tracking issue: to be filed when the plan merges (label `plan`, milestone "Server contract").

## Goal

MapCairn is an open map front end for any GIS server, with a contract based on OGC API in the middle. A team that runs its own server serves an OGC API, and the SDK draws it, while heavy work (reprojection, spatial queries, filters, rendering, saving edits) stays on the server. This plan settles the contract's base and its rules, and has one step: a written contract page.

## Ground rules

- The client SDK is the product. Server code is recipes and a reference sample, not a supported product.
- Nothing in this plan gates 1.0.0. The SDK shapes it relies on (error kinds, the request hook, stable-id wording) are plan 0023's (#1601), and this plan lands after it.
- npm only, with no NuGet packages. The reference site does not change, and the non-goal "Proxying layers" in `ROADMAP.md` stands.
- Nothing is described as built until it is. Anything added later to the SDK is additive in 1.x (`sites/docs/docs/guides/public-api.md`, "How the API grows within 1.x").

## Design

**Base.** A MapCairn server is an OGC API: OGC API Features (Part 1 for items in a box and by id, Part 2 for coordinate systems, Part 3 for filters), Tiles for vector tiles, Maps for rendered tiles and images, Processes where no other part fits, and OpenAPI for self-description. A layer definition can sit in a namespaced `mapcairn` member of each collection, so the host's `createRuntimeLayerCatalogue` `load` can read `/collections`. A server without that member still works: the host writes definitions by hand, as `sites/docs/docs/guides/serving-layers.md` ("OGC API Features") shows today.

**Profile rules**, the part of OGC API the SDK relies on:

- **Coordinates.** Items are GeoJSON in CRS84 by default, because the SDK sends no `Accept` header and asks in longitude and latitude. The server reprojects.
- **Tiles.** On the `WebMercatorQuad` grid only, with a data version in each tile URL, so that a browser's cached tile changes when the data does.
- **Ids.** A feature keeps the same `id` in every answer, so a `FeatureRef` finds it again. Layer ids are lowercase letters, digits and hyphens, and collection ids match them.
- **Limits.** A query layer asks for `maxFeatures + 1`, so one extra feature says more exist. A server's largest `limit` is at least that, it sends `numberReturned` and a `next` link when it stops early, and the SDK ignores `numberMatched` and follows no `next`.
- **Filters.** A `filter` is untrusted. A control's value reaches it only percent-encoded, so a server parses it and runs parameterised queries.
- **Visibility.** When the catalogue differs per person, one rule decides what a person may see, and the server applies it to the catalogue, tiles, items and edits alike.

**Requirements from a team moving off a server-rendered, session-based map**, recorded as input, not as work:

- Layers are catalogue rows with style, zoom range, opacity, default filter, result cap and popup fields; a definition already carries most of these.
- Delivery moves layer by layer from server-drawn images (a `tiles` layer) to vector tiles, by changing a definition's `source`.
- Session-held map state becomes stateless calls; the browser holds the view, layers, selection and drawn shapes.
- Chart symbols per feature, a filter required before loading (#62) and a legend image from the server are gaps.
- Exports and PDF layouts stay on the server.

**Only when an adopter asks**, one line each and no design yet:

- A conformance CLI that takes a base URL, with a fixture and a fake server.
- A sixth npm package for it, decided in principle; its name, registration in the release set, first upload and trusted publisher are the maintainer's steps.
- An OpenAPI document and JSON Schemas for the extensions.
- A fetching `LayerSource` outside `@mapcairn/core`, taking plan 0023's request options.
- Identify through items, and cards on vector tile layers.
- An edits class (change records, per-layer edit permission, `ETag` concurrency, a server-side audit hook) for #1507.
- Map images for reports through OGC API Maps, and the ready signal for headless capture (#48).
- A custom point symbol provider, and a legend image per collection (#71 is the on-map key).
- Processes for features inside a shape, routes, travel-time areas and search.
- A .NET reference sample (for example vector tiles from a SQL Server table, hosted on IIS with a Blazor page), with per-user catalogue filtering.
- Recipes for moving from raster to vector tiles and from session-held map state.

## Tests

The contract page's definition examples use the `ts check` code blocks the guides already use, so they validate against the types.

## Order of work

1. The contract page, `sites/docs/docs/guides/server-contract.md`, with its entry in `sites/docs/sidebars.ts`: the base, the profile rules and the extension member. After 1.0.0, in the "Server contract" milestone, after plan 0023's steps. Its pull request deletes this plan and its entry in `docs/plans/README.md`.

## Documents to update

The new page, linked from `serving-layers.md` ("Services that speak open standards") and `serving-from-iis.md`, with a row in `capability-matrix.md`.

## Risks

- An OGC part changes: the page names the edition of each part it relies on.
- Plan 0023 changes: this plan follows it and is revised if needed.

## Decided and open

### Decision: OGC API as the base of the server contract

Status: decided, by the maintainer, 11 December 2026.
Choice: OGC API, followed exactly where it covers a need, with small, namespaced, optional extensions, so an existing OGC API server works with few or no changes. The client SDK is the product; server code is recipes and a reference sample; npm only; nothing here gates 1.0.0; a sixth npm package only in principle.
Revisit when: an adopter asks for one of the items above.

Open: the rank of the "Server contract" milestone, which is the maintainer's call.
