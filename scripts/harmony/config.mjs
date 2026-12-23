// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Configuration for the harmony scanner (`pnpm run lint:harmony`).
 *
 * Two lists decide what the scanner skips, and each has one home:
 *
 * - `EXEMPT_SURFACES` below: files that legitimately hold raw values.
 * - `allowlist.mjs`: one-off, justified exceptions, each with a reason.
 *
 * Exempt surfaces are the ones documented in DESIGN.md: the tokens file, the
 * engine style file, committed basemap assets and map style definitions, tests
 * and fixtures, and build output. The inline script in `packages/web/src/app/themeBootstrap.ts`
 * is a string, so it needs no exemption: no rule here reads inside a string
 * except for colour and selector patterns, and the markup of a Lit template.
 */

/**
 * Files that hold raw values on purpose. Matched against the repository
 * relative path with forward slashes.
 * @type {ReadonlyArray<{ pattern: RegExp, reason: string }>}
 */
export const EXEMPT_SURFACES = [
  {
    pattern: /^packages\/theme\/src\/tokens\.css\.ts$/,
    reason: "The tokens file is where raw token values are declared.",
  },
  {
    pattern: /^packages\/theme\/src\/tokenValues\.ts$/,
    reason: "Token values (colours, scales, z-index numbers) live here.",
  },
  {
    pattern: /^packages\/theme\/src\/contrast(\.test)?\.ts$/,
    reason: "Contrast maths and its tests work on raw colour values.",
  },
  {
    pattern: /^packages\/adapter-maplibre\/src\/styles\.css\.ts$/,
    reason:
      "The engine style file restyles MapLibre, which needs engine selectors and raw z-index values.",
  },
  {
    pattern: /^packages\/core\/src\/basemaps\//,
    reason:
      "Basemap definitions are data: committed basemap assets and map style definitions carry their own colours and fonts.",
  },
];

/**
 * Files the scanner never reads: tests, fixtures, test support and tooling.
 * @param {string} file Repository relative path with forward slashes.
 * @returns {boolean}
 */
export function isTestOrToolingFile(file) {
  const base = file.slice(file.lastIndexOf("/") + 1);
  return (
    /\.(test|spec)\.(ts|tsx)$/.test(base) ||
    /(^|\/)(e2e|lint-fixtures|__snapshots__)\//.test(file) ||
    /test(harness|host|engine|utils|fixtures|seam)/i.test(base) ||
    base === "vitest.setup.ts" ||
    base.endsWith(".d.ts")
  );
}

/**
 * Components that may use `position: absolute` or `fixed`. Everything else
 * lays out in flow, inside a chrome slot. Add a path here only for a new
 * kind of floating surface, and say which kind in the comment.
 * @type {ReadonlyArray<{ prefix: string, kind: string }>}
 */
export const POSITIONED_COMPONENTS = [
  { prefix: "packages/map/src/chrome/MapChrome/", kind: "chrome" },
  { prefix: "packages/map/src/chrome/EndStack/", kind: "chrome slot" },
  { prefix: "packages/map/src/chrome/Sheet/", kind: "Sheet" },
  {
    prefix: "packages/map/src/chrome/Attribution/",
    kind: "Attribution popover",
  },
  {
    prefix: "packages/map/src/palette/",
    kind: "command palette dialog (top layer, fixed over the map element)",
  },
  {
    prefix: "packages/map/src/tools/SearchPill/SearchPill.css",
    kind: "search results panel (in the sheet layout only, it hangs from the pill over the map)",
  },
  { prefix: "packages/map/src/ui/VisuallyHidden/", kind: "VisuallyHidden" },
  {
    prefix: "packages/web/src/parts/VisuallyHidden/",
    kind: "the host's VisuallyHidden",
  },
  { prefix: "packages/web/src/parts/SkipLink/", kind: "the host's SkipLink" },
  {
    prefix: "packages/web/src/product/ProductPage.css.ts",
    kind: "the header's menu popover (top layer, fixed under the header)",
  },
  {
    prefix: "packages/map/src/host/mapRegion.css",
    kind: "engine host (map region)",
  },
  { prefix: "packages/map/src/host/overlays/", kind: "map overlay components" },
];

/** Directories that may create live regions (`aria-live`, `role="status"`, `role="alert"`). */
export const LIVE_REGION_DIRS = [
  "packages/map/src/ui/LiveRegion/",
  "packages/map/src/ui/StatusMessage/",
  "packages/web/src/parts/LiveRegions/",
];

/** Directories that may construct adapters and call `createServices`. */
export const ADAPTER_WIRING_DIRS = [
  "packages/adapter-maplibre/src/",
  "packages/map/src/browserServices/",
  "packages/web/src/adapters/",
  "packages/web/src/composition/",
  // The browser bundle's own composition root.
  "packages/sdk/src/browser/services.ts",
];

/** Weights in the type scale. */
export const ALLOWED_FONT_WEIGHTS = new Set(["400", "600"]);

/** Smallest font size that is allowed, in CSS pixels. */
export const MIN_FONT_SIZE_PX = 13;

/** Border and outline widths that may be written as literals. */
export const ALLOWED_LINE_WIDTHS_PX = new Set([0, 1, 2]);
