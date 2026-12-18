---

title: Serving layers to MapCairn
sidebar_label: Serve layers
description: Formats a server can offer as layers, what each costs the server, and worked definitions.
---

# Serving layers to MapCairn

Which layer kind to serve from your own server so that MapCairn shows your map data, what each costs the server, and how to write the definition for a feed or a query service. A layer is a definition, described in [Layer definitions](layer-definitions.md); this guide is about the server behind it. The browser asks for the data only when someone turns the layer on, and a feed or query request carries no cookies and no referrer.

## Choose the shape of the data

| Server gives                 | Layer source   | Fits                                                                                                | Cards and list                                                     | What it costs                                                                    |
| ---------------------------- | -------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| XYZ, WMTS or WMS image tiles | `tiles`        | A dense drawing, such as a forecast field or imagery                                                | No, a tile is a picture; an identify endpoint gives a tap its card | One request a tile, cheapest to cache                                            |
| Vector tiles (MVT)           | `vector-tiles` | Linework and areas where a tile generator exists                                                    | No, the features stay in the tiles                                 | A tileset to build and regenerate, one request a tile                            |
| GeoJSON for a bounding box   | `query`        | A layer of features too large to send whole, and small enough to show at once                       | Yes                                                                | One request for each new area looked at, geometry as JSON                        |
| One GeoJSON file             | `feed`         | A small layer served as one whole file, of any freshness, such as country outlines or an alert list | Yes                                                                | One request when the layer is turned on, then reused while the response is fresh |

