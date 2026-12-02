// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * The pure parts of the consumer check's framework legs (`frameworkCheck.mjs`):
 * an app on one framework (`examples/<framework>`), built from the packed
 * tarballs with the framework's own toolchain and drawn in Chromium by
 * `frameworkRun.mjs`. Kept apart so unit tests can cover them without an
 * install or a browser.
 *
 * Adding a framework is one row in {@link FRAMEWORKS}, one in
 * {@link FRAMEWORK_CLAIM} and an `examples/<name>` folder that follows the page
 * contract in `examples/vue/README.md`; the driver and the check are shared.
 */

/** The only SDK package a framework app lists: the umbrella, with the element in its browser build. */
export const FRAMEWORK_PACKAGE = "@mapcairn/sdk";

/** The id of the layer every framework page offers, and the check turns on. */
export const FRAMEWORK_LAYER_ID = "example-cairns";

/** The zoom the page's button asks for, which the event must report back. */
export const FRAMEWORK_ZOOM = 5;

/**
 * @typedef {object} Framework
 * @property {string} name Short name, also the folder under `examples`.
 * @property {string} folder The example's folder from the repository root.
 * @property {string} package The framework's own package, whose installed version the report names.
 * @property {string} bin The framework's build program, as a path inside `node_modules`.
 * @property {string[]} args Its arguments for a production build.
 * @property {string} output The folder the build writes the page to, from the app's root.
 */

/**
 * The frameworks the check builds and draws. Each is built with its own
 * toolchain's normal command, not one of ours.
 *
 * @type {Framework[]}
 */
export const FRAMEWORKS = [
  {
    name: "vue",
    folder: "examples/vue",
    package: "vue",
    bin: "vite/bin/vite.js",
    args: ["build"],
    output: "dist",
  },
];

/**
 * @typedef {object} ClaimEntry
 * @property {string} name The framework, as the documents name it.
 * @property {string} [leg] The function of `consumerCheck.mjs` that draws it, for one the check covers with an older leg.
 * @property {string} [example] The `examples` folder in {@link FRAMEWORKS} that covers it.
 * @property {boolean} [pending] Set while the example is planned and not yet in {@link FRAMEWORKS}.
 */

/**
 * Where the check for each framework the project names lives, so the claim
 * "tested with React, Vue, Angular, Svelte and plain JavaScript" can be read
 * against the code. A test fails when an entry points at nothing, or is marked
 * `pending` after its example was added, or the other way round. The documents
 * make the claim only when no entry is pending.
 *
 * @type {ClaimEntry[]}
 */
export const FRAMEWORK_CLAIM = [
  { name: "JavaScript", leg: "checkBrowserBundle" },
  { name: "React", leg: "checkQuickstart" },
  { name: "Vue", example: "examples/vue" },
  { name: "Svelte", example: "examples/svelte", pending: true },
  { name: "Angular", example: "examples/angular", pending: true },
];

/**
 * The locked version of a package: the one the example holds in its own
 * folder (a framework may need a version of its own), else the root's.
 *
 * @param {{ packages?: Record<string, { version?: string }> }} lock The parsed root lockfile.
 * @param {string} folder The example's folder from the repository root.
 * @param {string} name The package name.
 * @returns {string}
 * @throws When the lockfile has no version of the package.
 */
function lockedVersion(lock, folder, name) {
  const version = (
    lock.packages?.[`${folder}/node_modules/${name}`] ??
    lock.packages?.[`node_modules/${name}`]
  )?.version;
  if (typeof version !== "string") {
    throw new Error(`The root lockfile has no version of ${name}.`);
  }
  return version;
}

/**
 * The packages an app has to install for the umbrella: its required peers, the
 * ones npm installs, but not an optional one or one of the SDK's own packages
 * (the tarballs cover those).
 *
 * @param {Record<string, any>} umbrella The umbrella's parsed `package.json`.
 * @returns {string[]}
 */
function requiredPeers(umbrella) {
  const optional = umbrella.peerDependenciesMeta ?? {};
  return Object.keys(umbrella.peerDependencies ?? {}).filter(
    (name) => !name.startsWith("@mapcairn/") && !optional[name]?.optional,
  );
}

/**
 * The throwaway app's `package.json`: the example's own manifest with the
 * umbrella from its tarball, and every packed package overridden, so the
 * umbrella's own dependencies take the tarballs too. Each package the app lists
 * (the example's own and the umbrella's required peers, whatever they are) is
 * pinned to the version the root lockfile holds, which this repository has
 * already installed under the minimum release age and tested, so a new release
 * of one of them cannot fail the check unseen. A dependency of one of those
 * packages is resolved by npm as in any app. Its scripts are dropped.
 *
 * @param {{ example: Record<string, any>, folder: string, tarballs: Record<string, string>, lock: { packages?: Record<string, { version?: string }> }, umbrella: Record<string, any> }} input
 *   `example` is the parsed `package.json` of the example and `folder` its
 *   folder from the repository root; `tarballs` maps a folder name such as
 *   `core` to its file in `../tarballs`; `lock` is the parsed root lockfile;
 *   `umbrella` is the parsed `package.json` of `@mapcairn/sdk`, which says what
 *   it needs as peers.
 * @returns {Record<string, any>}
 * @throws When the example lists an SDK package other than the umbrella, the umbrella has no tarball, or a package is not in the lockfile.
 */
