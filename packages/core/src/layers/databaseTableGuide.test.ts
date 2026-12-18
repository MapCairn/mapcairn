// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  createDecoderRegistry,
  createFormatterRegistry,
  type FeedLayerDefinition,
  feedUrl,
  type PointStyle,
  queryWindow,
  validateLayerDefinition,
} from "../index";

/**
 * The worked layer definition in the "A database table as a layer" section of
 * `sites/docs/docs/guides/serving-layers.md`, validated by the real validator,
 * with the request it makes compared to what the section quotes.
 */

const GUIDE = readFileSync(
  path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../../../sites/docs/docs/guides/serving-layers.md",
  ),
  "utf8",
);

const options = {
  decoders: createDecoderRegistry(),
  urlPlaceholders: ["z", "x", "y"],
  formatters: createFormatterRegistry(),
};
const NOW = Date.UTC(2026, 0, 1);

const SITES_URL =
  "https://api.example.org/sites?status={status}&west={west}&south={south}&east={east}&north={north}&limit={limit}";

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
    url: SITES_URL,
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

describe("the database table definition in the serving guide", () => {
  it("passes the real validator", () => {
    expect(validateLayerDefinition(sites, options)).toEqual([]);
  });

  it("is refused when it asks for more than 5000 features", () => {
    const tooMany = {
      ...sites,
      source: { ...sites.source, maxFeatures: 5001 },
    };
    expect(validateLayerDefinition(tooMany, options)).toContain(
      "source.maxFeatures: must be a whole number from 1 to 5000",
    );
  });

  it("is refused when its URL leaves out part of the box", () => {
    const noNorth = {
      ...sites,
      source: { ...sites.source, url: SITES_URL.replace("&north={north}", "") },
    };
    expect(validateLayerDefinition(noNorth, options)).toContain(
      "source.url: a query URL must use {north}",
    );
  });

  it("asks for one more than it draws, with the control value filled in", () => {
    const view = { west: 18.3, south: -34.0, east: 18.6, north: -33.8 };
    const request = new URL(
      feedUrl(sites, { status: "open" }, NOW, queryWindow(view)),
    );
    expect(request.searchParams.get("limit")).toBe("1001");
    expect(request.searchParams.get("status")).toBe("open");
    expect(
      ["west", "south", "east", "north"].map((edge) =>
        Number(request.searchParams.get(edge)),
      ),
    ).toEqual([18.2, -34.1, 18.7, -33.7]);
  });

  it("is the one the guide shows", () => {
    expect(GUIDE).toContain(SITES_URL);
    for (const line of [
      "GET /sites?status=open&west=18.2&south=-34.1&east=18.7&north=-33.7&limit=1001 HTTP/1.1",
      "maxFeatures: 1000,",
      "minzoom: 10,",
      'fields: { id: "id", title: "properties.name", status: "properties.status" },',
    ]) {
      expect(GUIDE).toContain(line);
    }
  });
});