The first question is how much geometry there is. Tiles suit a layer whose geometry is far more than a screen can hold, however few features it has. A query layer suits many features, up to the 5000 a query may show at once, where each should be something to tap. If the whole layer is small enough to send in one file, a feed is simpler than either. For features in a database table, see [A database table as a layer](#a-database-table-as-a-layer).

## Raster tiles for dense drawings

A `tiles` source names a URL template, a tile size of 256 or 512 px, and the deepest level the service has. The template may use the placeholders the map adapter fills: for the MapLibre adapter, `{z}`, `{x}`, `{y}` and, for a WMS, `{bbox-epsg-3857}`. Validation refuses any other name that has no control or variable. A provider that holds one image a tile, or draws the map on demand and caches it, is served well by tiles, because the image is cheap for a cache to hold.

- How many tiles a screen asks for depends on the screen size, the zoom and the tile size: 512 px tiles need about a quarter as many as 256 px, and the engine also loads a buffer around the view. The levels people look at most are the ones your server serves most.
- Set `maxzoom` to the deepest level you hold and let the engine stretch it beyond that, rather than answering 404 for a level that does not exist.
- Set `bounds` when the provider fills the rest of the world with blank or opaque tiles, so the map asks for no tile wholly outside the box. This matters at the poles, where a globe stretches the edge row of tiles over the pole.
- Serve `Cache-Control` with a long `max-age` for a tile that never changes, and a version in the URL when it does.
- A tile is a picture, so there are no cards or list. An identify endpoint, which the layer's `identify` block names, gives a tap its card: see [identify features on a raster layer](layer-definitions.md#identify-features-on-a-raster-layer). Offer a control such as opacity or a date and time.

### Say when there is no tile

When the map has settled and every tile a raster or vector layer asked for has failed, with none loaded, the layer's entry in the list shows "No data was found for" the chosen date or time if the layer has such a control, and otherwise "Could not load". A layer whose tiles partly load says nothing. Before the map settles, a layer with no tile loaded after 10 seconds shows "Still loading. The provider may be slow." until a tile loads or the layer's tiles change.

A server that publishes time-stamped imagery should answer `404` for a date or time it has no imagery for. A `404` counts as "no tile" only when it carries `Access-Control-Allow-Origin`; without it the browser blocks the response and the engine reports a request error instead. The CORS requirement covers error responses as well as tiles. A vector tile server may answer `404` for a tile it has none of: the engine reads that as an empty tile, so a sparse tileset is not reported. Any other failure (a `500`, a network error) with no tile loaded makes the layer unavailable.

## Vector tiles where a generator exists

A `vector-tiles` source names a `{z}`, `{x}`, `{y}` template, the zoom window of the tileset and a style per source layer. A source layer is drawn as shapes or, for points, as a heatmap, and its `sourceLayer` must match the name of the layer inside the tiles. Linework and areas are often smaller as vector tiles than as an image, and the browser styles them from the definition, so one tileset can take a new look without being rebuilt.

- The work moves to the build: a generator turns your data into a tileset at each level, and it has to run again when the data changes. Low zoom tiles hold a lot of geometry, so keep them coarse.
- Serve the tiles from a cache with a version in the path or the query, and regenerate the whole tileset rather than patching single tiles.
- The tiles may be Mapbox Vector Tiles (`mvt`, the default) or MapLibre Tiles (`mlt`); the definition's `source.encoding` says which, and the server must answer every tile in that one encoding. A server that picks an encoding from the `Accept` header is safe; a static host or an archive serves one, so set `encoding` to match it. A layer whose tiles could not be read in the declared encoding, often because the server answers in the other one, says "This layer's tiles are in another format." MapLibre Tile files are smaller after compression on dense tiles, but a measurement with maplibre-gl 6.19 found dense tiles took several times longer to decode as MLT than as MVT (see #197), so choose it for the bandwidth, not for speed.
- Features stay in the tiles, so the layer has a key but no cards or list. Rule colours read tile properties by name, so name them in the tileset as the definition expects. A label template may name only one property, such as `{name}`.

## GeoJSON by bounding box for features

A `query` source is a GeoJSON endpoint that takes a box and a limit. The definition's URL must use `{west}`, `{south}`, `{east}` and `{north}`, in decimal degrees, and may use `{limit}`, which is `maxFeatures` plus one so the response shows whether more exist. `maxFeatures` is 1 to 5000, and `minzoom` keeps the layer from asking while the view is too wide for the features to mean anything.

This is the source that gives cards and a list from data too large to send whole, and the simplest server: a query, a limit and a JSON encoder, with no tileset and no image renderer. Send GeoJSON with the fields your `fields` map names.

- Honour the box and the limit. Put `{limit}` in the URL, so the server never builds a response bigger than `maxFeatures` plus one. Without `{limit}` the server decides how much to send, and the client draws no more than `maxFeatures` of it.
- A source you write yourself (a `LayerSource`) resolves `load` to `{ features, truncated? }`, and sets `truncated: true` when your server cut its answer at a limit and more exist, without sending the extra feature. The layer then says it shows the first features and to zoom in. `truncated` is ignored for a layer that is not a query layer.
- Send a unique, stable `id` for each feature, as a string: a number above 2^53 loses digits in JSON, so send it as text. The layer keeps your `id` as you send it, so a host can keep it in a `FeatureRef` across loads. The layer makes its own ids for a feature with no `id` (`~0`) and for a repeat of one (`~1~a`); each is `~` and a digit, so it is unique in one load but not the same in the next. An `id` that starts with `~` gains one more `~` (`~~x`), which is still stable.
- Return features in a stable order. When more than `maxFeatures` come back the client keeps the first ones, so an unstable order makes features appear and vanish between requests.
- When the response holds more than `maxFeatures`, the layer draws the first ones and says to zoom in. Features cost more as JSON than the same geometry costs in a tile, so choose `maxFeatures` by measuring a response, not by a fixed number.
- The layer asks again only when the view leaves the area last asked for (a window larger than the view, snapped to a grid) or zooms in far enough that a much smaller area would do. There is one request in flight per layer, so small pans send nothing.

A view across the antimeridian is asked for in two requests, one for each side of the line, because the box is kept within -180 to 180. Both carry the same limit and the layer keeps the first `maxFeatures` of the joined answers, so a view across the line can fetch up to twice the data of one that does not. A feature returned in both is kept once when its `id` and geometry are the same; a different feature that shares an `id` is kept under `~`, a number and `~` before its `id` (`~1~a`), so give each feature a unique `id`, which the layer keeps as you send it. If either request fails, the layer shows its error and no partial result, on purpose.

## One GeoJSON file for a small layer

A `feed` source is a URL to a whole GeoJSON file. It suits a small layer of any freshness, from country outlines to earthquakes and alerts, with `Cache-Control` setting how stale the data may be: the reference host's earthquake feed sends a `max-age` of a minute. Layers split from one file share a request. For a large file, send it compressed.

The page keeps every response, a query response as well as a feed, for at least the server's `max-age`, and never beyond the page. A feed definition may also set `cacheSeconds` (at most 3600), a minimum retention for a provider that sends no `max-age`; when both are present the longer applies. A query definition cannot set it.

### How much of a response is read

The reference host's source reads at most 4 MiB of a feed, query or detail response, counting bytes as they arrive, and refuses a larger one as `invalid`, so the layer shows its usual error and nothing is parsed. A `Content-Length` over the limit refuses the response before it is read. 4 MiB is about five times the largest response the reference site documents (the country outlines, about 840 KB decoded). The limit belongs to the source, not to a definition: a host that builds its own `FetchLayerSource` can set `maxResponseBytes`, and it then applies to every layer that source serves. A layer whose response is larger than a few MiB belongs in a `query` source or in tiles, because a response this size is still parsed in the page.

## Services that speak open standards

A team's own services often speak OGC API Features, WMS or WMTS. The existing layer kinds can request all three, with the definition written by hand: MapCairn never reads a service's capabilities document, so the host copies the layer name, style, format and tile matrix set out of it. The examples use invented hosts under `example.org`, and `packages/core/src/layers/openStandards.test.ts` validates each definition, builds the request it would send and compares it to the shape the standard defines.

Three limits hold for all three:

- **Coordinate systems.** The engine asks tile layers in Web Mercator (EPSG:3857) only, and a query layer asks in WGS 84 longitude and latitude. A service that can serve nothing but another system, such as a national grid, is not supported.
- **Cross-origin access.** The standards do not ask a server to send `Access-Control-Allow-Origin`, so check that the service does, on errors as well as answers.
- **Content Security Policy.** The host page must allow each origin: a tile service in `img-src` and `connect-src`, and a feature or identify service in `connect-src`. See the [Content Security Policy guide](content-security-policy.md).

### OGC API Features

An items resource that takes a `bbox` and a `limit` is a `query` source. The `f=json` in the URL below is a convention some servers use to pick the format, not part of the standard, so remove it if your service rejects unknown parameters.

```ts check
import type { FeedLayerDefinition, PointStyle } from "@mapcairn/sdk";

const parks: FeedLayerDefinition<PointStyle> = {
  id: "example-ogc-parks",
  name: "Parks",
  description: "Example parks from a feature service, asked for by view.",
  group: "Places",
  attribution: [{ text: "Example provider", href: "https://example.org/" }],
  controls: [],
  source: {
    kind: "query",
    url: "https://features.example.org/collections/parks/items?f=json&bbox={west},{south},{east},{north}&limit={limit}",
    decoder: "geojson",
    fields: { id: "id", title: "properties.name" },
    maxFeatures: 500,
    minzoom: 9,
  },
  style: { colour: { kind: "fixed", colour: "bluish-green", label: "Park" } },
  card: { title: "{title}", lines: [] },
  list: {
    secondary: "{title}",
    sorts: [{ id: "name", label: "Name", field: "title", direction: "asc" }],
  },
  emptyText: "No parks in view.",
};
```

For a view over Cape Town the request is `.../items?f=json&bbox=18.2,-34.1,18.7,-33.7&limit=501`. What the standard defines and what the query sends line up:

- `bbox` is `minimum longitude, minimum latitude, maximum longitude, maximum latitude` in CRS84, which is the order of `{west},{south},{east},{north}`. The query sends no `bbox-crs`, so the service's default applies.
- `limit` is `maxFeatures` plus one, so a service that honours it lets the layer tell that more exist.
- The answer is a GeoJSON feature collection. The decoder reads `features` and ignores `numberMatched`, `numberReturned` and `links`.

What does not work:

| Topic                          | What to know                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Paging                         | A `next` link is not followed. The layer keeps the first `maxFeatures` of one response and says to zoom in. A service that caps `limit` below `maxFeatures + 1` may send a shorter page, so the layer cannot tell that more exist, or may refuse the request (HTTP 400 for a `limit` above its maximum). Set `maxFeatures` at least one below the service's maximum `limit`. |
| The antimeridian and the poles | The box is kept within -180 to 180 and -85 to 85 degrees, so it never wraps the antimeridian, though the standard allows it to. A view across the line is asked for as two boxes instead.                                                                                                                                                                                    |
| Other coordinate systems       | Geometry in a `crs` other than CRS84 is not requested. A feature with any position beyond 180 or 90 degrees is skipped whole.                                                                                                                                                                                                                                                |
| Format                         | The request sets no `Accept` header, and the answer must be JSON. A service that answers HTML or another format by default and has no `f=json`-style parameter cannot be used without a proxy.                                                                                                                                                                               |

### WMS

A WMS draws a map image for a box, so it is a `tiles` source with `{bbox-epsg-3857}`, and its `GetFeatureInfo` is the layer's `identify` block.

```ts check
import type { IdentifiableLayerDefinition } from "@mapcairn/sdk";

const roads: IdentifiableLayerDefinition = {
  id: "example-wms-roads",
  name: "Roads",
  description: "Example road map drawn by a WMS, with the road at a tap.",
  group: "Places",
  attribution: [{ text: "Example provider", href: "https://example.org/" }],
  controls: [],
  source: {
    kind: "tiles",
    tiles: "https://maps.example.org/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=roads&STYLES=&FORMAT=image/png&TRANSPARENT=true&CRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX={bbox-epsg-3857}",
    tileSize: 256,
    maxzoom: 18,
  },
  identify: {
    url: "https://maps.example.org/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=roads&QUERY_LAYERS=roads&STYLES=&CRS=EPSG:3857&BBOX={bbox}&WIDTH={width}&HEIGHT={height}&I={x}&J={y}&INFO_FORMAT=application/json&FEATURE_COUNT=10",
    decoder: "geojson",
    fields: { id: "id", title: "properties.name" },
    card: { title: "{title}", lines: [] },
  },
};
```

The MapLibre adapter fills `{bbox-epsg-3857}` with `minx,miny,maxx,maxy` in metres for each tile, so every tile is one `GetMap` for a square picture of that box. `WIDTH` and `HEIGHT` must equal `tileSize`. For a tap, `{bbox}` is a small square of `2 × tolerance + 1` pixels centred on the tap, `{width}` and `{height}` are its size, and `{x}` and `{y}` are the tolerance, so `I` and `J` name the middle pixel. See [identify features on a raster layer](layer-definitions.md#identify-features-on-a-raster-layer) for the placeholders.

| Topic                     | What to know                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Versions                  | WMS 1.3.0 names the system `CRS` and the pixel `I` and `J`. WMS 1.1.1 names them `SRS`, `X` and `Y`, and both validate. In both, EPSG:3857 is easting first, so the box is in the order the engine writes it. An older service may advertise Web Mercator as EPSG:900913 or EPSG:3785: the SDK does not read the system's text, so a host can write the code its service lists, provided it is the same Web Mercator projection. |
| Coordinate systems        | Ask for EPSG:3857. WMS 1.3.0 puts latitude first for EPSG:4326, and the engine does not send a box in degrees, so a service that offers no EPSG:3857 is not supported.                                                                                                                                                                                                                                                           |
| Cost                      | A WMS draws each tile on demand, so size `tileSize` and a cache in front of the server to the traffic. A `tileSize` of 512 needs about a quarter as many requests as 256, with `WIDTH` and `HEIGHT` set to match.                                                                                                                                                                                                                |
| What a tap answers        | The answer must be JSON. Set `INFO_FORMAT` to a JSON or GeoJSON format the server offers. XML, GML, HTML and plain text, the usual defaults, are not read, so a server that offers none needs a small proxy that answers in JSON.                                                                                                                                                                                                |
| Coordinates in the answer | The decoder expects WGS 84 degrees. A server that answers in EPSG:3857 metres has its features dropped, because a feature with any position beyond 180 or 90 is skipped whole.                                                                                                                                                                                                                                                   |
| The encoded box           | `{bbox}` is written with its commas as `%2C`, which a server decodes as any query string. A server that does not decode it is not supported.                                                                                                                                                                                                                                                                                     |

### WMTS

A WMTS tile matrix set that is the XYZ grid is a `tiles` source, whichever form the service offers.

```ts check
import type { LayerDefinition } from "@mapcairn/sdk";

const imagery: LayerDefinition = {
  id: "example-wmts-imagery",
  name: "Imagery",
  description: "Example imagery from a WMTS tile service.",
  group: "Imagery",
  attribution: [{ text: "Example provider", href: "https://example.org/" }],
  controls: [],
  source: {
    kind: "tiles",
    tiles: "https://tiles.example.org/wmts/imagery/default/WebMercatorQuad/{z}/{y}/{x}.jpg",
    tileSize: 256,
    maxzoom: 19,
  },
};
```

This is the RESTful form. Its tile template ends `{TileMatrix}/{TileRow}/{TileCol}`, which is `{z}/{y}/{x}`: the row comes before the column. A service that offers only the key-value form uses the same three placeholders:

```text
https://tiles.example.org/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&LAYER=imagery&STYLE=default&TILEMATRIXSET=WebMercatorQuad&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg
```

What does not work:

| Topic                  | What to know                                                                                                                                                                                                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Other tile matrix sets | The engine asks for tile `z/x/y` of the Web Mercator grid, with the origin at the top left and row 0 at the top. That is the `WebMercatorQuad` set, also published as `GoogleMapsCompatible`. A grid in another system, with another origin or with a tile size that is not 256 or 512, is not supported. Set `tileSize` to the set's tile width. |
| Matrix names           | `{z}` is the level as a plain number. A matrix named with text before the number, such as `EPSG:3857:3`, works as `EPSG:3857:{z}`. A name with zero padding or any other pattern does not.                                                                                                                                                        |
| Limits                 | The service's tile limits per matrix are not read. Set `maxzoom` to the deepest matrix and `bounds` to the box the service holds.                                                                                                                                                                                                                 |
| Dimensions             | A fixed style or time is fixed text in the URL, and one a person chooses is a control whose id is a placeholder, as for any tile layer.                                                                                                                                                                                                           |

## A database table as a layer

A common host has a table of places in a database, each with an id, a name, some attributes and a geometry column, and a backend of its own in front of it. This section follows that table to a layer. It shows the HTTP contract and names no server framework or database.

### Choose the shape

Count the rows and look at their geometry first, as in [Choose the shape of the data](#choose-the-shape-of-the-data). Then:

- **Rows that are each something to tap, and few enough to show at once when zoomed in:** a `query` source, which this section walks through.
- **A table small enough to send whole:** a `feed`. The backend builds one GeoJSON file from the table and sends it with a `Cache-Control` that says how stale it may be.
- **Far more rows or geometry than a screen can hold:** vector tiles. A generator on your side has to turn the table into tiles and run again when the table changes, because MapCairn reads no table and builds no tiles. Reading tiles from a single archive file ([#192](https://github.com/MapCairn/mapcairn/issues/192)) and measuring and limiting the tiles a view asks for ([#194](https://github.com/MapCairn/mapcairn/issues/194)) are planned and do not exist yet.

### Return GeoJSON for a view

The layer sends the box it needs and a limit. For the definition below, a view over Cape Town is asked for like this:

```text
GET /sites?status=open&west=18.2&south=-34.1&east=18.7&north=-33.7&limit=1001 HTTP/1.1
Host: api.example.org
Origin: https://maps.example.org
```

The backend answers with a GeoJSON feature collection:

```text
HTTP/1.1 200 OK
Content-Type: application/geo+json
Cache-Control: max-age=60
Access-Control-Allow-Origin: *

{"type":"FeatureCollection","features":[{"type":"Feature","id":"s-1042","geometry":{"type":"Point","coordinates":[18.42,-33.92]},"properties":{"name":"Harbour depot","status":"open"}}]}
```

To build it, the backend:

1. Selects the rows whose geometry meets the box, using a spatial index on the geometry column so the cost follows the box and not the table.
2. Applies the control values in the URL (`status` here) as bound parameters of the query, after checking each against the values the definition offers. A person can call the endpoint with any text, so a parameter is never joined into the query text.
3. Orders the rows by a stable key, such as the primary key, and takes at most `limit` of them.
4. Writes each row as a feature: a unique `id`, a geometry in WGS 84 longitude then latitude (a table in another coordinate system is converted first, because the decoder skips a feature with a position beyond 180 or 90 degrees), and the attributes the `fields` map names under `properties`.

```ts check
import type { FeedLayerDefinition, PointStyle } from "@mapcairn/sdk";

const sites: FeedLayerDefinition<PointStyle> = {
  id: "example-sites",
  name: "Sites",
  description: "Example sites from a database table, asked for by view.",
  group: "Places",
  attribution: [{ text: "Example organisation", href: "https://example.org/" }],
  controls: [
    {
      id: "status",
      kind: "segmented",
      label: "Status",
      options: [
        { value: "open", label: "Open" },
        { value: "closed", label: "Closed" },
      ],
      default: "open",
    },
  ],
  source: {
    kind: "query",
    url: "https://api.example.org/sites?status={status}&west={west}&south={south}&east={east}&north={north}&limit={limit}",
    decoder: "geojson",
    fields: { id: "id", title: "properties.name", status: "properties.status" },
    maxFeatures: 1000,
    minzoom: 10,
  },
  style: { colour: { kind: "fixed", colour: "blue", label: "Site" } },
  card: { title: "{title}", lines: ["{status}"] },
  list: {
    secondary: "{status}",
    sorts: [{ id: "name", label: "Name", field: "title", direction: "asc" }],
  },
  emptyText: "No sites in view.",
};
```

`packages/core/src/layers/databaseTableGuide.test.ts` validates this definition with `validateLayerDefinition` and compares its request with the one above. A table of lines or polygons works the same way, with a style from [Style polygons and lines](layer-definitions.md#style-polygons-and-lines). A layer draws the one kind of geometry its style names and drops features of another kind, so keep one kind in a layer.

### Filtering

A control's value fills the URL, percent-encoded, so a filter a person can change, such as `status` above, is a column the backend filters on. That works today and is how to keep a layer inside its cap. The definition's own `filter` (`field` and `in`) is fixed and runs in the page on what the response holds, after the server has applied `limit`, so the rows it drops have already used up the limit: filter in the query instead. Filters that a person applies to features already loaded, multi-select and range controls, and a layer that waits for a filter before it loads are planned ([#62](https://github.com/MapCairn/mapcairn/issues/62)).

### A list for each person

The layer list is where a host decides what a person sees. `createRuntimeLayerCatalogue` takes a `load` function that you write, so it can call your own endpoint with the person's session, and the endpoint returns the definitions for that person ([A catalogue for each person](#a-catalogue-for-each-person)). Write the visibility rule once, as one function from the signed-in person to the layers they may see, and have that endpoint return its result.

A layer's data request is different: it carries no cookies, no referrer and no header of yours, so the data endpoint cannot tell who is asking. A layer left off a person's list is not offered to them, but it is not protected, because anyone who has the URL and can reach the server can request it. Two things follow:

- Serve through a layer endpoint only what anyone who can reach it may see, or put the endpoint where only the right people can reach it, such as an internal network.
- To show different rows to different groups, give each group its own layer with its own URL, for example `/sites/region-7`, and list it only to that group. This separates what is offered. It does not check who fetches it.

Credentials and headers on layer requests, for a host behind a login, come from the `requestInit` hook of your layer source, and `mountMap` takes one for the map's own requests ([Extending MapCairn](extending.md#serve-a-host-that-sits-behind-a-login)). The endpoint must still allow the request across origins, as that section says.

### Feature counts and large tables

A query layer draws at most 5000 features, and `validateLayerDefinition` refuses a `maxFeatures` outside 1 to 5000. When the response holds more than `maxFeatures`, the layer draws the first ones in your order and tells the person to zoom in. For a table with more rows than that:

- Set `minzoom` so the layer asks only when a view is small enough for its rows to fit.
- Offer a control that filters in the query, as above, so a person can narrow the table before the cap is reached.
- Keep the order stable, as in step 3, so the same rows are drawn each time.
- Choose `maxFeatures` by measuring a real response, not by the cap. A response over the source's read limit is refused ([How much of a response is read](#how-much-of-a-response-is-read)).
- For a table that stays too large in every view, serve tiles from a generator, as above.

### Showing a recent edit

A person sees a changed row when the layer asks again. The page keeps a response for at least the `max-age` you send, so a short `max-age` shows an edit sooner and costs more requests. After a write the host's page can call `refreshLayer(id)`, which asks the source again and revalidates the browser's own copy ([Showing a change to one layer](#showing-a-change-to-one-layer)). It is tagged `@beta`.

### CORS and caching for the endpoint

Send `Access-Control-Allow-Origin` on every answer, errors included, as in [What the server should do](#what-the-server-should-do). The app sends no cookies, so `*` is enough. Send `Cache-Control` with the `max-age` you can accept for stale rows and, where the table is large, compress the body.

### What to check

- The table has a spatial index on the geometry column, and the box query is fast at the widest view the layer allows.
- The endpoint is `https`, allows the page's origin and sends the same headers on an error.
- Coordinates are WGS 84 longitude then latitude, and each feature has a unique `id`.
- The limit and each control value are bound parameters and checked, never joined into the query text.
- The response is stable in order and never holds more than `limit` features.
- The data behind each layer URL is safe for anyone who can reach it, as in [A list for each person](#a-list-for-each-person).
- The host validates its definitions with `validateLayerDefinition` and its Content Security Policy lists the endpoint's origin ([What the tests cover](#what-the-tests-cover)).

## What the server should do

- Use `https`. Validation refuses any other origin.
- Allow cross-origin requests. A feed, a query, a vector tile and a raster tile are all fetched by the browser, so every source needs `Access-Control-Allow-Origin`. The app sends no cookies.
- Put a version in a URL when its data changes. A changed definition with a new URL makes the browser ask again, and there is no separate way to invalidate tiles.
- Send the response compressed and cacheable. `Cache-Control` with an `ETag` lets a browser revalidate a feed cheaply, though a revalidation is still a request. The browser's own cache reuses a response within its `max-age` without asking the server at all.
- Credit the provider and say what the browser requests in your attributions and privacy pages, as the reference host does in `ATTRIBUTIONS.md` and `PRIVACY.md`.

## A catalogue for each person

Definitions are plain data, and the SDK never fetches a catalogue itself. The reference host collects its definitions at build time from `packages/web/src/layers/definitions`, validates them at start-up and hands the catalogue to the interface as `Services.layers`. A host that serves its own layers builds a catalogue from its own definitions with `createStaticLayerCatalogue` and passes it there. The list is fixed when the app starts and is the same for everyone, and an invalid definition fails start-up.

A host that needs a different list for each person, or one it changes without a deploy, uses `createRuntimeLayerCatalogue` from `@mapcairn/core`. The host writes the `load` function that fetches its own endpoint, so the SDK still fetches nothing. The endpoint returns a JSON array of definitions:

- Each entry is validated on its own (`partitionDefinitions`), so one bad definition costs its own layer and never the rest, and the host can log what was skipped through `onSkipped`.
- `load` should reject when the request fails, and not resolve with an empty list. For an error answer, reject with a `ServiceError` whose kind `failureKindForStatus(response.status)` gives, so a session that has expired is `unauthorised` in the catalogue's `state.reason`; anything else counts as `network`. The catalogue calls it on its first subscription and again only when the host calls `refresh()`. The interface never refreshes by itself.

### What a runtime catalogue does with the address

A layer named in the address waits for the first list and stays in the address meanwhile, and is turned on when the list has it, with its control values checked against its definition. A layer the list does not have (missing, or not offered to that person) is dropped for good and, when the catalogue was still loading as the page opened, the interface announces it once ("1 layer in the link is not available."). An address carries at most 20 layers: a hand-edited one with more keeps the first 20, and the rest are counted in that same message, for example "3 layers in the link are not available.". A layer that arrives after the page has opened has its controls' defaults.

### What a refresh does

An enabled layer that a refresh no longer lists is turned off, its request is aborted and the interface announces it. A layer whose definition changed keeps the control values that are still valid, and is drawn again, so a changed style, heatmap setting, zoom limit or tile size shows. A feed layer is requested again only when its URL changes, so put a version in the URL when its data changes, or call `refreshLayer` (below). A change to how features are decoded (the decoder, the field map or the filter) also needs a new URL or a retry, and a load already under way finishes with the old definition's decoder. A refresh that lists a definition unchanged draws nothing.

### Showing a change to one layer

A page that changed what a layer shows, such as one that draws a layer on its server and has just saved an edit, calls `refreshLayer(id)` on the handle or the element instead of changing the layer's URL. It is tagged `@beta`.

- A feed or query layer that is on asks its source again, with `fresh` set on the request, and keeps what it shows until the answer comes. `FetchLayerSource` skips its shared cache for that request and asks the browser to revalidate its own copy (`cache: "no-cache"`). A source of your own should read `fresh` the same way if it keeps a copy: answer from the provider, not from what it holds. A source that keeps none needs nothing.
- A tile layer, a vector tile layer or a heatmap of vector tiles that is on has its tiles requested again, with the browser asked to revalidate each one. The tile URL does not change, so your server needs no version in it.
- Only that layer's requests are sent. A feed or query layer that is off loads fresh when it is turned on, and a tile layer that is off has its tiles revalidated when it is turned on. An id the map does not offer, a call before the map has drawn and a call after `destroy()` do nothing, and an `id` that is not text is a `MapCairnError` (a `mapcairn-error` on the element).

### What a person sees

The Layers section says "Loading layers" while the first list loads. A failed load shows "Layers could not be loaded." with a Try again button. A list with no layers shows "No layers are available.", except for a host whose catalogue was ready and empty from the start, which has no Layers section. Layers the catalogue left out show as "1 layer could not be shown" or "3 layers could not be shown". A refresh that fails keeps the last list and shows "Layers could not be updated. Showing the last list." with Try again. Each change is announced once, as one message, in this order: the layers turned off, the layers in the address that are not available, the skipped count, then "Layers updated: 1 added, 1 removed." (a part that is zero is left out, and the first list is not an update). "Loading layers" is announced only while a layer named in the address is waiting. A failed load or a failed refresh is its own assertive message. The reference site shows none of this, because its static catalogue is ready on the first render.

`<mapcairn-map>` draws no line above the layers, so nothing in the map says the data is open or public. A host behind a login says what its layers are in its own page.

## What the tests cover

The loop test in `packages/web/src/layers/layers.test.ts` checks the reference host's own definitions: the schema, the production Content Security Policy, `ATTRIBUTIONS.md` and a recorded fixture. It does not see a host's definitions, so validate them in the host with `validateLayerDefinition` and `assertValidDefinitions`, both exported from `@mapcairn/core`, and test its own fixtures. The policy check is the host's own too: a host needs a test that its policy lists the origins its definitions request.