export function frameworkManifest({
  example,
  folder,
  tarballs,
  lock,
  umbrella: umbrellaManifest,
}) {
  const file = (/** @type {string} */ name) =>
    `file:../tarballs/${tarballs[name]}`;
  const locked = (
    /** @type {Record<string, string> | undefined} */ dependencies,
  ) =>
    Object.fromEntries(
      Object.keys(dependencies ?? {})
        .filter((name) => !name.startsWith("@mapcairn/"))
        .map((name) => [name, lockedVersion(lock, folder, name)]),
    );
  const listed = Object.keys(example.dependencies ?? {}).filter((name) =>
    name.startsWith("@mapcairn/"),
  );
  if (listed.length !== 1 || listed[0] !== FRAMEWORK_PACKAGE) {
    throw new Error(
      `A framework example lists only ${FRAMEWORK_PACKAGE} from the SDK, and this one lists ${listed.join(", ") || "none"}.`,
    );
  }
  const umbrella = FRAMEWORK_PACKAGE.slice("@mapcairn/".length);
  if (tarballs[umbrella] === undefined) {
    throw new Error(
      `There is no tarball for ${umbrella}, so the app cannot list it.`,
    );
  }
  return {
    name: "mapcairn-throwaway-consumer",
    version: "0.0.0",
    private: true,
    type: "module",
    dependencies: {
      [FRAMEWORK_PACKAGE]: file(umbrella),
      ...locked(example.dependencies),
      ...Object.fromEntries(
        requiredPeers(umbrellaManifest).map((name) => [
          name,
          lockedVersion(lock, folder, name),
        ]),
      ),
    },
    devDependencies: locked(example.devDependencies),
    overrides: Object.fromEntries(
      Object.keys(tarballs).map((name) => [`@mapcairn/${name}`, file(name)]),
    ),
  };
}

/** Files of an example that the throwaway app does not take. */
const APP_EXCLUDED = [
  /^node_modules(?:\/|$)/,
  /^dist(?:\/|$)/,
  /^package(?:-lock)?\.json$/,
  /\.md$/,
];

/**
 * Whether a file of an example belongs in the throwaway app: its page and
 * sources, but not its manifest (the check writes one), its lockfile, its
 * build output or its README.
 *
 * @param {string} file Path from the example's folder, with forward slashes.
 * @returns {boolean}
 */
export function isFrameworkAppFile(file) {
  return !APP_EXCLUDED.some((pattern) => pattern.test(file));
}

/**
 * @typedef {object} PageReport
 * @property {boolean} defined Whether `mapcairn-map` was a defined custom element.
 * @property {boolean} basemapsAreAnArray Whether the element's `basemaps` property is an array.
 * @property {boolean} basemapsAreAnAttribute Whether the element has a `basemaps` attribute, which means the framework gave the object as text.
 * @property {boolean} layersAreAnArray Whether the element's `layers` property is an array.
 * @property {boolean} layersAreAnAttribute Whether the element has a `layers` attribute.
 * @property {string} reportedZoom What the page's own listener for `mapcairn-view-change` showed.
 * @property {number | null} elementZoom The zoom of the element's `view`.
 * @property {{ id: string, enabled: boolean } | null} layer The layer as `layersState` lists it.
 * @property {string[]} errors The `detail` reason of each `mapcairn-error` the element sent.
 */

/**
 * What a framework page got wrong, from what the driver read back from it:
 * the element must be defined before the page mounts, an object given by the
 * framework's binding must arrive as an object, the zoom a button set through
 * a binding must move the map and come back through the event, and the layer
 * the page turned on must be on.
 *
 * @param {PageReport} report
 * @returns {string[]} One line for each problem; none when the page did all of it.
 */
export function pageProblems(report) {
  const problems = [];
  if (!report.defined) {
    problems.push(
      "mapcairn-map is not a defined custom element: the page mounted before it loaded the element",
    );
  }
  for (const [name, isArray, isAttribute] of [
    ["basemaps", report.basemapsAreAnArray, report.basemapsAreAnAttribute],
    ["layers", report.layersAreAnArray, report.layersAreAnAttribute],
  ]) {
    if (!isArray || isAttribute) {
      problems.push(
        `the framework bound ${name} as text and not as a property of the element`,
      );
    }
  }
  if (report.reportedZoom !== String(FRAMEWORK_ZOOM)) {
    problems.push(
      `the page's listener for mapcairn-view-change showed "${report.reportedZoom}", not ${FRAMEWORK_ZOOM}`,
    );
  }
  if (
    report.elementZoom === null ||
    Math.round(report.elementZoom) !== FRAMEWORK_ZOOM
  ) {
    problems.push(
      `binding the zoom attribute to ${FRAMEWORK_ZOOM} did not move the map (its view is at ${report.elementZoom})`,
    );
  }
  if (report.layer === null) {
    problems.push(`layersState does not list ${FRAMEWORK_LAYER_ID}`);
  } else if (!report.layer.enabled) {
    problems.push(
      `${FRAMEWORK_LAYER_ID} is off after the page called setLayerEnabled`,
    );
  }
  for (const reason of report.errors) {
    problems.push(`the element sent mapcairn-error: ${reason}`);
  }
  return problems;
}
