# 0024: A server contract and its conformance suite

Status: proposed. Tracking issue: to be filed when the plan merges (label `plan`, milestone "Server contract"); until then the pull request refers to #1.

## Goal

MapCairn is an open map front end for any GIS server, with a contract based on OGC API in the middle. The client SDK is the product. Server code is recipes and a reference sample, not a supported server product.

A GIS team that runs its own server can serve MapCairn without writing a client adapter for each service: it serves an OGC API with a few small MapCairn extensions, and a conformance suite says whether it does so correctly. Heavy work stays on the server (reprojection, spatial queries, filters, rendering, saving edits), and the browser receives only what it draws, or something already drawn. Nothing in this plan gates 1.0.0: the SDK shapes it relies on are plan 0023's, and everything here is additive in 1.x. MapCairn stays on npm only, with no NuGet packages.

The reference site does not change. It stays client-side by choice: its browser fetches each layer from its provider, and the non-goal "Proxying layers" in `ROADMAP.md` stands. The contract is for other hosts.

## Ground rules

- **Dates.** The last breaking change is about 17 December 2026 and 1.0.0 about 3 January 2027, as the maintainer set them. Only plan 0023's error kinds must meet the cut-off.
- **Additive after 1.0.0.** A new export, a new optional member, a new type, a new layer definition field and a new URL template placeholder are additive in 1.x (`sites/docs/docs/guides/public-api.md`, "How the API grows within 1.x"). A new member of a union a host only reads, such as an error kind, breaks after 1.0.0.
- **Open standards first.** OGC API parts are followed exactly where they cover a need. MapCairn extends only where they do not, and each extension is small, namespaced and optional, so an existing OGC API server works with few or no changes.
- **General or not at all.** Nothing enters the contract unless it helps more teams than one. A need only one team has stays in that team's server or in a sample.
- **Credentials, the request hook and the error family belong to plan 0023, requests through a host server** (Part of #45, pull request [#1601](https://github.com/MapCairn/mapcairn/pull/1601)). This plan uses them and does not restate them, and lands after it.
- **npm only.** The browser side and the contract's package are npm packages. A .NET team copies files into `wwwroot` and writes or generates its own C#. The .NET server and the Blazor wrapper are source a team copies or forks.
- **Ask first:** a new published npm package, a runtime dependency of an SDK package, and a sample that adds third-party dependencies, NuGet ones included.
- **Core stays pure.** `packages/core` touches no browser global, network or clock (`ARCHITECTURE.md`, "Layers and dependency rules"; Biome bans `fetch` there), so nothing that fetches goes into it.
- **The SDK's limits become contract rules**, not new features: features in CRS84 longitude and latitude; tiles on the Web Mercator grid only; `https` only; CORS on errors as well as answers; up to 5000 features drawn per query layer (the most `maxFeatures` a definition may set); and the read caps of the reference host's `FetchLayerSource`, 4 MiB by default for a feed, query or detail answer and 1 MiB for an identify answer (`sites/docs/docs/guides/serving-layers.md`).
- Neutral voice and no product names beyond the open standards, libraries and databases a team names. The server format in `examples/embed/src/serverMetadata.ts` is made up, and stays so.

## Design

### Scope

**Before 1.0.0 (milestone 1.0.0):** nothing of this plan's own. It depends on plan 0023's error kinds and its stable-id wording, which meet the cut-off there.

**1.x, milestone "Server contract", ranked right after plan 0023's steps:**

- The contract page on the documentation site: OGC parts, profile, extensions, versioning, and the reserved edits and image routes.
- A fetching `LayerSource` outside core, so a host's feature endpoints need no code of its own.
- The conformance CLI, starting with the catalogue, items, tiles and CORS, with its fixture, fake server and CI, in the contract's npm package.
- The edits class with #1507's port member; images for reports and the ready signal (#48); identify and cards for vector tiles; .NET recipes and a Blazor wrapper.
- Held until an adopter asks: the OpenAPI document and JSON Schemas, and the route and search processes.

**Optional evaluation slice (same milestone, not a release gate):** the first slice of a .NET sample server, for a team replacing a commercial .NET GIS kit to try in January 2027.

**Not in scope:** server-side rendering of the interactive map (#53 stays research), any change to the reference site, paging in the interface (a query layer still draws the first `maxFeatures` and says to zoom in), local coordinates in the interface, and NuGet packages.

### The contract

A MapCairn server is an OGC API: a landing page (`/`), a conformance declaration (`/conformance`), an OpenAPI description of itself (`/api`) and collections (`/collections`). It declares in `/conformance` the classes it implements, and a client uses only what is declared.

OGC's own project pages, read on 11 December 2026, give these statuses: Common Part 1, Features Parts 1 and 2, Tiles Part 1, Maps Part 1 and Processes Part 1 are approved. Features Part 3 (Filtering) is listed as version 1.0.0 with no draft label. Features Part 4 (Create, Replace, Update and Delete) and Routes Part 1 are drafts. CQL2's status was not confirmed: to verify before the contract page. OGC publishes executable test suites for Features Parts 1 and 2, Tiles and Processes.

| Need                          | Endpoint                                                                                                  | Standard                | Adopt or extend                                                                                | Port it backs                                                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| What the server is            | `/`, `/conformance`, `/api`                                                                               | Common Part 1, OpenAPI  | Adopt                                                                                          | none (the host's wiring reads it)                                                                                                              |
| Layer catalogue               | `/collections`, `/collections/{collectionId}`                                                             | Features Part 1         | Adopt, and extend with `mapcairn.layer`, a layer definition                                    | `LayerCatalogue`, through `createRuntimeLayerCatalogue` and the host's `load`                                                                  |
| Features in a box             | `/collections/{collectionId}/items?bbox=&limit=`                                                          | Features Part 1         | Adopt; already a `query` layer (`serving-layers.md`, "OGC API Features")                       | `LayerSource.load`                                                                                                                             |
| One feature by id             | `/collections/{collectionId}/items/{featureId}`                                                           | Features Part 1         | Adopt                                                                                          | no port yet: `loadDetail` fetches a URL held in a feature field, checked against `origins` (`DetailSource`); resolving a `FeatureRef` is later |
| Filters run by the server     | `filter=` and `filter-lang=cql2-text` on items                                                            | Features Part 3, CQL2   | Adopt; a control's value fills the filter through the layer's URL template                     | `LayerSource.load`, unchanged                                                                                                                  |
| Features inside a drawn shape | `/processes/mapcairn-within/execution`                                                                    | Processes Part 1        | Extend: one process, because a polygon may not fit in a URL and one query spans several layers | `FeatureQuery.within`                                                                                                                          |
| Local coordinate systems      | `crs=` and `bbox-crs=` on items; `crs` and `storageCrs` on each collection; the `Content-Crs` header      | Features Part 2         | Adopt                                                                                          | none: the SDK asks in CRS84 and the server reprojects                                                                                          |
| Vector tiles                  | `/collections/{collectionId}/tiles/WebMercatorQuad/{tileMatrix}/{tileRow}/{tileCol}`, Mapbox Vector Tiles | Tiles Part 1            | Adopt; already a `vector-tiles` layer with the template `.../{z}/{y}/{x}`                      | `MapAdapter` (the engine fetches)                                                                                                              |
| Rendered tiles and images     | `/collections/{collectionId}/map/tiles/WebMercatorQuad/...`; `/map` and `/collections/{collectionId}/map` | Maps Part 1             | Adopt; map tiles are a `tiles` layer; images for reports in 1.x                                | `MapAdapter` for tiles; images below                                                                                                           |
| Identify on a raster layer    | items round the tap                                                                                       | Features Parts 1 and 2  | Adopt, with a limit today (see "Identify and cards")                                           | `LayerSource.identify`                                                                                                                         |
| Routes and travel-time areas  | `/processes/mapcairn-route/execution`, `/processes/mapcairn-reachable-area/execution`                     | Processes Part 1        | Extend, because Routes is a draft; held until an adopter asks                                  | `RoutingProvider`                                                                                                                              |
| Place search                  | `/processes/mapcairn-search/execution`, and `mapcairn-reverse` and `mapcairn-suggest`                     | Processes Part 1        | Extend; held until an adopter asks                                                             | `SearchProvider`, `SuggestionProvider`                                                                                                         |
| Saving edits (reserved)       | Part 4's operations on items; `/processes/mapcairn-apply-edits/execution` for a batch                     | Features Part 4 (draft) | Follow Part 4's operations, behind a MapCairn class while it is a draft; extend with the batch | the optional port member in #1507                                                                                                              |
| Credentials, typed errors     | every endpoint                                                                                            | HTTP; plan 0023         | Owned by plan 0023                                                                             | every port's error kinds                                                                                                                       |

**OGC classes the profile names.** The contract page lists the exact URIs, each to verify against its standard before the page is written: Features Part 1 `core` and `geojson` (`http://www.opengis.net/spec/ogcapi-features-1/1.0/conf/...`), Part 2 `crs`, Part 3 `filter` and `features-filter` with CQL2 `cql2-text`, Tiles Part 1 `core`, `tileset` and `mvt`, Maps Part 1 `core`, and Processes Part 1 `core` with `json` (to verify: whether Processes Core requires `/jobs/{jobId}` from a server that only runs synchronously).

**Profile rules**, which the SDK relies on and the suite checks:

- **Format.** The SDK sends no `Accept` header, so items answer GeoJSON by default. A server that needs `f=json` says so, and the definition carries it.
- **Coordinates.** Items and process answers are GeoJSON in CRS84 unless a request names another `crs`. The server reprojects; the SDK never does. Each collection lists `crs` and `storageCrs`, as Part 2 says, so a host page or a report can ask for local coordinates where a person needs to see or type them. The SDK formats only longitude and latitude, UTM and MGRS (`packages/core/src/coordinates`).
- **Tiles.** `WebMercatorQuad` only, in the encoding the definition declares (`mvt` or `mlt`). The tile matrix set defines 256 px tiles (to verify); a 512 px tile is outside it and needs the server to declare its own set. A missing tile is `404` with CORS headers (`serving-layers.md`, "Say when there is no tile"). A tile cached by the browser changes only when its URL changes, so a server puts a data version in the tile URL of each definition and serves a new definition when the data changes.
- **Ids.** A feature's `id` is the same in every answer about it: items in a box, one item, an identify and a within query, so a `FeatureRef` finds it again (plan 0023 writes the SDK's side). Layer ids are lowercase letters, digits and hyphens (`ID` in `packages/core/src/layers/validateSupport.ts`). A collection id should already have that form, so that the layer id and the collection id are the same; the processes take that id.
- **Limits.** A query layer asks for `limit` as `maxFeatures + 1`, and a `FeatureQuery` caller asks for one more than it has room for, so one extra feature says that more exist. A server's largest accepted `limit` is at least the largest `maxFeatures + 1` it serves (`serving-layers.md`, the paging row). It sends `numberReturned`, and a `next` link when it stops early; the SDK follows no `next`. `numberMatched` is optional and the SDK ignores it, because a count can cost a server a second scan.
- **Order.** Items come back in a stable order, so the first `maxFeatures` are the same features each time.
- **Size.** An answer stays under the read caps above, by honouring `limit`, by simplifying geometry for the scale, or by serving tiles.
- **Antimeridian.** The SDK sends a view across the line as two boxes, each within -180 to 180.
- **Filters are untrusted.** A control's value reaches `filter` percent-encoded (`packages/core/src/layers/template.ts`), not escaped for CQL2, and a person can edit any URL. A server parses `filter` against the collection's queryables and runs it with parameterised queries, never by pasting text into SQL.

**Extensions.** Each is one object called `mapcairn`, nested in the OGC object it extends, and a client that does not know a member ignores it. Each belongs to a MapCairn conformance class under `https://docs.mapcairn.com/spec/server/1.0/conf/`. The URIs are identifiers, not pages, though the contract page describes each.

1. **Catalogue** (`conf/catalogue`). A collection may carry `mapcairn.layer`, a layer definition whose `source` URLs point at the server's own items, tiles or map endpoints. A plain OGC API server without it still works: the host writes the definitions by hand, as `serving-layers.md` shows. A refresh is revalidated with the `ETag` on `/collections`. A served definition is validated by the client's own `validateLayerDefinition`, so a definition that uses a field from a later SDK minor is skipped by an older client, like any invalid definition in a runtime catalogue ("1 layer could not be shown"). The class therefore says which SDK minor a server writes for, and a server writes for the oldest one it serves.
2. **Processes** (`conf/processes`). Each process is executed as Processes Part 1 says: `POST /processes/{processId}/execution` with `{"inputs": {...}}`, where the inputs are the port's request fields, run synchronously, with the single output returned raw as the port's result (a `RouteResult` is GeoJSON features already, and `SelectionHit` values are a layer id and a GeoJSON-shaped feature). The `within` process follows the port's limit + 1 rule, so it needs no truncation flag. Each is described in `/processes/{processId}` and the server's OpenAPI document.
3. **Edits** (`conf/edits`, reserved). A change record lists the features added, changed and removed. Each changed or removed feature carries the version the client last saw, an `ETag` per feature, as Part 4's draft uses for optimistic locking. `mapcairn-apply-edits` applies a record all or nothing and answers with a typed save error: `conflict` (changed since the client read it), `refused` (a rule or a right says no) or `invalid` (with the field at fault), plus plan 0023's kinds. The catalogue says per layer, for this person, whether it may be edited, and the server checks that again on every save. The server may write an audit record at the point it applies a record; the contract names that point and asks nothing of the client. A server with Part 4 and no batch saves one feature at a time. #1507's port shape follows this record.
4. **Credentials and errors.** No MapCairn member: plan 0023's request hook and error family apply.

### Identify and cards

- **Raster layers today.** `IdentifySource` (`packages/core/src/layers/definition.ts`) fills `{bbox}` only in EPSG:3857 metres, and only together with `{width}`, `{height}`, `{x}` and `{y}`, which an items endpoint does not take, and Part 1 allows a server to refuse unknown parameters. The other form, `{lng}` and `{lat}`, gives a zero-size box with no tolerance, which finds areas under the tap and misses points and lines. So an items-backed identify works today for areas only, or with `bbox-crs=http://www.opengis.net/def/crs/EPSG/0/3857` on a server that ignores the pixel parameters.
- **Fix, after 1.0.0.** A new placeholder, `{bbox-crs84}`, a box round the tap in degrees with the layer's tolerance. The validator then accepts more, which is additive, so nothing must land before 1.0.0.
- **Vector tiles.** A `vector-tiles` layer has no cards today (`serving-layers.md`, "Vector tiles where a generator exists"). A tap opens a card once the definition gains an optional `card` that reads the tapped tile feature's properties, with an optional items lookup by id for fields the tile leaves out. A new optional field is additive under rule 2 of the 1.x rules, so this too can wait for 1.x.

### Images for print and reports (reserved)

A report engine on the server builds the PDF layouts itself and needs map pictures, with and without the interface.

- **Rendered by the server**, through Maps: `/map` or `/collections/{collectionId}/map` with `bbox`, `width`, `height` and the collections to draw. No browser is needed. This is the recommended route, and the one the sample would use.
- **Captured from a headless browser**: a host page mounts the map from a view the server passes in (centre, zoom, layers, as `mountMap` options), waits for the ready signal #48 asks for, and is captured. The browser bundle keeps its state in `MemoryUrlState` (`packages/sdk/src/browser/services.ts`), so this uses no shared-link format; the view is the host page's own input. Drawing without the interface is #48's question, and no new link format is added for it.

`toImage` (`packages/core/src/ports/map.ts`) stays the in-browser route. A `StaticMapRenderer` port comes only if #53's research calls for one.

### Versioning

The contract's version is in its class URIs (`.../spec/server/1.0/conf/...`). Within 1.x a class only grows, by a new optional member or a new process, and a client ignores members it does not know; a served definition follows the catalogue rule above. A breaking change is a new class URI (`2.0`), and a server may declare both while hosts move. Contract 1.x is read by SDK 1.x; each OGC class keeps its own version.

### The fetching layer source (1.x)

The SDK packages ship no `LayerSource` that fetches. The only one is `FetchLayerSource` in the reference host (`packages/web/src/adapters/layers/FetchLayerSource.ts`), and `mountMap` falls back to `FakeLayerSource` (`packages/sdk/src/browser/services.ts`), so a host today writes its own or copies it. It cannot move into core: it calls `fetch`, defaults its clock to `Date.now`, and sends `credentials: "omit"`, so it could not reach a server behind Windows authentication on IIS.

Decision: after 1.0.0, a fetching source in a subpath of the umbrella, `@mapcairn/sdk/layer-source` (working name), taking plan 0023's `requests` options, a credentials mode among them, and an injected clock. Options: 1. `@mapcairn/map`: allowed browser globals, but it is the interface package and makes no network request today, so it would gain a second job. 2. A subpath of `@mapcairn/sdk` (chosen): the umbrella already has code of its own (`src/browser`) and is what an outside app installs; the root stays free of it, and the reference host uses the same code, so nothing is kept twice. `mountMap` keeps its current default, so no behaviour changes.

### For .NET teams

- **Browser side.** The npm packages are copied into `wwwroot` at build time, as `examples/blazor/copyFiles.mjs` does, and `sites/docs/docs/guides/blazor.md` ("Fingerprinted static files") shows that ASP.NET Core's fingerprinting and import map work with the element. A recipe adds LibMan and an MSBuild copy step after `npm ci`.
- **Contract.** Models are written by hand from the contract page until the OpenAPI document exists; then a team can generate them with NSwag or Kiota. MapCairn takes no dependency on either.
- **Conformance.** The CLI in the contract's npm package takes a base URL, and a .NET team runs it in its own CI.
- **Server and Blazor wrapper.** Source in `examples/`, described below.

### Options weighed

- **The catalogue serves layer definitions (chosen), or neutral metadata.** Definitions need no mapper in the browser and reuse a format the 1.x rules already validate and version. Neutral metadata would need a mapper in the SDK, a second schema and a public mapping API. A hint format beside the definitions would be that second format, so there is none: a server that cannot write definitions leaves the host to map its metadata, as `examples/embed/src/mapServerLayers.ts` does.
- **Our own REST endpoints, or OGC API with extensions (chosen, decided by the maintainer).** Our own endpoints would be smaller to specify, but every GIS server would need a new layer.
- **A filter on a GET of items, or a process (chosen) for a drawn shape.** A drawn polygon may not fit in a URL, and `FeatureQuery` asks across several layers at once.
- **Where the contract's package content ships.** Inside `@mapcairn/core` would put a CLI in the browser SDK; two packages double the publishing setup; one package (chosen, see the decision) keeps one version with the contract.
- **Where the .NET sample lives.** 1. A repository of its own: its own CI, issues and releases, and a second place to keep in step with the contract, which doubles the upkeep for one maintainer. 2. `examples/server-dotnet` (chosen): beside `examples/blazor`, consistent with the other examples, changed in the same pull request as the contract. NuGet packages are ruled out by the npm-only decision.

### The conformance suite (1.x)

**What it tests first:** the catalogue, items, tiles and CORS. Process, edit and image checks come when those classes are built.

1. **OGC parts, by reference.** For each OGC class the server declares and the SDK relies on, the suite checks only the requirements MapCairn uses, each named by its identifier in the standard, never by copying its text. For a full check of Features Parts 1 and 2, Tiles and Processes, the guide points to OGC's own executable test suites.
2. **The profile.** GeoJSON with no `Accept` header, CRS84 by default, stable ids across box and item answers, a stable order, `numberReturned` and `next` when cut short, the `limit` rule, answers under the read caps, `WebMercatorQuad` tiles, `404` with CORS for a missing tile, CORS on every error answer, `https` in every link.
3. **The extensions.** Every `mapcairn.layer` passes `validateLayerDefinition`, its URLs point at the server and answer, and the `ETag` on `/collections` changes when the metadata does.

**How a server runs it.** The server loads the fixture dataset (a few made-up collections of points, lines and areas with known ids, under the repository's licence), then runs `npx @mapcairn/server-contract check --base-url https://localhost:5001 --reporter junit` (working name). It needs Node 24 and no other runtime. `--open` runs only the checks that need no fixture against a server with real data. Until the package is published, it runs from a clone with `pnpm --filter @mapcairn/server-contract run check`.

**What lives in the repository.** `packages/server-contract`, outside `SDK_PACKAGES` and `"private": true` until the maintainer's steps in the package decision are done: the checks, the fixture, a fake server and a README. The runner uses Node's `node:test`, `node:assert` and `fetch`, with no runtime dependency beyond `@mapcairn/core` (for `validateLayerDefinition`). The OpenAPI document and JSON Schemas join it when an adopter asks.

**CI.** One job runs the suite against the fake server, then against one broken copy of the fake per rule (an id that changes, a missing CORS header, a `bbox` read in the wrong order) and fails unless each broken copy fails the check aimed at it. It is not required until the suite is stable.

### The .NET sample server (optional slice, needing the maintainer's go)

Source for a team replacing a commercial .NET GIS kit with a .NET 10 web API and pages served from IIS. It is a reference, not a supported product, and is evaluated by hand: it has no CI job, and a build check is added only if it is cheap.

**The headline: vector tiles from SQL Server spatial data.** SQL Server stores `geometry` and has spatial indexes, but no vector tile output, so the sample makes the tiles in .NET. The source table has an indexed `geometry` column, ideally stored in EPSG:3857 so that tiles need no reprojection (inverse Web Mercator to CRS84 for items is a formula, not a library). For each tile it asks for the rows whose index meets the tile's box, reads them through NetTopologySuite, clips them, simplifies them for the zoom (or reads per-zoom tables made ahead), encodes Mapbox Vector Tiles and serves them at the Tiles endpoint. A tile cache (memory, then disk) is keyed by collection, data version and tile, and a saved edit empties that collection's entries. Raster tiles through the same Tiles contract, and Maps images for reports, come later from a renderer behind one interface.

- **Where.** `examples/server-dotnet`, under the repository's licence, published nowhere. No root script builds it, as for `examples/blazor`. `.github/dependabot.yml` gains no NuGet entry for it unless the maintainer asks, so it is not scanned by default.
- **Shape.** ASP.NET Core minimal APIs on .NET 10, one project with folders: `Endpoints` (landing page, conformance, OpenAPI, collections, items, tiles), `Sources` (an `IFeatureSource` that lists collections, queries by box, gets by id and, later, applies a change record; one implementation, for SQL Server) and `Auth` (a hook that turns the ASP.NET Core user into the rights `IFeatureSource` filters by, applied in one place to the catalogue, tiles, items and edits). Models are written by hand.
- **Hosting.** Kestrel, and IIS through the ASP.NET Core Module in process, with a `web.config` beside the one in `serving-from-iis.md`. Authentication is the host's (Windows authentication, cookies or bearer tokens). The Blazor page and the API are served from one origin, because a CORS preflight carries no credentials and gets `401` under Windows authentication.
- **The Blazor wrapper.** A Razor component around `<mapcairn-map>` that passes options and raises events, in `examples/blazor`, building on `blazor.md`.

| NuGet package, not an SDK dependency | For                      | Licence and upkeep                             |
| ------------------------------------ | ------------------------ | ---------------------------------------------- |
| NetTopologySuite                     | geometry                 | licence to verify                              |
| Microsoft.Data.SqlClient             | SQL Server               | licence to verify                              |
| NetTopologySuite.IO.SqlServerBytes   | SQL Server spatial types | licence to verify                              |
| NetTopologySuite.IO.VectorTiles      | Mapbox Vector Tiles      | licence and whether it is maintained to verify |
| A 2D drawing library (later)         | raster tiles and images  | to choose and verify                           |

With reprojection, PostGIS and shapefiles out of the slice, ProjNet, Npgsql and a shapefile reader are not needed. A team that adds a source adds its own.

**The slice, in build order:**

1. Landing page, `/conformance`, `/api` and `/collections` from a configuration file, with `mapcairn.layer` for each collection.
2. Vector tiles from a SQL Server table through its spatial index, with the tile cache.
3. Items by box and by id, in CRS84, with `limit`, `numberReturned` and `next`.
4. The authentication hook and IIS hosting, with `examples/blazor` served from the same origin, and a simple example rule (such as a role per collection) that filters `/collections` by the person's identity and refuses tiles and items of a hidden collection with the same rule.
5. The migration path: one collection whose definition points first at the team's existing image service as a WMS-style `tiles` layer, and then at the sample's vector tiles, so a team sees that only the definition's `source` changes. The sample draws no raster tiles itself, so it needs no drawing library.

Edits through the Features write operations, with the per-layer permission and an audit hook, filters, and Maps images follow, in that order.

### Requirements from a team moving off a server-rendered, session-based map

A team replacing a commercial .NET GIS kit described how its map works today. Each point is general to such teams; what MapCairn already has was checked against the code.

1. **Layers are catalogue rows, and the catalogue is per user.** A row names a table or view, its geometry column and type, a style, label fields, a zoom range, opacity, a default filter, a result cap, whether a filter is required before anything loads, whether it may be edited, and the fields or link its popup shows. A definition already carries most of these: `minzoom` and `maxzoom`, an `opacity` control, a fixed `filter`, `maxFeatures`, and a card with templated lines and a `link` field. Filter-required is #62, and an edit flag comes with the edits class. Which pages and layers a person sees depends on the person or the company. So `/collections` and every items, tiles, map and edit request pass the person's identity through plan 0023's request hook, and the contract tells a server to apply one visibility rule everywhere: a layer hidden from the catalogue is refused by its tiles, items and edits too. A system that keeps separate copies of that rule finds that they drift apart.
2. **Delivery moves from images to tiles, one layer at a time.** Today each layer is one image drawn by the server for each view, and no feature reaches the browser. Both paths stay supported: raster tiles through Maps or Tiles, or a WMS-style `tiles` layer (`serving-layers.md`, "WMS"), as the lift-and-shift path, and vector tiles as the target. A layer moves when its definition's `source` changes from a raster to a vector tile endpoint. The catalogue can serve both kinds at once, so a team moves the layers that gain most from vector tiles first.
3. **Styling.** These exist: class breaks by field (`steps` and `intervals` rules), labels with a halo, which the engine places without overlap, zoom ranges, opacity, and heatmaps with a weight field, radius and intensity. Pie and bar chart symbols per feature, sized by a weight field, are a gap. Recorded as an additive item after 1.0.0: a custom point symbol provider, either an image or canvas drawn per feature, or icon images the server renders, addressed by a feature property. Until then a recipe serves those layers as raster tiles.
4. **From session-held map state to stateless calls.** The old server holds the extent, the layers on, and the edit and highlight overlays in a session, and updates the page by partial postbacks. In MapCairn the client holds the view, the layers, the selection and the drawn shapes, and each server tool becomes one stateless call:
   - radius, polygon and nearest searches become the `within` process (`FeatureQuery`) or items with a filter;
   - routes and drive-time areas become `RoutingProvider.route` and `reachableArea`;
   - measuring runs in the browser, in the draw tool;
   - edits become the edits class.

   A recipe outline, "Migrating from session-held map state", sets this out.
5. **Writes.** Today a person with the right, on a layer whose edit flag is set, can update the fields of one row or delete it, and drawn shapes are saved as geometry. There is no audit trail. So the edits class carries a per-layer edit permission (the catalogue says whether a layer can be edited for this person, and the server checks it again on every save), optimistic concurrency by `ETag`, and a point in the sample where a server writes its own audit record. The SDK keeps no audit trail.
6. **Reports.** A separate worker builds PDFs and needs a map image with no interface: data layers over a basemap, chosen by extent and size, with caps on zoom, width and height, and a legend as a separate overlay image. The report engine lays out the page. The Maps route above gives the map image. A legend image from the server is a gap. The SDK derives a legend from a style (`packages/core/src/layers/style.ts`), and the on-map key is #71. Recorded as an additive item: a legend endpoint or image per collection.
7. **Exports and PDFs stay on the server.** CSV, spreadsheet and shapefile exports and the PDF engine are server recipes, not SDK features. The SDK saves only what a layer has loaded, as GeoJSON or CSV, where its definition allows (`saveFeatures`).
8. **Search and routing.** Layer search is text search on the server with suggestions as a person types; geocoding is a third-party service. Both sit behind `SearchProvider` and `SuggestionProvider`, which exist. Turn-by-turn routes come from a service, and drive-time areas from a network built ahead of time, behind `RoutingProvider.route` and `reachableArea`, which exist.
9. **An agent-facing JSON API.** The team's own read-only API for agents has caps (radius, the box round a polygon, limit, offset, rate), warnings, flags for partial results and a stable error body with a correlation id. It confirms two choices: truncation by limit + 1, and one error format, plan 0023's. It is input to the agent tools issue #56.
10. **Limits are caps per request.** They map to limit + 1, and a cut-short answer says so by its extra feature, or by `next` on items. Warnings are not added: `mapcairn.truncated` was removed, and a warnings member comes back only if a real need shows that limit + 1 cannot carry it.

### What to say no to

- A MapCairn-only REST API beside OGC API, or a second catalogue format beside the definitions.
- Anything that fetches in `@mapcairn/core`; reprojection, CQL2 parsing or a projection library in the browser.
- NuGet packages, a separate repository for the sample, a CI job for it, or a Docker image of the suite.
- The OpenAPI document, JSON Schemas, route and search processes before an adopter asks.
- Following `next` links, or drawing more than `maxFeatures`, in the interface.
- A new shared-link format for headless capture.
- Any of this on the reference site, and any proxying by its Worker.

### What a person sees

Nothing new. A host on the contract uses the states that exist: "Loading layers", a layer's "Could not load" status, the zoom-in message when a query is cut short, and the error text for each kind, which plan 0023 writes.

## Tests

- **Contract page.** Its definition examples use the `ts check` code blocks the guides already use.
- **Fetching layer source.** It keeps `FetchLayerSource`'s tests and runs the `LayerSource` contract suite (`packages/core/src/contracts`), with cases for the credentials mode and the injected clock.
- **Conformance suite.** Each check is written first against a broken fake it must fail. The suite's own logic has unit tests in Vitest, with a coverage floor in `vitest.config.ts`, and every `mapcairn.layer` in the fixture passes `validateLayerDefinition` in a unit test.
- **Identify and vector tile cards.** Validator tests for `{bbox-crs84}` and the optional `card`, with fixtures in `packages/core/src/layers/legacyDefinitions` as rule 2 asks.
- **.NET sample.** Checked by hand against the suite; no CI job.

## Order of work

Each step is one pull request with the build green. `split-plan` files one issue for each, after the tracking issue. All are in the "Server contract" milestone, ranked right after plan 0023's steps; none gates 1.0.0.

1. This plan, after #1601.
2. The contract page, `sites/docs/docs/guides/server-contract.md`, with its entry in `sites/docs/sidebars.ts`.
3. The fetching layer source in `@mapcairn/sdk/layer-source`, moved from `packages/web`, used by the reference host. It waits on plan 0023's `requests` option.
4. `packages/server-contract`: the CLI with catalogue, items, tiles and CORS checks, the fixture, the fake server, the broken fakes and the CI job.
5. Publishing the package, after the maintainer's steps in the package decision.
6. Identify by `{bbox-crs84}`, and cards for vector tiles.
7. The edits class: #1507's port member, the change record and the save errors, with the suite's edit checks.
8. Images: the ready signal and headless capture guide (#48), and Maps images.
9. The .NET recipes in `blazor.md` and the Blazor wrapper in `examples/blazor`; the recipe "Migrating from session-held map state".
10. Optional: `examples/server-dotnet`, the slice above, with the maintainer's go.
11. Additive items after 1.0.0: a custom point symbol provider (chart symbols per feature), and a legend image or endpoint per collection (#71 for the on-map key).
12. When an adopter asks: the OpenAPI document and JSON Schemas; the route and search processes and their checks.

The pull request for the last step built deletes this plan and folds what still governs into the contract page.

## Documents to update

- Step 2: the contract page and `sidebars.ts`; links from `serving-layers.md` ("Services that speak open standards"), `extending.md`, `serving-from-iis.md` ("Layers, login and what stays on the server") and a row in `capability-matrix.md`; `README.md` names the contract.
- Step 3: `ARCHITECTURE.md` ("Layers and dependency rules" for the subpath, "Ports"), `serving-layers.md` and `packages/sdk/README.md`.
- Steps 4 and 5: the package README and `docs/guides/repository-reference.md`.
- Step 6: `layer-definitions.md` and `serving-layers.md`.
- Steps 9 and 10: `blazor.md`, `serving-from-iis.md`, each example's README, and the migration recipe as a guide page linked from the contract page.
- Step 11: `layer-definitions.md` and `capability-matrix.md` (chart symbols and server legends).
- `ROADMAP.md`: the "Server contract" milestone under Later, ranked by the maintainer.
- `PRIVACY.md`: none; the reference site does not change.

## Risks

- **Plan 0023 changes.** This plan depends on its error kinds, its stable-id wording and its `requests` option. It lands after #1601 and is revised if that plan changes.
- **A draft OGC part changes.** Features Part 4 and Routes are drafts: edits sit behind a MapCairn class and routes use processes. The contract page names the edition of each part.
- **A served definition newer than the client.** Skipped by that client, as the catalogue rule says; servers write for the oldest SDK minor they serve.
- **A served definition that points at another origin.** The host's content security policy still decides what the page may fetch, and the suite checks that a definition's URLs point at the server.
- **A filter that reaches SQL.** The profile rule and the contract page say a server parses and parameterises `filter`; the sample shows it.
- **A sample nobody maintains.** It is source to copy, evaluated by hand, and deleted if it falls behind the contract.
- **NuGet licences and upkeep.** Each is checked before the sample is created.

## Decided and open

### Decision: OGC API as the base of the server contract

Status: decided, by the maintainer, 11 December 2026.
Context: GIS teams run servers, and heavy work belongs there. A contract any server can meet, and a suite that proves it, let MapCairn stand in for a commercial server-side kit (#45, #48, #53, #62, #1507).
Options: 1. A small MapCairn REST API: the least to specify, but every existing server needs a new layer. 2. OGC API, followed exactly where it covers a need, with small namespaced extensions.
Choice: 2. OGC API Features (Parts 1 to 3, and Part 4's operations behind a MapCairn class while it is a draft), Tiles, Maps, Processes where no other part fits, and OpenAPI. Extensions, each optional, nested under `mapcairn` and declared as a conformance class: the catalogue's layer definition, the processes, and edit records with typed save errors. Credentials and typed errors come from plan 0023. The suite checks the OGC parts by reference to the standard's requirement identifiers.
Public surface: the contract page and its class URIs; no SDK export before 1.0.0.
Revisit when: an OGC part the profile uses is approved in a new edition.

### Decision: npm only, with .NET as source recipes

Status: decided, by the maintainer, 11 December 2026.
Choice: the browser side and the contract's package are on npm; .NET teams copy files into `wwwroot` and write or generate their own C#; the server and the Blazor wrapper are samples in `examples/`. No NuGet packages.

### Decision: a sixth npm package for the server contract

Status: decided in principle, by the maintainer, 11 December 2026.
Choice: the conformance CLI, and later the OpenAPI document and JSON Schemas, ship as one npm package beside the five SDK packages; `@mapcairn/server-contract` is a working name. It lands in the "Server contract" milestone, after the contract page.
Human-only steps, which stay the maintainer's and happen after the contract has been reviewed: the package name, its registration in the release set, the first manual upload to npm and the trusted-publisher link. Nothing is created on npm or published before then, and the workspace package stays `"private": true` until they are done.

### Decision: nothing in this plan gates 1.0.0

Status: decided, by the maintainer, 11 December 2026, after the architecture review. It replaces the earlier decision that the written contract lands before 1.0.0.
Choice: the 1.0.0 gate is plan 0023's SDK shapes. The contract page changes nothing in the SDK, so it is the first step of the "Server contract" milestone, ranked right after plan 0023's steps.

### Decision: the fetching layer source lives outside core, after 1.0.0

Status: proposed after the architecture review, 11 December 2026.
Choice: `@mapcairn/sdk/layer-source`, taking plan 0023's `requests` options; see "The fetching layer source".

### Open questions

Both stay open for later; neither blocks the plan or any step before the contract page.

1. **Routes: OGC API Routes or processes?** Recommendation: processes, held until an adopter asks; a later class can adopt Routes once it is approved. Open until an adopter asks for routes.
2. **The "Server contract" milestone and its rank under Later.** The maintainer's call, open until the plan merges and the milestone is created.
