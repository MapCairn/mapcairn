# 0024: A server contract and its conformance suite

Status: proposed. Tracking issue: none of its own yet; the pull request is Part of #1, and a tracking issue is filed when the plan merges (see "Order of work").

## Goal

MapCairn is an open map front end for any GIS server, with a contract based on OGC API in the middle. The client SDK is the product. Server code is recipes and a reference sample, not a supported server product.

A GIS team that runs its own server can serve MapCairn without writing a client adapter for each service: it serves an OGC API with a few small MapCairn extensions, and a conformance suite says whether it does so correctly. Heavy work stays on the server (reprojection, spatial queries, filters, routing, rendering, saving edits), and the browser receives only what it draws, or something already drawn. Before 1.0.0 only two things land: the SDK's public shapes that the contract relies on, and the written contract with its later shapes reserved, so that 1.x can add the rest without a break. The conformance suite, a .NET sample server and the .NET recipes follow in 1.x. MapCairn stays on npm only, with no NuGet packages.

The reference site does not change. It stays client-side by choice: its browser fetches each layer from its provider, and the non-goal "Proxying layers" in `ROADMAP.md` stands. The contract is for other hosts.

## Ground rules

- **Dates.** The last breaking change is about 17 December 2026, and 1.0.0 is about 3 January 2027. Only part A below gates 1.0.0.
- **The fewest public API changes before 1.0.0.** Every endpoint backs a port that exists already. A new export, a new optional member and a new type are additive in 1.x (`sites/docs/docs/guides/public-api.md`, "How the API grows within 1.x"). A new member of a union that a host only reads, such as an error kind, breaks after 1.0.0, so such a member lands before the cut-off or not at all in 1.x.
- **Open standards first.** OGC API parts are followed exactly where they cover a need. MapCairn extends only where they do not, and each extension is small, namespaced and optional, so an existing OGC API server works with few or no changes.
- **General or not at all.** Nothing enters the contract unless it helps more teams than one. A need that only one team has stays in that team's own server or in a sample.
- **Credentials, the request hook and the error family belong to plan 0023, requests through a host server** (Part of #45, in pull request [#1601](https://github.com/MapCairn/mapcairn/pull/1601)). This plan uses them and does not restate them. "The other plan" below means plan 0023.
- **npm only.** The browser side, the contract documents and the conformance CLI are npm packages. A .NET team copies files into `wwwroot` and generates its own C# from the contract's documents. The .NET server and the Blazor wrapper are source a team copies or forks, not packages.
- **Ask first:** a new published npm package, a runtime dependency of an SDK package, and a sample project that adds third-party dependencies, NuGet ones included.
- **The SDK's own limits become contract rules**, not new features: features in CRS84 longitude and latitude, tiles on the Web Mercator grid only, `https` only, CORS on errors as well as answers, up to 5000 features drawn per query layer (the most `maxFeatures` a definition may set), and the read caps of the reference host's `FetchLayerSource`: 4 MiB by default for a feed, query or detail answer, and 1 MiB for an identify answer (`sites/docs/docs/guides/serving-layers.md`).
- Neutral voice and no product names. The server format in `examples/embed/src/serverMetadata.ts` is made up, and stays so.

## Design

### Scope

**A. Before 1.0.0 (milestone 1.0.0):**

- The SDK shapes the contract needs (the error kinds listed under "What must land before 1.0.0"), before the cut-off.
- The written contract: a page on the documentation site that sets out the OGC parts, the MapCairn profile, the extensions and how they are versioned. The edit records and the image routes are reserved there, written down but not yet built.

**B. 1.x additions (milestone "Server contract", proposed under Later):**

- A fetching `LayerSource` as a supported export of `@mapcairn/core`, moved from the reference host, so feature endpoints need no code in the host.
- An npm package holding the contract's OpenAPI document, its JSON Schemas and the conformance CLI.
- The suite's fixture dataset, its fake server and CI.
- A .NET sample server and a Blazor wrapper component as source in `examples/`, with recipes for `wwwroot` and for generating C# clients.
- The edits class with #1507's port member, the ready signal and headless capture guide (#48), Maps images, and helpers for hosts as additive exports.

**C. An optional evaluation slice (milestone "Server contract", not a release gate):** the first slice of the .NET sample, ready for a team that is replacing a commercial .NET GIS kit to try in January 2027.

**Not in scope:** server-side rendering of the interactive map (#53 stays research), any change to the reference site, paging through results in the interface (a query layer still draws the first `maxFeatures` and says to zoom in), local coordinate display in the interface, and NuGet packages.

### The contract

A MapCairn server is an OGC API: a landing page (`/`), a conformance declaration (`/conformance`), an OpenAPI description of itself (`/api`) and collections (`/collections`). It declares in `/conformance` the OGC conformance classes it implements and the MapCairn classes below. A client reads `/conformance` and uses only what the server declares.

OGC's own project pages, read on 11 December 2026, give these statuses: Common Part 1, Features Parts 1 and 2, Tiles Part 1, Maps Part 1 and Processes Part 1 are approved standards. Features Part 3 (Filtering) is listed as version 1.0.0 with no draft label. Features Part 4 (Create, Replace, Update and Delete) and Routes Part 1 are drafts. The status of CQL2 was not confirmed and is checked again before the contract page is written. OGC publishes executable test suites for Features Parts 1 and 2, Tiles and Processes.

| Need                          | Endpoint                                                                                                                    | Standard                      | Adopt or extend                                                                                     | Port it backs                                                                 |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| What the server is            | `/`, `/conformance`, `/api`                                                                                                 | Common Part 1, OpenAPI        | Adopt                                                                                               | none (the host's wiring reads it)                                             |
| Layer catalogue               | `/collections`, `/collections/{collectionId}`                                                                               | Features Part 1               | Adopt, and extend with a `mapcairn` member holding the definition, style hints and a revision       | `LayerCatalogue`, through `createRuntimeLayerCatalogue` and the host's `load` |
| Features in a box             | `/collections/{collectionId}/items?bbox=&limit=`                                                                            | Features Part 1               | Adopt; already a `query` layer (`serving-layers.md`, "OGC API Features")                            | `LayerSource.load`                                                            |
| One feature by id             | `/collections/{collectionId}/items/{featureId}`                                                                             | Features Part 1               | Adopt                                                                                               | `LayerSource.loadDetail`; resolving a `FeatureRef` later                      |
| Filters run by the server     | `filter=` and `filter-lang=cql2-text` on items                                                                              | Features Part 3, CQL2         | Adopt; a control's value fills the filter through the layer's URL template                          | `LayerSource.load`, unchanged                                                 |
| Features inside a drawn shape | `/processes/mapcairn-within/execution`                                                                                      | Processes Part 1              | Extend: one process, because a polygon may not fit in a URL and one query spans several layers      | `FeatureQuery.within`                                                         |
| Local coordinate systems      | `crs=` and `bbox-crs=` on items; `crs` and `storageCrs` on each collection                                                  | Features Part 2               | Adopt                                                                                               | none: the SDK asks in CRS84 and the server reprojects                         |
| Vector tiles                  | `/collections/{collectionId}/tiles/WebMercatorQuad/{tileMatrix}/{tileRow}/{tileCol}`, Mapbox Vector Tiles                   | Tiles Part 1                  | Adopt; already a `vector-tiles` layer with the template `.../{z}/{y}/{x}`                           | `MapAdapter` (the engine fetches)                                             |
| Rendered tiles and images     | `/collections/{collectionId}/map/tiles/WebMercatorQuad/...`; `/map` and `/collections/{collectionId}/map` with `bbox`, size | Maps Part 1                   | Adopt; map tiles are a `tiles` layer; images for reports in 1.x                                     | `MapAdapter` for tiles; images below                                          |
| Identify on a rendered layer  | items with a small `bbox` round the tap                                                                                     | Features Part 1               | Adopt: the `identify` block names an items URL                                                      | `LayerSource.identify`                                                        |
| Routes and travel-time areas  | `/processes/mapcairn-route/execution`, `/processes/mapcairn-reachable-area/execution`                                       | Processes Part 1              | Extend, because Routes is a draft                                                                   | `RoutingProvider`                                                             |
| Place search                  | `/processes/mapcairn-search/execution`, and `mapcairn-reverse` and `mapcairn-suggest`                                       | Processes Part 1              | Extend                                                                                              | `SearchProvider`, `SuggestionProvider`                                        |
| Saving edits (reserved)       | Part 4's operations on items; `/processes/mapcairn-apply-edits/execution` for a batch                                       | Features Part 4 (draft)       | Follow Part 4's operations, behind a MapCairn class until Part 4 is approved; extend with the batch | the optional port member in #1507                                             |
| Credentials, typed errors     | every endpoint                                                                                                              | HTTP; the other plan's format | Owned by plan 0023                                                                                  | every port's error kinds                                                      |

**Profile rules**, which the SDK relies on and the suite checks:

- **Coordinates.** Items and process answers are GeoJSON in CRS84 unless a request names another `crs`. A server with data in a local system reprojects on the server; the SDK never does. Each collection lists the systems it can answer in (`crs`) and the one it stores (`storageCrs`), as Part 2 says, so a host page or a report can ask for local coordinates where a person needs to see or type them. The SDK formats only longitude and latitude, UTM and MGRS (`packages/core/src/coordinates`). A process that turns a typed local coordinate into CRS84 can be added in 1.x as one more process, with no port change.
- **Tiles.** `WebMercatorQuad` only, 256 or 512 px, in the encoding the definition declares (`mvt` or `mlt`). A missing tile is `404` with CORS headers (`serving-layers.md`, "Say when there is no tile").
- **Stable ids.** A feature's `id` is the same in every answer about it: items in a box, one item, an identify and a within query. Today `LayerFeature.id` promises only "unique inside one load". The contract asks more of the server, because a `FeatureRef` (a layer id and a feature id, `packages/core/src/ports/selection.ts`) has to find the same feature again after a reload or in a shared link. The layer id is the collection id, or a function of it that the host's `load` applies and documents.
- **Truncation.** A query layer asks for `limit` as `maxFeatures + 1`, and a `FeatureQuery` caller asks for one more than it has room for, so one extra feature already says that more exist. Part 1's `numberReturned` and `next` link say the same: a MapCairn server sends `numberReturned` on every page and a `next` link when it stops early. The SDK follows no `next` link. A process answer has no `next`, so it carries `truncated` in its `mapcairn` member.
- **Order.** Items come back in a stable order, so the first `maxFeatures` are the same features on each request.
- **Size.** An answer stays under the read caps above (4 MiB, and 1 MiB for an identify answer), by honouring `limit`, by simplifying geometry for the scale, or by serving tiles.
- **Antimeridian.** The SDK sends a view across the line as two boxes, each within -180 to 180, so a server never receives a wrapped `bbox` from it.

**Extensions.** Each is one object called `mapcairn`, nested in the OGC object it extends, which a client that does not know it ignores. Each belongs to a MapCairn conformance class with a URI under `https://docs.mapcairn.com/spec/server/1.0/conf/`, declared in `/conformance`.

1. **Catalogue** (`conf/catalogue`). A collection may carry `mapcairn.layer`: a layer definition as `validateLayerDefinition` in `@mapcairn/core` accepts it, whose `source` URLs point at this server's own items, tiles or map endpoints. A server that cannot write one sends `mapcairn.styleHints` instead: the fields with types and labels, the geometry type, a colour rule by field (fixed, by category or by steps) and the credit text, from which a host's mapper writes a definition, as `examples/embed/src/mapServerLayers.ts` does today. `/collections` carries `mapcairn.revision`, an opaque string that changes whenever any collection's metadata changes, mirrored in an `ETag`, so the host's `refresh()` is a cheap revalidation. A plain OGC API server with neither member still works: the host writes the definitions by hand, as `serving-layers.md` shows.
2. **Process answers** (`conf/processes`). Each process takes the port's own request and answers with the port's own result as JSON (a `RouteResult` is GeoJSON features already, and a `SelectionHit` is a layer id and a GeoJSON-shaped feature), plus `mapcairn.truncated` where a limit applies. Each runs synchronously and is described in `/processes/{processId}` and in the server's OpenAPI document.
3. **Edits** (`conf/edits`, reserved in A, built in B). A change record lists the features added, changed and removed. Each changed or removed feature carries the version the client last saw, an `ETag` per feature, which Part 4's draft uses for optimistic locking. `mapcairn-apply-edits` applies a record all or nothing and answers with a typed save error: `conflict` (changed since the client read it), `refused` (a rule or a right says no) or `invalid` (with the field at fault), plus the other plan's network and credential kinds. A server with Part 4 and no batch still saves one feature at a time. #1507's port shape follows this record, and the contract page holds it from 1.0.0.
4. **Credentials and errors.** No MapCairn member: the other plan's request hook and error family apply to every endpoint here.

**Images for print and reports** (reserved in A, built in B). A report engine on the server builds the PDF layouts itself and needs map pictures, both with and without the interface. The contract reserves two routes:

- **Rendered by the server**, through Maps: `/map` or `/collections/{collectionId}/map` with `bbox`, `width`, `height` and the collections to draw. No browser is needed. This is the route the sample uses for reports, and the one recommended to a server that draws.
- **Captured from a headless browser.** A server-side browser opens a stable view URL (the address hash the SDK already writes, plus a flag that hides the interface), waits for the ready signal #48 asks for, and captures what it shows. The picture matches the browser exactly, credits included, with or without the chrome. The signal is a new event and attribute on the element, so it is additive, and the view URL is the existing hash, which is public already.

`toImage` (`packages/core/src/ports/map.ts`) stays the in-browser route. A `StaticMapRenderer` port is added only if #53's research calls for one.

**Versioning.** The contract's version is in its class URIs (`.../spec/server/1.0/conf/...`). Within 1.x a class only grows, by a new optional member or a new process, and a client ignores what it does not know. A breaking change is a new class URI (`2.0`), and a server may declare both while hosts move over. The contract's version is separate from the SDK's: SDK 1.x reads contract 1.x. Each OGC class keeps its own version.

### What must land before 1.0.0

No port gains a method. The host wires each endpoint to a port it already supplies. The catalogue's `load` fetches `/collections` and returns the definitions. The tile URLs sit in those definitions, so the MapLibre adapter fetches them with nothing new. The query, item and identify URLs need a `LayerSource` that fetches them, and here the SDK has a gap: the only fetching source is `FetchLayerSource` in the reference host (`packages/web/src/adapters/layers/FetchLayerSource.ts`), and `mountMap` falls back to `FakeLayerSource` (`packages/sdk/src/browser/services.ts`), so a host today writes its own or copies the reference host's. Making a fetching source a supported export of `@mapcairn/core` is additive, so it is not a 1.0.0 blocker, but it is the first 1.x step, because without it the contract's feature endpoints need code in every host (open question 6). A `FeatureQuery`, a `RoutingProvider` and a `SearchProvider` of a few lines each call the processes.

Before the cut-off, because each is a new member of a union a host reads:

- The error family of plan 0023: `unauthorised`, `rate-limited` and `server` on `LayerErrorKind`, `FeatureQueryErrorKind` and `CatalogueFailure`, and `unauthorised` and `server` on `SearchErrorKind` and `RoutingErrorKind`, which have `rate-limited` already, so that a `401`, a `429` or a `500` from a MapCairn server reaches the person as its own kind. This plan adds no kind of its own and depends on that step. If plan 0023 settles on `unauthorised` alone, this plan asks for `rate-limited` on `LayerErrorKind` and `CatalogueFailure` in the same step, because a server under load answers `429`.

The stable-id wording in the TSDoc of `LayerFeature.id` and in `ARCHITECTURE.md` is plan 0023's too (its "Stable ids"); the profile rule here is the server's side of it.

Nothing else. The edit record, its save errors, the ready signal and the host helpers (a `load` that reads `/collections`, and a `FeatureQuery`, `RoutingProvider` and `SearchProvider` backed by processes) are new types, members and exports, so they are additive in 1.x. They are reserved in writing on the contract page, not as code.

### For .NET teams

- **Browser side.** The npm packages are copied into `wwwroot` at build time, as `examples/blazor/copyFiles.mjs` does today, and `sites/docs/docs/guides/blazor.md` ("Fingerprinted static files") shows that ASP.NET Core's fingerprinting and import map work with the element. A recipe in B adds two other ways to copy the same files: LibMan, and a copy step in MSBuild after `npm ci`.
- **Contract.** The npm package in B holds the OpenAPI document and the JSON Schemas (one for a layer definition, one for each process's input and output, and one for the edit record). A .NET team generates its own C# models and clients from them with NSwag or Kiota. The recipe shows the command; MapCairn takes no dependency on either tool.
- **Conformance.** The same package has a CLI that takes a base URL, and a .NET team runs it in its own CI.
- **Server and Blazor wrapper.** Source in `examples/` for a team to copy or fork, described below.

### Options weighed

- **The catalogue serves layer definitions (chosen), or only neutral metadata.** Definitions need no mapper in the browser and reuse a format that the 1.x rules already validate and version. The server is tied to MapCairn's schema, which `styleHints` eases for a server that cannot write it. Neutral metadata only would need a mapper in the SDK, a second schema frozen before 1.0.0 and a public mapping API: the most to build, and the most likely to be wrong.
- **Our own REST endpoints, or OGC API with extensions (chosen, decided by the maintainer).** Our own endpoints would be smaller to specify, but every GIS server would need a new layer; OGC API is in many servers already and covers the box, the item, filters, coordinates and tiles.
- **A filter on a GET of items, or a process (chosen) for a drawn shape.** A drawn polygon may not fit in a URL, and `FeatureQuery` asks across several layers at once, which the items of one collection cannot.
- **Where the contract documents and the CLI ship.** 1. Inside `@mapcairn/core`: no new package, but a CLI and a server's documents would sit in the browser SDK. 2. Two new packages, one for the documents and one for the CLI: the cleanest split, at twice the publishing setup. 3. One new package, a sixth beside the five SDK packages, with the documents and a `bin` (chosen, see the decision below): one setup and one version, which matches the contract's version.
- **Where the .NET server lives.** 1. A repository of its own, with NuGet packages: ruled out, because MapCairn stays on npm. 2. A sample in `examples/` that teams copy (chosen): one place, kept in step with the contract, which, like `examples/blazor`, CI does not build because it needs a .NET SDK. Its CI job is a later choice.

### The conformance suite (B)

**What it tests.** Three levels of checks, each with an id:

1. **OGC parts, by reference.** For each OGC class that the server declares and the SDK relies on, the suite checks only the requirements MapCairn uses. Each check names the requirement it covers by its identifier in the standard, never by copying the standard's text. For a full check of Features Parts 1 and 2, Tiles and Processes, the guide points to OGC's own executable test suites, and the MapCairn suite does not repeat them.
2. **The profile.** CRS84 by default; `crs` answered as Part 2 says; ids stable across box, item and within answers; a stable order; `numberReturned`, with `next` when an answer is cut short; answers under 4 MiB; `WebMercatorQuad` tiles; `404` with CORS for a missing tile; CORS on every error answer; `https` in every link.
3. **The extensions.** Every `mapcairn.layer` passes `validateLayerDefinition`, and its URLs point at the server and answer. `revision` changes when the metadata changes, and the `ETag` matches it. Each declared process accepts the port's request, answers with the port's result shape and says `truncated` when cut short. Each error maps to the kind the other plan names.

**How a server runs it.** The server loads the fixture dataset: a few made-up collections of points, lines and areas with known ids and values, stored in CRS84 and in one projected system, under the repository's licence. Then:

```bash
npx @mapcairn/server-contract check --base-url https://localhost:5001 --reporter junit
```

It needs Node 24 and no other runtime, so a team on any language runs it in its own CI and reads the JUnit report. `--open` runs only the checks that need no fixture (shapes, headers, ids, CORS) against a server with real data. Until the package is published, the same command runs from a clone with `pnpm --filter @mapcairn/server-contract run check`.

**What lives in the repository.** `packages/server-contract`, outside `SDK_PACKAGES` and `"private": true` until the maintainer's steps in the package decision are done, holding the OpenAPI document, the JSON Schemas, the checks, the fixture dataset, a fake server and a short README. The runner uses Node's own `node:test`, `node:assert` and `fetch`, so it has no runtime dependency beyond `@mapcairn/core` (for `validateLayerDefinition`). No SDK package depends on it. How the definition schema is produced (written by hand and tested against the validator, or generated from the types by a dev tool) is decided in its issue; a dev dependency there is not an SDK dependency.

**CI.** One job runs the suite against the fake server, a small Node server over the fixture that implements the profile and the extensions. It then runs it against one broken copy of the fake for each rule (an id that changes, a missing CORS header, a `bbox` read in the wrong order, a process with no `truncated`) and fails unless each broken copy fails the check aimed at it, which proves each check can fail. The job is not required until the suite is stable.

### The .NET sample server (B and C, each needing the maintainer's go)

Source for a team that is replacing a commercial .NET GIS kit with a .NET 10 web API and pages served from IIS: one place to copy from, which passes the suite. It is a reference, not a supported server product.

**The headline: vector tiles from SQL Server spatial data.** SQL Server stores `geometry` and `geography` and has spatial indexes, but it has no vector tile output, so the sample makes the tiles in .NET. For each tile it asks the table for the rows whose spatial index meets the tile's box, reads them through NetTopologySuite, reprojects to Web Mercator, clips and simplifies them for the zoom, encodes them as Mapbox Vector Tiles and serves them at the Tiles endpoint. A tile cache (in memory, then on disk) sits in front, keyed by collection, revision and tile, so a changed `mapcairn.revision` or a saved edit empties only that collection's tiles. The same Tiles contract serves raster tiles for a team that wants images drawn on the server, from a renderer behind an `IMapRenderer` interface, which also makes the Maps images that reports use.

**Edits** write back through the Features write operations (Part 4) on items, with an `ETag` per feature, and the batch process for an all-or-nothing save. **Coordinates**: the server reprojects, and each request names its system with `crs` and `bbox-crs`.

- **Where.** `examples/server-dotnet`, beside `examples/blazor`, under the repository's licence. It is not published anywhere. Like `examples/blazor`, it needs a .NET SDK, so no root script builds it. The guide links it from the documentation site.
- **Shape.** ASP.NET Core minimal APIs on .NET 10, in one project with folders, not a set of packages: `Endpoints` (landing page, conformance, OpenAPI, collections, items, tiles, processes and the `mapcairn` members), `Sources` (an `IFeatureSource` interface that lists collections, queries by box and filter, gets by id and, later, applies a change record, with one implementation each for PostGIS, SQL Server and a folder of shapefiles), `Projection` (reprojection behind one interface) and `Auth` (a hook that turns the ASP.NET Core user into the rights `IFeatureSource` filters by). Models come from the contract's OpenAPI document through NSwag or Kiota, generated at build time.
- **Hosting.** Kestrel, and IIS through the ASP.NET Core Module in process, with a `web.config` beside the one in `serving-from-iis.md`. Authentication is the host's: Windows authentication, cookies or bearer tokens through ASP.NET Core. The sample never stores credentials.
- **The Blazor wrapper.** A Razor component around `<mapcairn-map>` that passes options and raises events, added to `examples/blazor` as source, building on what `blazor.md` shows already.
- **NuGet dependencies the sample would use, each with its licence to verify before the sample is created.** They are not SDK dependencies.

| Package                                 | For                              | Licence to verify |
| --------------------------------------- | -------------------------------- | ----------------- |
| NetTopologySuite                        | geometry                         | to verify         |
| ProjNet                                 | coordinate transformation        | to verify         |
| Npgsql and its NetTopologySuite plugin  | PostGIS                          | to verify         |
| Microsoft.Data.SqlClient                | SQL Server                       | to verify         |
| NetTopologySuite.IO.SqlServerBytes      | SQL Server spatial types         | to verify         |
| NetTopologySuite.IO.Esri.Shapefile      | shapefiles                       | to verify         |
| NetTopologySuite.IO.VectorTiles         | Mapbox Vector Tiles              | to verify         |
| NSwag or Kiota (build tool)             | C# models from the OpenAPI       | to verify         |
| A 2D drawing library, such as SkiaSharp | raster tiles and Maps images (B) | to verify         |

A CQL2 parser is either one of these or the sample's own parser of the subset the profile uses; prefer the subset.

**The evaluation slice (C), in build order.** It does not gate 1.0.0 and needs no published package:

1. Landing page, `/conformance`, `/api` and `/collections` from a configuration file, with `mapcairn.layer` for each collection.
2. Vector tiles from a SQL Server table, through its spatial index, with the tile cache.
3. Items by box and by id over SQL Server, in CRS84, with `limit`, `numberReturned` and `next`.
4. `crs` and `bbox-crs`, with reprojection to and from one local system.
5. The same items over PostGIS and over a shapefile folder, through the same `IFeatureSource`.
6. The authentication hook and IIS hosting, with `examples/blazor` pointed at the sample.

The suite (B) checks it once it exists; until then a test in the sample checks the same rules. Edits through the Features write operations, raster tiles and Maps images for reports, filters, and the within, route and search processes follow in 1.x, in that order.

### What to say no to

- A MapCairn-only REST API beside OGC API, or a second catalogue format beside the definitions.
- Reprojection, CQL2 parsing or a projection library in the browser.
- NuGet packages, a separate repository for the server, or a Docker image of the suite.
- Following `next` links, or drawing more than `maxFeatures`, in the interface.
- Code for the reserved shapes before 1.0.0; the written contract is enough.
- Any of this on the reference site, and any proxying by its Worker.

### What a person sees

Nothing new. A host on the contract uses the states that exist already: "Loading layers", a layer's "Could not load" status, the zoom-in message when a query is cut short, and the error text for each kind. The text for `unauthorised` and `rate-limited` is the other plan's.

## Tests

- **Port changes (A).** None of this plan's own; plan 0023's tests cover the error kinds.
- **Contract page (A).** Its definition examples use the `ts check` code blocks the guides already use, so they validate against the types.
- **Conformance suite (B).** Each check is written first against a broken fake it must fail, then the fake is made to pass. The suite's own logic (arguments, the report, comparing ids) has unit tests in Vitest, with a coverage floor in `vitest.config.ts`. Every `mapcairn.layer` in the fixture passes `validateLayerDefinition` in a unit test, and the definition schema accepts every frozen definition in `packages/core/src/layers/legacyDefinitions`, so the schema, the fixture and the validator cannot drift apart.
- **.NET sample (C).** It runs the suite in its own job against itself, over the fixture loaded into each source.

## Order of work

Each step is one pull request with the build green. `split-plan` files one issue for each, after a tracking issue for the plan (label `plan`, milestone 1.0.0).

**A. Before 1.0.0 (milestone 1.0.0):**

1. This plan.
2. **Before 17 December 2026, in plan 0023:** its error-kinds step, which this plan depends on. No pull request of this plan's own, unless plan 0023 drops `rate-limited` (see "What must land before 1.0.0").
3. **In plan 0023:** the stable-id wording on `LayerFeature.id`; this plan adds nothing to it.
4. The contract page, `sites/docs/docs/guides/server-contract.md`: the OGC parts, the profile, the extensions, versioning, and the reserved edits and image routes. Conformance class URIs under `https://docs.mapcairn.com/spec/server/1.0/conf/` resolve to sections of it.

**B. 1.x additions (milestone "Server contract"):**

5. A fetching `LayerSource` exported from `@mapcairn/core`, moved from `packages/web` with its size cap and decoders, and used by the reference host, so nothing is kept twice; `mountMap` keeps its current default.
6. `packages/server-contract`: the OpenAPI document and JSON Schemas, with their tests.
7. The conformance CLI: catalogue, items, coordinates and tiles checks; the fixture, the fake server, the broken fakes and the CI job.
8. Process checks: within, route, reachable area, search.
9. Publishing the package to npm, after the maintainer's human-only steps in the package decision.
10. The .NET recipes in `blazor.md`: LibMan and MSBuild copies, and generating C# with NSwag or Kiota.
11. The Blazor wrapper component in `examples/blazor`, with the maintainer's go if it adds dependencies.
12. The edits class: #1507's port member, the change record and the save errors.
13. Images: the ready signal and the headless capture guide (#48), and Maps images in the sample.
14. Host helpers as additive exports, if hosts ask for them.

**C. Evaluation slice (milestone "Server contract", not a release gate, with the maintainer's go to create the sample):**

15. `examples/server-dotnet`, slice steps 1 to 6 above.

The pull request for the last step deletes this plan and folds what still governs into the contract page.

## Documents to update

- Step 2: none here; plan 0023 updates the documents for the error kinds.
- Step 4: the new contract page; links from `serving-layers.md` ("Services that speak open standards"), `extending.md`, `serving-from-iis.md` ("Layers, login and what stays on the server") and a row in `capability-matrix.md`; `README.md` names the contract.
- Step 5: `ARCHITECTURE.md` ("Ports") and `extending.md`. Steps 6 to 9: the package README, and `docs/guides/repository-reference.md` for the command and the CI job.
- Steps 10, 11 and 15: `blazor.md`, `serving-from-iis.md` and each example's README.
- `ROADMAP.md`: the contract under 1.0.0 and the "Server contract" milestone under Later, ranked by the maintainer.
- `PRIVACY.md`: none; the reference site does not change.

## Risks

- **Two plans, one error family.** Both touch error kinds. Contained by putting every error kind in the other plan and listing only the dependency here.
- **Too little time before 1.0.0.** Nothing in this plan is breaking: the breaking step is plan 0023's. Step 4 is a page, and everything else is 1.x.
- **A draft OGC part changes.** Features Part 4 and Routes are drafts: edits sit behind a MapCairn class and routes use processes, so the contract moves when the standards do. The contract page names the edition of each part it relies on.
- **A served definition outlives the SDK version that validated it.** The 1.x rule that a definition valid on 1.0.0 validates on every 1.x covers it.
- **A served definition that points at another origin.** The host's content security policy still decides what the page may fetch, and the suite checks that each definition's URLs point at the server itself.
- **A sample nobody maintains.** It is source to copy, its suite job shows when it drifts, and it is deleted if it falls behind the contract.
- **Licences of the sample's NuGet dependencies.** Each is checked before the sample is created.

## Decided and open

### Decision: OGC API as the base of the server contract

Status: decided, by the maintainer, 11 December 2026, in the brief for this plan.
Context: GIS teams run servers, and heavy work belongs there. A contract that any server can meet, and a suite that proves it, let MapCairn stand in for a commercial server-side kit (#45, #48, #53, #62, #1507).
Options: 1. A small MapCairn REST API: the least to specify, but every existing server needs a new layer. 2. OGC API, followed exactly where it covers a need, with small namespaced extensions.
Choice: 2. OGC API Features (Parts 1 to 3, and Part 4's operations behind a MapCairn class while it is a draft), Tiles, Maps for rendered tiles and images, Processes where no other part fits, and OpenAPI for self-description. Extensions, each optional, nested under `mapcairn` and declared as a conformance class: the catalogue (the layer definition, style hints and a revision), process answers with a truncation flag, and edit records with typed save errors. Credentials and typed errors come from plan 0023. The suite checks the OGC parts by reference to the standard's requirement identifiers, never by copying its text.
Public surface: the contract page and its class URIs under `https://docs.mapcairn.com/spec/server/`; no SDK export of its own before 1.0.0, relying on plan 0023's error kinds.
Consequences: an OGC API server works with few or no changes. MapCairn follows OGC's editions and publishes nothing of its own beyond the extensions.
Revisit when: an OGC part the profile uses is approved in a new edition.

### Decision: npm only, with .NET as source recipes

Status: decided, by the maintainer, 11 December 2026.
Choice: the browser side, the contract documents and the conformance CLI are npm packages; .NET teams copy files into `wwwroot` and generate their own C#; the .NET server and the Blazor wrapper are samples in `examples/`. No NuGet packages.
Consequences: one registry and one release process; a .NET team owns its copy of the sample.

### Decision: a sixth npm package for the server contract

Status: decided in principle, by the maintainer, 11 December 2026.
Choice: the OpenAPI document, the JSON Schemas and the conformance CLI ship together as one npm package beside the five SDK packages. `@mapcairn/server-contract` is the working name in this plan. The package lands in the "Server contract" milestone, after the contract page, which comes before 1.0.0.
Human-only steps, which stay the maintainer's and happen after the contract has been reviewed: the package name, its registration in the release set, the first manual upload to npm and the trusted-publisher link. Nothing is created on npm or published before then, and the workspace package stays `"private": true` until they are done.
Consequences: one more package to release and keep. It holds no SDK runtime code and no SDK package depends on it.

### Decision: 1.0.0 carries only the shapes and the written contract

Status: decided, by the maintainer, 11 December 2026.
Choice: part A gates 1.0.0. The suite, the sample and the recipes are 1.x additions, and the evaluation slice gates nothing.

### Open questions

1. **Routes: OGC API Routes or processes?** Recommendation: processes now, because they fit the ports' request and answer; a later class can adopt Routes once it is approved and servers in use offer it.
2. **A truncation flag on items.** Recommendation: no MapCairn member on items, because `limit + 1`, `numberReturned` and `next` already say it; the flag lives on process answers only.
3. **Class URIs under `docs.mapcairn.com`.** They become permanent addresses. Recommendation: yes, under `/spec/server/1.0/conf/`, resolving to sections of the contract page.
4. **A CI job for the .NET sample.** Recommendation: none at first, as for `examples/blazor`; add one only if the sample drifts.
5. **The "Server contract" milestone and its rank under Later.** The maintainer's call.
6. **A fetching `LayerSource` in the SDK: before or after 1.0.0?** It is additive either way. Recommendation: the first 1.x step, not 1.0.0, because it commits the decoder registry and the size cap to the public API, and that needs its own review; bring it before 1.0.0 only if that review fits before 3 January 2027.
