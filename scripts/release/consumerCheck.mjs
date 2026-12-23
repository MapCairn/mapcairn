// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Proves the packed tarballs work for an app outside this repository: they
 * install, a plain Vite build resolves them and their stylesheets with no
 * vanilla-extract plugin, TypeScript resolves their types under `bundler`,
 * `node16` and `nodenext`, and the map chrome renders on a server. It does so
 * for an app that lists the packages the umbrella re-exports, and again
 * for an app that lists only the umbrella (`@mapcairn/sdk`), with its
 * declaration-merging case and a strict pnpm install, and for an app that
 * lists the umbrella and some of the others at one version, which must render
 * with one copy of each. The umbrella app also proves that the umbrella's root
 * holds no map engine (its client, server and Worker builds never reach
 * `maplibre-gl` or the adapter), and that its `adapter-maplibre` subpath does.
 * A headless app lists only `core`, `theme` and `adapter-maplibre`, takes
 * `examples/headless` as its source, and must install with no React and no
 * interface package, and build (`checkHeadless`); it runs against published
 * packages too. `map` and the adapter take `core` and `theme` as exact peers:
 * the umbrella app must hold one copy of each with no
 * peer message, and an app that lists `core` at another version beside the
 * adapter must be refused with ERESOLVE (`checkPeers`).
 *
 *   npm run consumer:check
 *
 * With `{ published: <version> }` (`verifyPublished.mjs`) it installs that
 * version of the packages from the registry instead, exempting only the SDK
 * packages from the minimum release age, and audits the signatures.
 *
 * Everything happens in a temporary folder outside the repository, which is
 * removed at the end. It installs from the registry, so it needs a network;
 * a three-day minimum age, as an adopter may set, is written there, and
 * the versions of third-party tools come from the root lockfile, which this
 * repository has already installed and tested.
 *
 * On a Release pull request it also upgrades (`checkUpgrade`): the latest
 * published release is installed into an app written for it, the packed
 * tarballs are installed over it, and the app must still type-check, build and
 * draw a map, or the notes of the version being released must name what it
 * needed. `--upgrade-from <version>` runs it from another version, and on a
 * branch whose version is not newer.
 *
 * The umbrella app also draws a real map in a browser (`checkRealMap`), and so
 * do the quickstart leg (`checkQuickstart`), the interface chunk leg
 * (`checkInterfaceChunk`) and the browser bundle's
 * (`checkBrowserBundle`). They
 * start the repository's Playwright Chromium and a static server on 127.0.0.1,
 * and the bundle's also a Vite development server; each runs in a child process that stops what it started. The other legs start
 * none: the page is rendered by calling the built render function in Node.
 */
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isEntryPoint } from "../entryPoint.mjs";
import { LOCKFILE, lockedVersions } from "../lockfile.mjs";
import {
  SDK_PACKAGES,
  SUBPATH_ONLY_PACKAGES,
  UMBRELLA_PACKAGE,
} from "../sdkPackages.mjs";
import { BROWSER_STYLE_URL } from "./browserLeg.mjs";
import {
  bundleLoadSizes,
  ENGINE_BUILD,
  FIRST_LOAD_BUILD,
} from "./bundleLeg.mjs";
import { extractNotes } from "./changelog.mjs";
import { chunkPlan } from "./chunkLeg.mjs";
import {
  BROWSER_TIMEOUT,
  browserLegPlan,
  bunSettings,
  bunSkipped,
  bunVersionProblem,
  chromiumExecutable,
  corepackCliPath,
  engineAvailable,
  INSTALL_TIMEOUT,
  miniflareAvailable,
  npmSettings,
  PNPM_MINIMUM_RELEASE_AGE,
  playwrightAvailable,
  publishedLegSkip,
  WORKERD_TIMEOUT,
  webkitLegPlan,
  workerdSkipped,
  yarnManifest,
  yarnSettings,
  yarnSkipped,
} from "./consumerLegs.mjs";
import {
  entrySource,
  installedEntryPoints,
  nodeImportProblems,
  webpackBuildScript,
} from "./entryPoints.mjs";
import {
  headlessInstallProblems,
  headlessManifest,
  isHeadlessAppFile,
} from "./headlessLeg.mjs";
import {
  isolatedEnvironment,
  REGISTRY_FLAG,
  REMOVE_OPTIONS,
  runNpm,
} from "./npm.mjs";
import { findTarballs, packTarballs, readTarballFile } from "./packCheck.mjs";
import {
  installedVersionProblems,
  mismatchManifest,
  otherCoreManifest,
  ownPackageCopies,
  peerMismatchProblems,
  sharedCopyProblems,
} from "./peersLeg.mjs";
import { readmeQuickstart } from "./quickstartLeg.mjs";
import {
  fixtureAtTag,
  latestPublished,
  migrationNotes,
  runStep,
  strandedPackages,
  upgradeFromArgument,
  upgradePlan,
  upgradeProblems,
} from "./upgradeLeg.mjs";
import { SDK_NAMES } from "./workspaces.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
/** Output a child may print before it is cut off, in bytes. */
const MAX_OUTPUT = 64 * 1024 * 1024;
const FIXTURE = path.join(REPO, "scripts", "release", "consumer");

/** The folder of the files the app that mixes the umbrella with direct dependencies adds. */
const MIXED_FIXTURE = path.join(REPO, "scripts", "release", "consumer-mixed");

/** The folder of the example the headless app is built from. */
const HEADLESS_EXAMPLE = path.join(REPO, "examples", "headless");

/** The folder of the page that draws a real map in a browser, which the umbrella app builds. */
const BROWSER_FIXTURE = path.join(
  REPO,
  "scripts",
  "release",
  "consumer-browser",
);

/** What the fixture needs from the registry besides the SDK tarballs. */
export const LOCKED_TOOLS = [
  "react",
  "react-dom",
  "vite",
  "typescript",
  // The entry point leg builds every public entry point with it.
  "webpack",
  "@types/react",
  "@types/react-dom",
  // The adapter's required peer. A strict pnpm install refuses an app that
  // lacks it, whether or not the app imports the adapter.
  "maplibre-gl",
];

/**
 * How TypeScript is told to resolve the packages, one run each. `bundler` is
 * what Vite uses; the other two are what a Node-targeted project uses.
 */
export const TYPE_CHECKS = [
  {
    name: "bundler",
    flags: ["--module", "esnext", "--moduleResolution", "bundler"],
  },
  {
    name: "node16",
    flags: ["--module", "node16", "--moduleResolution", "node16"],
  },
  {
    name: "nodenext",
    flags: ["--module", "nodenext", "--moduleResolution", "nodenext"],
  },
];

/**
 * What the server-rendered skeleton must hold: its own marker, the search
 * pill, and the end stack's controls. Each is a name and a pattern.
 */
export const LANDMARKS = [
  { name: "the skeleton", pattern: /data-testid="chrome-skeleton"/ },
  { name: "the search pill", pattern: /data-skeleton="search"/ },
  { name: "the map controls", pattern: /data-skeleton="controls"/ },
  { name: "the zoom in button", pattern: /aria-label="Zoom in"/ },
];

/** Milliseconds in a second, for the time a leg reports. */
const MILLISECONDS = 1000;

/** The characters of a page a failure message shows. */
const EXCERPT = 1500;

/**
 * The locked version of each tool the apps pin, from the root lockfile. It
 * needs no installed dependency, because the release workflow's `check` job
 * runs this in a checkout with nothing installed.
 *
 * @param {string} root The repository root.
 * @returns {Record<string, string>}
 */
export function lockedToolVersions(root) {
  return lockedVersions(
    readFileSync(path.join(root, LOCKFILE), "utf8"),
    LOCKED_TOOLS,
  );
}

/**
 * The consumer's `package.json`: the tarballs and the locked tools, and an
 * `overrides` entry for each SDK package, so a package that depends on
 * another one (none is on the registry yet) takes the tarball.
 *
 * @param {{ tarballs: Record<string, string>, versions: Record<string, string>, direct?: string[] }} input
 *   `tarballs` maps `core` to the tarball's file name in `../tarballs`.
 *   `direct` names the packages the app lists as dependencies, by folder name;
 *   without it every package with a tarball is listed. Every package is
 *   overridden either way.
 * @returns {Record<string, any>}
 */
export function consumerManifest({ tarballs, versions, direct }) {
  /** @type {Record<string, string>} */
  const sdk = {};
  for (const [name, file] of Object.entries(tarballs)) {
    sdk[`@mapcairn/${name}`] = `file:../tarballs/${file}`;
  }
  for (const name of direct ?? []) {
    if (!(`@mapcairn/${name}` in sdk)) {
      throw new Error(
        `There is no tarball for ${name}, so the app cannot list it.`,
      );
    }
  }
  const listed = Object.fromEntries(
    Object.entries(sdk).filter(
      ([name]) =>
        direct === undefined ||
        direct.includes(name.slice("@mapcairn/".length)),
    ),
  );
  const { typescript, vite, webpack, ...runtime } = versions;
  const types = Object.fromEntries(
    Object.entries(runtime).filter(([name]) => name.startsWith("@types/")),
  );
  const dependencies = Object.fromEntries(
    Object.entries(runtime).filter(([name]) => !name.startsWith("@types/")),
  );
  return {
    name: "mapcairn-throwaway-consumer",
    version: "0.0.0",
    private: true,
    type: "module",
    dependencies: { ...listed, ...dependencies },
    devDependencies: { ...types, typescript, vite, webpack },
    overrides: sdk,
  };
}

/**
 * npm's options that exempt the five SDK packages, and nothing else, from the
 * repository's minimum release age, so a version published a moment ago can be
 * installed to check it. Third-party packages keep the rule.
 */
export const RELEASE_AGE_EXCLUSIONS = SDK_NAMES.map(
  (name) => `--min-release-age-exclude=${name}`,
);

/**
 * The npm options for an install: when a published version is installed, the
 * registry is named (no configuration can point npm elsewhere) and the minimum
 * release age is lifted for the SDK packages only, so every other install
 * keeps the repository's rule.
 *
 * @param {{ published: string | null, extra?: string[] }} input `extra` are options that apply either way.
 * @returns {string[]}
 */
export function installFlags({ published, extra = [] }) {
  return [
    ...extra,
    ...(published === null ? [] : [...RELEASE_AGE_EXCLUSIONS, REGISTRY_FLAG]),
  ];
}

/**
 * The consumer's `package.json` for the published packages: the exact
 * version of each SDK package from the registry, and the locked tools. There
 * is no tarball and no override, so the registry copy is what gets installed.
 *
 * @param {{ version: string, versions: Record<string, string>, direct?: string[] }} input
 *   `direct` names the packages the app lists, by folder name; without it every SDK package.
 * @returns {Record<string, any>}
 */
export function publishedManifest({ version, versions, direct }) {
  const manifest = consumerManifest({ tarballs: {}, versions });
  const sdk = Object.fromEntries(
    SDK_NAMES.filter(
      (name) =>
        direct === undefined ||
        direct.includes(name.slice("@mapcairn/".length)),
    ).map((name) => [name, version]),
  );
  return {
    ...manifest,
    dependencies: { ...sdk, ...(manifest.dependencies ?? {}) },
    overrides: undefined,
  };
}

/**
 * The landmarks a rendered page lacks.
 *
 * @param {string} html The server-rendered markup.
 * @param {{ name: string, pattern: RegExp }[]} [landmarks] What it must hold.
 * @returns {string[]} The name of each missing landmark.
 */
export function missingLandmarks(html, landmarks = LANDMARKS) {
  return landmarks
    .filter(({ pattern }) => !pattern.test(html))
    .map(({ name }) => name);
}

/**
 * The app's source as an app that lists only the umbrella would write it:
 * every import of the other SDK packages names the umbrella (a subpath-only
 * package, the adapter, its subpath), the contracts entry point is its
 * subpath, the stylesheets are the one it ships, and a declaration merged into
 * `core` is merged into the umbrella.
 *
 * @param {string} source The text of a `.ts`, `.tsx` or `.mjs` file of the app.
 * @returns {string}
 */
export function umbrellaSource(source) {
  const others = SDK_PACKAGES.filter(
    (name) =>
      name !== UMBRELLA_PACKAGE && !SUBPATH_ONLY_PACKAGES.includes(name),
  ).join("|");
  const subpathOnly = SUBPATH_ONLY_PACKAGES.join("|");
  return source
    .replace(/^import "@mapcairn\/map\/styles\.css";\n/gm, "")
    .replace(
      new RegExp(
        `^import "@mapcairn/(?:${subpathOnly})/styles\\.css";\\n`,
        "gm",
      ),
      "",
    )
    .replace(
      new RegExp(`"@mapcairn/(${subpathOnly})"`, "g"),
      `"@mapcairn/${UMBRELLA_PACKAGE}/$1"`,
    )
    .replace(
      /"@mapcairn\/theme\/tokens\.css"/g,
      `"@mapcairn/${UMBRELLA_PACKAGE}/styles.css"`,
    )
    .replace(
      /"@mapcairn\/core\/contracts"/g,
      `"@mapcairn/${UMBRELLA_PACKAGE}/core/contracts"`,
    )
    .replace(
      new RegExp(`"@mapcairn/(?:${others})"`, "g"),
      `"@mapcairn/${UMBRELLA_PACKAGE}"`,
    );
}

/**
 * The specifiers of the four packages that an umbrella app's source still
 * names after `umbrellaSource`. npm hoists them, so an import the rewrite
 * missed would resolve anyway and the leg would pass without the umbrella.
 *
 * @param {string} source The rewritten text.
 * @returns {string[]}
 */
export function umbrellaLeftovers(source) {
  const others = SDK_PACKAGES.filter((name) => name !== UMBRELLA_PACKAGE).join(
    "|",
  );
  return [
    ...source.matchAll(
      new RegExp(`["'](@mapcairn/(?:${others})(?:/[^"']*)?)["']`, "g"),
    ),
  ].map((match) => match[1]);
}

/**
 * The custom properties `styles.css` reads that a component sets from script
 * (the sheet's offset, the chrome's measured boxes), so no stylesheet defines
 * them. They were read from the built `styles.css`; a new one is added here
 * when a component starts setting it. Every other name it reads is a token
 * (`--mapcairn-colour-surface`), which `tokens.css` must define.
 */
export const SCRIPT_SET_PROPERTIES = [
  "--basemap-swatch",
  "--chrome-bearing",
  "--chrome-bottom-end-beside-bar-room",
  "--chrome-bottom-end-beside-room",
  "--chrome-bottom-end-raise",
  "--chrome-bottom-end-rise",
  "--chrome-bottom-end-room",
  "--chrome-bottom-lift",
  "--chrome-bottom-start-raise",
  "--chrome-bottom-start-x",
  "--chrome-end-stack-max-height",
  "--chrome-end-stack-width",
  "--chrome-height",
  "--chrome-map-key-lift",
  "--chrome-map-key-raise",
  "--chrome-map-key-room",
  "--chrome-popover-centre-rise",
  "--chrome-top-start-bottom",
  "--chrome-width",
  "--scale-max",
  "--scale-ratio",
  "--sheet-full-height",
  "--sheet-offset",
  "--slider-fill",
];

/**
 * The problems in the stylesheet a client build made from the two imports:
 * the dark theme of `tokens.css` is in it, `styles.css` reads custom
 * properties, and every token property `styles.css` reads is one
 * `tokens.css` defines (the two sheets are built against the same names).
 *
 * @param {string} css The built stylesheet text, all files joined.
 * @param {{ engine?: boolean }} [options] With `engine`, the sheet must also hold
 *   the adapter's rule that fits the engine into the map region, as the
 *   umbrella's stylesheet carries it (an app that imports the packages'
 *   stylesheets by name does not need it from this check).
 * @returns {string[]}
 */
export function stylesheetProblems(css, { engine = false } = {}) {
  const problems = [];
  if (engine && !/\[data-map-host\]\s+\.maplibregl-map\b/.test(css)) {
    problems.push(
      "the built CSS has no engine rule from the adapter's styles.css",
    );
  }
  if (!/\[data-theme=["']?dark["']?\]/.test(css)) {
    problems.push("the built CSS has no dark theme block from tokens.css");
  }
  const defined = new Set(
    [...css.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]),
  );
  const used = [...css.matchAll(/var\(\s*(--[\w-]+)/g)].map(
    (match) => match[1],
  );
  if (used.length === 0) {
    problems.push("the built CSS has no component rule from styles.css");
  }
  for (const name of new Set(used)) {
    if (!(defined.has(name) || SCRIPT_SET_PROPERTIES.includes(name))) {
      problems.push(`the built CSS reads ${name}, which no sheet defines`);
    }
  }
  return problems;
}

/** The layer the fixture's `reset.css` puts an app's base styles in. */
export const RESET_LAYER = "reset";

/**
 * The text of a CSS block, from just after its opening brace to the matching
 * closing one.
 *
 * @param {string} css The stylesheet text.
 * @param {number} start The index just after the opening brace.
 * @returns {string}
 */
function blockBody(css, start) {
  let depth = 1;
  let end = start;
  while (end < css.length && depth > 0) {
    if (css[end] === "{") {
      depth += 1;
    } else if (css[end] === "}") {
      depth -= 1;
    }
    end += 1;
  }
  return css.slice(start, end);
}

/** The cascade layer the SDK's stylesheet puts every primitive in: a name an app can order by. */
export const SDK_LAYER = "mapcairn";

/**
 * The names of the cascade layers in a stylesheet, in the order the cascade
 * first sees them: each name in an `@layer a, b;` statement or an `@layer a {`
 * block, once. A layer seen earlier ranks lower.
 *
 * @param {string} css The stylesheet text.
 * @returns {string[]}
 */
function layerOrder(css) {
  const names = [];
  for (const [, list] of css.matchAll(/@layer\s+([\w\s,-]+?)\s*[;{]/g)) {
    for (const name of list.split(",")) {
      const trimmed = name.trim();
      if (trimmed !== "" && !names.includes(trimmed)) {
        names.push(trimmed);
      }
    }
  }
  return names;
}

/**
 * The problems with how a client build layers an app's reset against the
 * SDK's primitives. The app declares `@layer reset, mapcairn;` before it
 * imports the SDK's stylesheet, ordering by the layer's documented name; the
 * built CSS must keep the reset layer ahead of the SDK's (a layer seen earlier
 * ranks lower), the SDK must add that one layer and no other, and the layer
 * must hold the padding, border and background rules the reset would otherwise
 * clobber. A browser would settle which rule wins; this checks the order and
 * the content that decide it, without one.
 *
 * @param {string} css The built stylesheet text, all files joined.
 * @returns {string[]}
 */
export function layerProblems(css) {
  const blocks = [...css.matchAll(/@layer\s+([\w-]+)\s*\{/g)];
  const names = new Set(blocks.map((match) => match[1]));
  if (!names.has(RESET_LAYER)) {
    return [`the built CSS has no @layer ${RESET_LAYER} block from the app`];
  }
  const sdk = [...names].filter((name) => name !== RESET_LAYER);
  if (!sdk.includes(SDK_LAYER)) {
    return [
      `the SDK's stylesheet should add the cascade layer named ${SDK_LAYER}`,
    ];
  }
  if (sdk.length !== 1) {
    return [
      `the SDK's stylesheet should add one cascade layer, found ${sdk.length}`,
    ];
  }
  const problems = [];
  const order = layerOrder(css);
  if (order.indexOf(RESET_LAYER) > order.indexOf(SDK_LAYER)) {
    problems.push(
      `the app's reset layer is declared after the ${SDK_LAYER} layer`,
    );
  }
  const inLayer = blocks
    .filter((match) => match[1] === SDK_LAYER)
    .map((match) => blockBody(css, match.index + match[0].length))
    .join("\n");
  for (const property of ["padding", "border", "background"]) {
    if (!inLayer.includes(property)) {
      problems.push(`the ${SDK_LAYER} layer holds no ${property} rule`);
    }
  }
  return problems;
}

/**
 * The builds of the umbrella app that go through the umbrella's root only, and
 * must hold no map engine: the client bundle, the server bundle and the
 * Worker bundle (`bundleGraph.mjs` names them so).
 */
export const ENGINE_FREE_BUILDS = ["client", "server", "worker"];

/**
 * The controls: builds that go through the umbrella's `adapter-maplibre`
 * subpath and must hold the engine, so that a detector that sees nothing is
 * caught. The server bundle leaves the engine as an external import, so it has
 * no control; the client and the Worker bundles hold it.
 */
export const ENGINE_CONTROL_BUILDS = [
  "client via the subpath",
  "worker via the subpath",
];

/**
 * A module id, path or bare specifier, that is the map engine, the adapter
 * package or the umbrella's browser bundle, which carries both.
 */
const ENGINE_MODULE =
  /(?:^|[\\/])(?:maplibre-gl|adapter-maplibre)(?:[\\/]|$)|@mapcairn[\\/]sdk[\\/](?:dist[\\/])?browser/;

/**
 * A module of the SDK packages the umbrella re-exports. The umbrella's own
 * modules only re-export, so a bundle holds none of them and shows the
 * packages' modules instead.
 */
const SDK_MODULE = /@mapcairn[\\/](?:core|map|theme)[\\/]/;

/**
 * The adapter's own stylesheet. The umbrella's `styles.css` imports it on
 * purpose, and it holds no engine code, so it does not count.
 */
const ADAPTER_STYLESHEET = /adapter-maplibre[\\/].*\.css(?:\?.*)?$/;

/**
 * The ids among `ids` that are the map engine or the adapter package's code.
 *
 * @param {string[]} ids Module ids, resolved paths or external specifiers.
 * @returns {string[]}
 */
export function engineModules(ids) {
  return ids.filter(
    (id) => ENGINE_MODULE.test(id) && !ADAPTER_STYLESHEET.test(id),
  );
}

/**
 * @typedef {object} BuildGraph
 * @property {string} name Which build: one of the two lists above.
 * @property {number} bytes The JavaScript the build emitted.
 * @property {string[]} files The files it emitted.
 * @property {string[]} ids Every module it bundled and every import it left external.
 */

/**
 * What is wrong with the module graphs of the umbrella app's builds: a root
 * build that reaches the engine or the adapter package, or emits a file named
 * for the engine, a root build that never reached the umbrella (an empty graph
 * proves nothing), a control build that does not hold the engine (the detector
 * is blind), and a build missing from the report.
 *
 * @param {BuildGraph[]} builds
 * @returns {string[]}
 */
export function engineGraphProblems(builds) {
  const problems = [];
  const byName = new Map(builds.map((build) => [build.name, build]));
  for (const name of [...ENGINE_FREE_BUILDS, ...ENGINE_CONTROL_BUILDS]) {
    if (!byName.has(name)) {
      problems.push(
        `the ${name} build is missing from the module graph report`,
      );
    }
  }
  for (const name of ENGINE_FREE_BUILDS) {
    const build = byName.get(name);
    if (build === undefined) {
      continue;
    }
    const reached = engineModules(build.ids);
    if (reached.length > 0) {
      problems.push(
        `the ${name} build through the umbrella's root reaches the map engine: ${reached.slice(0, 3).join(", ")}`,
      );
    }
    const named = build.files.filter((file) => /maplibre/i.test(file));
    if (named.length > 0) {
      problems.push(
        `the ${name} build through the umbrella's root emitted ${named.join(", ")}`,
      );
    }
    if (!build.ids.some((id) => SDK_MODULE.test(id))) {
      problems.push(
        `the ${name} build never reached the SDK's code, so its module graph proves nothing`,
      );
    }
  }
  for (const name of ENGINE_CONTROL_BUILDS) {
    const build = byName.get(name);
    if (build === undefined) {
      continue;
    }
    const reached = engineModules(build.ids);
    const holdsAdapter = reached.some((id) => /adapter-maplibre/.test(id));
    const holdsEngine = reached.some((id) => /maplibre-gl/.test(id));
    if (!(holdsAdapter && holdsEngine)) {
      problems.push(
        `the ${name} build does not hold the adapter and the engine, so the check cannot see them`,
      );
    }
  }
  return problems;
}

/**
 * The most gzipped JavaScript each budgeted build of the umbrella app may
 * hold, in bytes. `client`, `server` and `worker` are the app's builds through
 * the umbrella's root (the chrome, with no map engine); `client via the
 * subpath` and `worker via the subpath` go through
 * `@mapcairn/sdk/adapter-maplibre`, which adds the adapter and `maplibre-gl`.
 * The client builds are minified; the server and Worker builds are not, and
 * their gzipped size is what counts against a Worker's size limit. `browser
 * first load` is the module, its runtime chunk and the stylesheet of
 * `@mapcairn/sdk/browser`, and `browser engine and worker` the two chunks the
 * first map loads, each file gzipped alone and added up. Set at about
 * 1.15 times the size each build has, so a bundled dependency or a lost
 * tree-shake fails and ordinary growth does not. The first load is the
 * exception, as each tool the element gains is in it: it is set at what it
 * weighs now (about 222,941) plus 1%, rounded up to the next 1,000, so a change
 * that adds to it measures it again. Raising one is a deliberate edit in a pull
 * request.
 *
 * @type {Record<string, number>}
 */
export const BUNDLE_CEILINGS = {
  [FIRST_LOAD_BUILD]: 225_000,
  [ENGINE_BUILD]: 534_000,
  client: 213_000,
  server: 72_000,
  worker: 295_000,
  "client via the subpath": 402_000,
  "worker via the subpath": 441_000,
};

/**
 * The entries of {@link BUNDLE_CEILINGS} that are the browser bundle's files
 * rather than builds of the app, which `checkBrowserBundle` reports.
 */
export const BROWSER_BUNDLE_BUILDS = [FIRST_LOAD_BUILD, ENGINE_BUILD];

/**
 * What is wrong with the sizes of the budgeted builds: one over its ceiling,
 * one missing from the report, or one that measured nothing.
 *
 * @param {{ name: string, gzipBytes: number }[]} builds
 * @param {string[]} [names] The ceilings to check: the app's builds by default.
 * @returns {string[]}
 */
export function bundleSizeProblems(
  builds,
  names = Object.keys(BUNDLE_CEILINGS).filter(
    (name) => !BROWSER_BUNDLE_BUILDS.includes(name),
  ),
) {
  const byName = new Map(builds.map((build) => [build.name, build]));
  return names.flatMap((name) => {
    const ceiling = BUNDLE_CEILINGS[name] ?? 0;
    const gzipBytes = byName.get(name)?.gzipBytes ?? 0;
    if (gzipBytes === 0) {
      return [
        `the ${name} build has no measured size, so its budget proves nothing`,
      ];
    }
    if (gzipBytes > ceiling) {
      return [
        `the ${name} build ships ${gzipBytes} bytes gzipped, over its budget of ${ceiling}`,
      ];
    }
    return [];
  });
}

/**
 * Runs a program with an argument array and no shell, and throws with its
 * output when it fails.
 *
 * @param {string} label What is being done, for the message.
 * @param {string[]} args The arguments for `node`.
 * @param {string} cwd Where to run it.
 * @param {number} [timeout] Milliseconds before it is cut off; none by default.
 * @returns {string} Its standard output.
 */
function runNode(label, args, cwd, timeout) {
  const result = spawnSync(process.execPath, args, {
    cwd,
    timeout,
    encoding: "utf8",
    env: isolatedEnvironment(),
    maxBuffer: MAX_OUTPUT,
  });
  if (result.status !== 0) {
    throw new Error(`${label} failed:\n${result.stdout}\n${result.stderr}`);
  }
  return result.stdout;
}

/**
 * Copies the fixture to `app`, with the manifest and the repository's
 * `.npmrc` (a three-day minimum release age, as an adopter may set). With `umbrella`
 * the app's source imports the umbrella alone (`umbrellaSource`).
 */
function prepareApp(app, manifest, { umbrella = false } = {}) {
  cpSync(FIXTURE, app, {
    recursive: true,
    filter: (source) => !source.split(path.sep).includes("node_modules"),
  });
  if (umbrella) {
    for (const file of readdirSync(app, { recursive: true }).map(String)) {
      if (/\.(?:tsx?|mjs)$/.test(file)) {
        const target = path.join(app, file);
        const rewritten = umbrellaSource(readFileSync(target, "utf8"));
        const left = umbrellaLeftovers(rewritten);
        if (left.length > 0) {
          throw new Error(
            `${file} still imports ${left.join(", ")} after the rewrite to the umbrella.`,
          );
        }
        writeFileSync(target, rewritten);
      }
    }
  }
  writeFileSync(
    path.join(app, "package.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  writeFileSync(path.join(app, ".npmrc"), npmSettings());
}

/**
 * Installs with npm, and when a published version is under check runs the
 * gate (`npm audit signatures` and the installed-version check) on the result,
 * so no app that holds registry code is ever built or run before it passed.
 * `extra` adds flags, such as `--legacy-peer-deps`.
 *
 * @returns {string} What npm printed, standard output and error together.
 */
function install(app, extra) {
  return installThenGate({
    app,
    flags: extra,
    install: npmInstall,
    gate: publishedGate,
  });
}

/**
 * Runs an install and then, when there is a gate, the gate on the same app.
 * The gate throws to stop the check.
 *
 * @param {object} input
 * @param {string} input.app
 * @param {string[]} input.flags
 * @param {(app: string, flags: string[]) => string} input.install
 * @param {((app: string) => void) | null} input.gate
 * @returns {string} What the install printed.
 */
export function installThenGate({ app, flags, install: run, gate }) {
  const output = run(app, flags);
  if (gate !== null) {
    gate(app);
  }
  return output;
}

/**
 * The gate of the published check, or null for the packed packages: set for the
 * length of `runConsumerCheck`.
 *
 * @type {((app: string) => void) | null}
 */
let publishedGate = null;

/**
 * @param {string} app
 * @param {string[]} extra
 * @returns {string}
 */
function npmInstall(app, extra) {
  const result = runNpm(
    ["install", "--no-audit", "--no-fund", "--ignore-scripts", ...extra],
    { cwd: app },
  );
  if (result.status !== 0) {
    throw new Error(
      `npm install ${extra.join(" ")} failed:\n${result.stdout}\n${result.stderr}`,
    );
  }
  return `${result.stdout}\n${result.stderr}`;
}

/**
 * Fails unless the app holds one copy of each MapCairn package, with no peer
 * message in the install's output and nothing `npm ls` calls invalid or
 * missing: `map` and the adapter take the other SDK packages as peers, so the
 * umbrella's own dependencies are the only copy.
 *
 * @param {string} app The installed app.
 * @param {string} installOutput What `npm install` printed.
 * @returns {void}
 */
function assertOneCopyOfEach(app, installOutput) {
  const installed = JSON.parse(
    readFileSync(path.join(app, "node_modules", ".package-lock.json"), "utf8"),
  );
  const listed = runNpm(["ls", "--all", "--json"], { cwd: app });
  // `npm ls` exits non-zero when it reports a problem and still prints JSON;
  // no JSON at all means it failed to run.
  if (!listed.stdout?.trim()) {
    throw new Error(
      `npm ls --all --json printed nothing (exit ${listed.status}):\n${listed.stderr}`,
    );
  }
  const problems = [
    ...ownPackageCopies(installed.packages),
    ...sharedCopyProblems({
      installOutput,
      listing: JSON.parse(listed.stdout),
    }),
  ];
  if (problems.length > 0) {
    throw new Error(problems.join("\n"));
  }
}

/**
 * Fails when the upgraded app still holds a MapCairn package the packed set
 * lacks, such as one the latest release had and this release removed.
 *
 * @param {string} app The upgraded app.
 * @returns {void}
 */
function assertNoStrandedPackage(app) {
  const installed = JSON.parse(
    readFileSync(path.join(app, "node_modules", ".package-lock.json"), "utf8"),
  );
  const stranded = strandedPackages({
    packages: installed.packages,
    current: SDK_NAMES,
  });
  if (stranded.length > 0) {
    throw new Error(stranded.join("\n"));
  }
}

/** Renders the chrome in plain Node, through the installed packages alone. */
function renderPlain(app) {
  const out = runNode("plain Node render", ["plain.mjs"], app);
  return JSON.parse(out);
}

/** All the CSS files below a folder, joined. */
function builtCss(folder) {
  return readdirSync(folder, { recursive: true })
    .map(String)
    .filter((file) => file.endsWith(".css"))
    .map((file) => readFileSync(path.join(folder, file), "utf8"))
    .join("\n");
}

/**
 * The settings pnpm reads from `pnpm-workspace.yaml`: a missing peer
 * dependency fails the install, none is added automatically, a release must
 * be three days old (pnpm counts the age in minutes), and an SDK package
 * resolves to its tarball, since none is on the registry yet.
 *
 * @param {Record<string, string>} overrides Package name to `file:` spec.
 * @returns {string}
 */
export function pnpmSettings(overrides) {
  const lines = Object.entries(overrides).map(
    ([name, spec]) => `  "${name}": "${spec}"`,
  );
  return [
    "strictPeerDependencies: true",
    "autoInstallPeers: false",
    `minimumReleaseAge: ${PNPM_MINIMUM_RELEASE_AGE}`,
    "overrides:",
    ...lines,
    "",
  ].join("\n");
}

/**
 * Installs with pnpm as strictly as pnpm goes (a missing peer fails it) and
 * renders with the result.
 *
 * @param {string} app The folder to install into.
 * @param {Record<string, string>} overrides The tarballs.
 * @returns {string} The line for the report.
 */
function checkPnpmStrict(app, overrides) {
  writeFileSync(path.join(app, "pnpm-workspace.yaml"), pnpmSettings(overrides));
  const result = runNpm(
    ["exec", "--no-install", "--", "pnpm", "install", "--ignore-scripts"],
    { cwd: app },
  );
  const output = `${result.stdout}\n${result.stderr}`;
  if (result.status !== 0) {
    throw new Error(`pnpm install failed:\n${output}`);
  }
  const missing = missingLandmarks(renderPlain(app).html);
  if (missing.length > 0) {
    throw new Error(`pnpm render lacks: ${missing.join(", ")}`);
  }
  return "pnpm with strict peer dependencies and no automatic peers, and plain Node render: ok";
}

/**
 * The line for a skipped pnpm install. On GitHub Actions it is a warning
 * annotation, so a runner without pnpm shows up on the run's page; pnpm is
 * not installed here, because an unpinned install would bypass the release age.
 *
 * @param {NodeJS.ProcessEnv} [env] The environment to read.
 * @returns {string}
 */
export function pnpmSkipped(env = process.env) {
  const message =
    "the pnpm strict-peer install was skipped: pnpm is not available through `npm exec --no-install`";
  return env.GITHUB_ACTIONS === "true" ? `::warning::${message}` : message;
}

/**
 * Whether `npm exec --no-install pnpm` finds a pnpm that is already there.
 */
function pnpmAvailable(app) {
  return (
    runNpm(["exec", "--no-install", "--", "pnpm", "--version"], { cwd: app })
      .status === 0
  );
}

/**
 * Builds the app as a Worker with plain Vite, runs it on workerd (the
 * Workers runtime the host is published on, through the Miniflare the
 * repository already installs) and checks the page it answers with. Node never
 * renders it. The Worker conditions pick the third-party builds a Worker
 * takes (React's stream renderer); the SDK packages' own exports have no such
 * condition, so what this shows is that their `default` build runs on Workers.
 * If workerd cannot be run here (no Miniflare, as in a job that installs
 * nothing), the leg is skipped with a warning.
 *
 * @param {string} app The installed app.
 * @returns {string} The line for the report.
 */
function checkWorkerd(app) {
  if (!miniflareAvailable(REPO)) {
    return workerdSkipped();
  }
  const vite = path.join(app, "node_modules", "vite", "bin", "vite.js");
  runNode(
    "vite build (Worker)",
    [
      vite,
      "build",
      "--config",
      "vite.worker.config.ts",
      "--ssr",
      "src/entryWorker.tsx",
      "--outDir",
      "dist/worker",
    ],
    app,
  );
  const answer = runNode(
    "run the Worker on workerd",
    [
      path.join(REPO, "scripts", "release", "workerdRun.mjs"),
      path.join(app, "dist", "worker", "entryWorker.js"),
    ],
    app,
    WORKERD_TIMEOUT,
  );
  const page = JSON.parse(answer);
  if (page.runtime !== "Cloudflare-Workers") {
    throw new Error(`The Worker did not run on workerd: ${page.runtime}`);
  }
  const absent = missingLandmarks(page.html);
  if (absent.length > 0) {
    throw new Error(
      `The Worker's page lacks: ${absent.join(", ")}\n${page.html.slice(0, EXCERPT)}`,
    );
  }
  return "server render of the chrome on workerd, from a Worker bundle built with no plugins: ok";
}

/**
 * Installs with Yarn Berry (the `node-modules` linker) through corepack,
 * pinned to one version, then renders in plain Node and builds with plain
 * Vite. corepack fetches Yarn once into its own cache; nothing is installed
 * on the machine.
 *
 * @param {string} app The folder to install into.
 * @param {Record<string, unknown>} manifest The consumer manifest.
 * @returns {string} The line for the report.
 */
function checkYarn(app, manifest) {
  const corepack = corepackCliPath();
  if (corepack === undefined) {
    return yarnSkipped();
  }
  writeFileSync(
    path.join(app, "package.json"),
    `${JSON.stringify(yarnManifest(manifest), null, 2)}\n`,
  );
  writeFileSync(path.join(app, ".yarnrc.yml"), yarnSettings());
  const result = spawnSync(process.execPath, [corepack, "yarn", "install"], {
    cwd: app,
    timeout: INSTALL_TIMEOUT,
    encoding: "utf8",
    env: {
      ...isolatedEnvironment(),
      COREPACK_ENABLE_DOWNLOAD_PROMPT: "0",
      COREPACK_ENABLE_AUTO_PIN: "0",
    },
    maxBuffer: MAX_OUTPUT,
  });
  if (result.status !== 0) {
    throw new Error(`yarn install failed:\n${result.stdout}\n${result.stderr}`);
  }
  const missing = missingLandmarks(renderPlain(app).html);
  if (missing.length > 0) {
    throw new Error(`yarn render lacks: ${missing.join(", ")}`);
  }
  const vite = path.join(app, "node_modules", "vite", "bin", "vite.js");
  runNode(
    "vite build after yarn",
    [vite, "build", "--outDir", "dist/client"],
    app,
  );
  const problems = stylesheetProblems(
    builtCss(path.join(app, "dist", "client")),
  );
  if (problems.length > 0) {
    throw new Error(problems.join("\n"));
  }
  return `Yarn (pinned with its digest, node-modules linker) install, plain Node render and Vite build: ok`;
}

/**
 * Installs with Bun, when Bun is already on the path, and renders with it:
 * `bun` runs the same script that Node runs. The check never installs Bun
 * itself, and a missing Bun is the only thing that skips the leg. The CI
 * `SDK packages` job installs it (see `.github/workflows/sdk-packages.yml`).
 *
 * @param {string} app The folder to install into.
 * @returns {string} The line for the report.
 */
function checkBun(app) {
  const version = spawnSync("bun", ["--version"], {
    encoding: "utf8",
    timeout: INSTALL_TIMEOUT,
  });
  if (
    /** @type {NodeJS.ErrnoException | undefined} */ (version.error)?.code ===
    "ENOENT"
  ) {
    return bunSkipped();
  }
  if (version.error !== undefined || version.status !== 0) {
    throw new Error(
      `bun --version failed:\n${version.error ?? ""}\n${version.stdout}\n${version.stderr}`,
    );
  }
  const tooOld = bunVersionProblem(version.stdout);
  if (tooOld !== undefined) {
    throw new Error(tooOld);
  }
  writeFileSync(path.join(app, "bunfig.toml"), bunSettings());
  const run = (args) =>
    spawnSync("bun", args, {
      cwd: app,
      encoding: "utf8",
      env: isolatedEnvironment(),
      maxBuffer: MAX_OUTPUT,
      timeout: INSTALL_TIMEOUT,
    });
  const installed = run(["install", "--ignore-scripts"]);
  if (installed.status !== 0) {
    throw new Error(
      `bun install failed:\n${installed.stdout}\n${installed.stderr}`,
    );
  }
  const rendered = run(["plain.mjs"]);
  if (rendered.status !== 0) {
    throw new Error(
      `bun render failed:\n${rendered.stdout}\n${rendered.stderr}`,
    );
  }
  const missing = missingLandmarks(JSON.parse(rendered.stdout).html);
  if (missing.length > 0) {
    throw new Error(`bun render lacks: ${missing.join(", ")}`);
  }
  return `Bun ${version.stdout.trim()} install and render: ok`;
}

/**
 * What is wrong with the result of `npm audit signatures`. An audit that
 * checked nothing is a problem too, so an empty install cannot pass it.
 *
 * @param {{ status: number | null, stdout: string, stderr: string }} result
 * @returns {string[]}
 */
export function auditProblems(result) {
  if (result.status !== 0) {
    return [
      `npm audit signatures failed:\n${result.stdout}${result.stderr}`.trimEnd(),
    ];
  }
  if (
    !/\d+ packages? ha(?:s|ve) verified registry signatures?/.test(
      result.stdout,
    )
  ) {
    return ["npm audit signatures verified no registry signatures"];
  }
  return [];
}

/**
 * Verifies the registry signatures and provenance attestations of what an app
 * installed.
 *
 * @param {string} app The installed app.
 * @returns {string} The audit's own summary.
 */
function auditSignatures(app) {
  const result = runNpm(["audit", "signatures", REGISTRY_FLAG], { cwd: app });
  const problems = auditProblems({
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  });
  if (problems.length > 0) {
    throw new Error(problems.join("\n"));
  }
  return `npm audit signatures: ${(result.stdout ?? "").trim().replace(/\s*\n+\s*/g, "; ")}`;
}

/**
 * Fails unless every SDK package the app installed is exactly the published
 * version, from the public registry, with the digest the registry gives.
 *
 * @param {string} app The installed app.
 * @param {string} version The published version.
 * @param {Record<string, string | undefined>} integrities The registry's `dist.integrity` of each SDK package.
 * @returns {void}
 */
function assertInstalledVersion(app, version, integrities) {
  const installed = JSON.parse(
    readFileSync(path.join(app, "node_modules", ".package-lock.json"), "utf8"),
  );
  const listed = JSON.parse(
    readFileSync(path.join(app, "package.json"), "utf8"),
  );
  const problems = installedVersionProblems(
    installed.packages,
    version,
    integrities,
    Object.keys(listed.dependencies ?? {}).filter((name) =>
      SDK_NAMES.includes(name),
    ),
  );
  if (problems.length > 0) {
    throw new Error(problems.join("\n"));
  }
}

/**
 * Everything an installed app is checked for once: a plain Node render, the
 * types under each resolution, the Vite builds and their stylesheets, the
 * server bundle and the Worker on workerd.
 *
 * @param {string} app The installed app.
 * @param {string} [prefix] Put before each line of the report, to say which app it was.
 * @param {{ engineStyles?: boolean }} [options] With `engineStyles`, the built CSS must hold the adapter's engine rule (the umbrella app, whose one stylesheet carries it).
 * @returns {string[]} One line for each check.
 */
function checkApp(app, prefix = "", { engineStyles = false } = {}) {
  /** @type {string[]} */
  const lines = [];
  const plain = renderPlain(app);
  const missing = missingLandmarks(plain.html);
  if (missing.length > 0) {
    throw new Error(
      `Plain Node render lacks: ${missing.join(", ")}\n${plain.html.slice(0, EXCERPT)}`,
    );
  }
  lines.push("plain Node render of the chrome (no bundler): ok");

  const tsc = path.join(app, "node_modules", "typescript", "bin", "tsc");
  for (const { name, flags } of TYPE_CHECKS) {
    runNode(`tsc (${name})`, [tsc, "-p", "tsconfig.json", ...flags], app);
    lines.push(`tsc moduleResolution ${name}: ok`);
  }

  const vite = path.join(app, "node_modules", "vite", "bin", "vite.js");
  runNode(
    "vite build (client)",
    [vite, "build", "--outDir", "dist/client"],
    app,
  );
  runNode(
    "vite build (server)",
    [vite, "build", "--ssr", "src/entryServer.tsx", "--outDir", "dist/server"],
    app,
  );
  const cssProblems = stylesheetProblems(
    builtCss(path.join(app, "dist", "client")),
    { engine: engineStyles },
  );
  if (cssProblems.length > 0) {
    throw new Error(cssProblems.join("\n"));
  }
  const clientCss = builtCss(path.join(app, "dist", "client"));
  const layering = layerProblems(clientCss);
  if (layering.length > 0) {
    throw new Error(layering.join("\n"));
  }
  lines.push(
    "vite build with no plugins, the stylesheets built in: ok",
    "the SDK's primitives sit in one layer, ranked above an app reset layer declared first: ok",
  );

  const bundled = runNode(
    "render the built server bundle",
    [
      "--input-type=module",
      "--eval",
      'const { render } = await import("./dist/server/entryServer.js"); process.stdout.write(JSON.stringify(render()));',
    ],
    app,
  );
  const rendered = JSON.parse(bundled);
  const absent = missingLandmarks(rendered.html);
  if (absent.length > 0) {
    throw new Error(
      `The server bundle's page lacks: ${absent.join(", ")}\n${rendered.html.slice(0, EXCERPT)}`,
    );
  }
  lines.push("server render of the chrome from the bundle: ok");

  lines.push(...checkEntryPoints(app), checkWorkerd(app));
  return lines.map((line) => `${prefix}${line}`);
}

/**
 * Takes every public entry point of the installed SDK packages through plain
 * Node (no `window` or `document`), a Vite server build with the style sheets,
 * and a webpack build with no loader.
 *
 * @param {string} app The installed app.
 * @returns {string[]} One line for each check.
 */
function checkEntryPoints(app) {
  const packages = readdirSync(path.join(app, "node_modules", "@mapcairn"))
    .map(String)
    .map((name) => `@mapcairn/${name}`);
  const scripts = installedEntryPoints(app, packages);
  const styles = installedEntryPoints(app, packages, { styles: true });

  const problems = nodeImportProblems(app, scripts);
  if (problems.length > 0) {
    throw new Error(problems.join("\n"));
  }

  writeFileSync(path.join(app, "entries.mjs"), entrySource(scripts));
  writeFileSync(
    path.join(app, "entriesWithStyles.mjs"),
    entrySource([...scripts, ...styles]),
  );
  writeFileSync(
    path.join(app, "webpack.build.mjs"),
    webpackBuildScript("entries.mjs"),
  );
  const vite = path.join(app, "node_modules", "vite", "bin", "vite.js");
  runNode(
    "vite build of every entry point",
    [
      vite,
      "build",
      "--ssr",
      "entriesWithStyles.mjs",
      "--outDir",
      "dist/entries",
    ],
    app,
  );
  runNode("webpack build of every entry point", ["webpack.build.mjs"], app);
  return [
    `${scripts.length} entry points import in plain Node with no window or document: ok`,
    "every entry point and style sheet builds under Vite: ok",
    "every entry point builds under webpack: ok",
  ];
}

/**
 * Proves the umbrella's root holds no map engine, from the module graphs of
 * five builds of an app that lists only the umbrella (`bundleGraph.mjs`): its
 * client, server and Worker bundles never reach `maplibre-gl` or the adapter,
 * and the two control builds, which import the adapter through the umbrella's
 * subpath, do.
 *
 * @param {string} app The installed umbrella app.
 * @param {string} prefix Put before each line of the report.
 * @returns {string[]} One line for each check, with the sizes it measured.
 */
function checkEngineFreeRoot(app, prefix) {
  const builds = JSON.parse(
    runNode("module graphs of the builds", ["bundleGraph.mjs"], app),
  );
  const problems = engineGraphProblems(builds);
  if (problems.length > 0) {
    throw new Error(problems.join("\n"));
  }
  const sizeProblems = bundleSizeProblems(builds);
  if (sizeProblems.length > 0) {
    throw new Error(sizeProblems.join("\n"));
  }
  const kilobytes = (name) =>
    Math.round(builds.find((build) => build.name === name).bytes / 1000);
  const gzipKilobytes = (name) =>
    Math.round(builds.find((build) => build.name === name).gzipBytes / 1000);
  return [
    `${prefix}the root's client, server and Worker bundles hold no map engine or adapter (${kilobytes("client")}, ${kilobytes("server")} and ${kilobytes("worker")} kB of JavaScript), and the adapter subpath brings it (${kilobytes("client via the subpath")} kB client, ${kilobytes("worker via the subpath")} kB Worker): ok`,
    `${prefix}the bundles are within their size budget, gzipped (client ${gzipKilobytes("client")}, server ${gzipKilobytes("server")} and Worker ${gzipKilobytes("worker")} kB through the root; client ${gzipKilobytes("client via the subpath")} and Worker ${gzipKilobytes("worker via the subpath")} kB through the adapter subpath): ok`,
  ];
}

/**
 * Draws a real map in a browser from an app that lists only the umbrella
 * (`consumer-browser/`): it imports the interface from `@mapcairn/sdk` and the
 * adapter from its subpath, takes the worker from Vite's `?worker&url`, builds
 * with plain Vite, and is served under the strict policy and driven in the
 * repository's Playwright Chromium by `browserRun.mjs` (the style is mocked
 * and every other origin refused). Without Chromium it skips with a warning,
 * and fails on GitHub Actions where Playwright is installed (`browserLegPlan`).
 *
 * @param {string} app The installed umbrella app.
 * @param {string} prefix Put before each line of the report.
 * @returns {string[]} One line for each check.
 */
function checkRealMap(app, prefix) {
  const executable = chromiumExecutable(REPO);
  const plan = browserLegPlan({
    playwright: playwrightAvailable(REPO),
    executable,
  });
  if (plan.action === "fail") {
    throw new Error(plan.message);
  }
  if (plan.action === "skip") {
    return [`${prefix}${plan.line}`];
  }
  const page = path.join(app, "browser");
  cpSync(BROWSER_FIXTURE, page, { recursive: true });
  writeFileSync(
    path.join(page, ".env.production"),
    `VITE_STYLE_URL=${BROWSER_STYLE_URL}\n`,
  );
  const tsc = path.join(app, "node_modules", "typescript", "bin", "tsc");
  runNode("tsc (browser page)", [tsc, "-p", "browser/tsconfig.json"], app);
  const vite = path.join(app, "node_modules", "vite", "bin", "vite.js");
  runNode(
    "vite build (browser page)",
    [vite, "build", "browser", "--outDir", "../dist/browser", "--emptyOutDir"],
    app,
  );
  return drawBuiltPage(app, executable).map(
    (line) => `${prefix}real map in Chromium, ${line}`,
  );
}

/**
 * Draws the built browser page (`dist/browser` in the app) in Chromium under
 * the strict policy, as `browserRun.mjs` does.
 *
 * @param {string} app The app the page was built in.
 * @param {string} executable The Chromium binary.
 * @returns {string[]} What the run saw, a line for each.
 */
function drawBuiltPage(app, executable) {
  return JSON.parse(
    runNode(
      "draw the map in Chromium",
      [
        path.join(REPO, "scripts", "release", "browserRun.mjs"),
        path.join(app, "dist", "browser"),
        String(executable),
      ],
      app,
      BROWSER_TIMEOUT,
    ),
  );
}

/**
 * Builds the README's own quickstart (its page, style sheet and `main.ts`,
 * taken from the "Embed a map" section as written) with plain Vite, in the
 * installed umbrella app, and runs it in Chromium under the policy line the
 * README gives, with the default basemap's real style answered from fixtures
 * (`quickstartRun.mjs`): no network, no CSP violation, and a violation when the
 * README's `connect-src` origin or `worker-src` `'self'` is taken out. Skips
 * and fails as `checkRealMap` does.
 *
 * @param {string} app The installed umbrella app.
 * @param {string} prefix Put before each line of the report.
 * @returns {string[]} One line for each check.
 */
function checkQuickstart(app, prefix) {
  const executable = chromiumExecutable(REPO);
  const plan = browserLegPlan({
    playwright: playwrightAvailable(REPO),
    executable,
  });
  if (plan.action === "fail") {
    throw new Error(plan.message);
  }
  if (plan.action === "skip") {
    return [`${prefix}${plan.line}`];
  }
  const quickstart = readmeQuickstart(
    readFileSync(path.join(REPO, "README.md"), "utf8"),
  );
  const page = path.join(app, "quickstart");
  mkdirSync(path.join(page, "src"), { recursive: true });
  writeFileSync(path.join(page, "index.html"), quickstart.html);
  writeFileSync(path.join(page, "src", "page.css"), quickstart.css);
  writeFileSync(path.join(page, "src", "main.ts"), quickstart.ts);
  copyFileSync(
    path.join(BROWSER_FIXTURE, "tsconfig.json"),
    path.join(page, "tsconfig.json"),
  );
  const policyFile = path.join(app, "quickstart-policy.txt");
  writeFileSync(policyFile, quickstart.policy);
  const vite = path.join(app, "node_modules", "vite", "bin", "vite.js");
  runNode(
    "vite build (README quickstart)",
    [
      vite,
      "build",
      "quickstart",
      "--outDir",
      "../dist/quickstart",
      "--emptyOutDir",
    ],
    app,
  );
  const lines = JSON.parse(
    runNode(
      "draw the README's quickstart in Chromium",
      [
        path.join(REPO, "scripts", "release", "quickstartRun.mjs"),
        path.join(app, "dist", "quickstart"),
        String(executable),
        policyFile,
      ],
      app,
      BROWSER_TIMEOUT,
    ),
  );
  return lines.map((line) => `${prefix}README quickstart in Chromium, ${line}`);
}

/** The folder of the page the interface chunk leg builds. */
const CHUNK_FIXTURE = path.join(REPO, "scripts", "release", "consumer-chunk");

/**
 * Draws the map element in Chromium under the strict policy beside the skeleton
 * a server sent (`consumer-chunk/`, run by `chunkRun.mjs`), in the installed
 * umbrella app: the page is built with plain Vite for the browser and for the
 * server, the server's skeleton is put into it, and the part of the interface
 * that is fetched apart is served, held back and refused. Skips and fails as
 * `checkRealMap` does.
 *
 * A published release from before the interface was fetched apart has no such
 * file, so the leg skips for it with a line saying so; the packed packages
 * always run it.
 *
 * @param {string} app The installed umbrella app.
 * @param {string} prefix Put before each line of the report.
 * @param {string | null} published The published version under check, or null for the packed packages.
 * @returns {string[]} One line for each check.
 */
function checkInterfaceChunk(app, prefix, published) {
  const chunk = chunkPlan({
    published,
    hasElements: existsSync(
      path.join(
        app,
        "node_modules",
        "@mapcairn",
        "map",
        "dist",
        "lit",
        "elements.js",
      ),
    ),
  });
  if (chunk.action === "skip") {
    return [`${prefix}${chunk.line}`];
  }
  const executable = chromiumExecutable(REPO);
  const plan = browserLegPlan({
    playwright: playwrightAvailable(REPO),
    executable,
  });
  if (plan.action === "fail") {
    throw new Error(plan.message);
  }
  if (plan.action === "skip") {
    return [`${prefix}${plan.line}`];
  }
  const page = path.join(app, "chunk");
  cpSync(CHUNK_FIXTURE, page, { recursive: true });
  writeFileSync(
    path.join(page, ".env.production"),
    `VITE_STYLE_URL=${BROWSER_STYLE_URL}\n`,
  );
  const vite = path.join(app, "node_modules", "vite", "bin", "vite.js");
  runNode(
    "vite build (interface chunk page)",
    [vite, "build", "chunk", "--outDir", "../dist/chunk", "--emptyOutDir"],
    app,
  );
  runNode(
    "vite build --ssr (interface chunk page)",
    [
      vite,
      "build",
      "chunk",
      "--ssr",
      "server.ts",
      "--outDir",
      "../dist/chunk-server",
      "--emptyOutDir",
    ],
    app,
  );
  const lines = JSON.parse(
    runNode(
      "draw the element beside the server's skeleton in Chromium",
      [
        path.join(REPO, "scripts", "release", "chunkRun.mjs"),
        path.join(app, "dist", "chunk"),
        path.join(app, "dist", "chunk-server", "server.js"),
        String(executable),
      ],
      app,
      BROWSER_TIMEOUT,
    ),
  );
  return lines.map((line) => `${prefix}interface chunk in Chromium, ${line}`);
}

/** The folder of the pages the browser bundle's leg draws, besides the example. */
const BUNDLE_FIXTURE = path.join(REPO, "scripts", "release", "consumer-bundle");

/** The folder of the plain page, which the browser bundle's leg serves as an adopter would. */
const BROWSER_EXAMPLE = path.join(REPO, "examples", "browser");

/**
 * Runs `bundleRun.mjs` in a child process, so a failure leaves no browser or
 * server behind.
 *
 * @param {"page" | "built" | "dev"} mode
 * @param {string} folder
 * @param {string} executable The Chromium binary.
 * @param {string} cwd Where to run it.
 * @param {"chromium" | "webkit" | "firefox"} [engine]
 * @returns {string[]} What the run saw, a line for each.
 */
function runBundleRun(mode, folder, executable, cwd, engine = "chromium") {
  return JSON.parse(
    runNode(
      `draw ${mode} (browser bundle)`,
      [
        path.join(REPO, "scripts", "release", "bundleRun.mjs"),
        mode,
        folder,
        executable,
        engine,
      ],
      cwd,
      BROWSER_TIMEOUT,
    ),
  );
}

/**
 * The browser bundle (`@mapcairn/sdk/browser`) from the installed umbrella, in
 * Chromium: the example page served as a plain static server would, under the
 * strict policy, with two maps, a hostile page and the leak counts
 * (`bundleRun.mjs`); then a page that imports the subpath in a Vite app,
 * drawn from `vite` with no setting for it, from a Vite build and from a
 * webpack build. The gzipped sizes of the files are held to their ceilings.
 * Skips and fails as `checkRealMap` does.
 *
 * @param {string} app The installed umbrella app.
 * @param {string} prefix Put before each line of the report.
 * @returns {string[]} One line for each check.
 */
function checkBrowserBundle(app, prefix) {
  const executable = chromiumExecutable(REPO);
  const plan = browserLegPlan({
    playwright: playwrightAvailable(REPO),
    executable,
  });
  if (plan.action === "fail") {
    throw new Error(plan.message);
  }
  if (plan.action === "skip") {
    return [`${prefix}${plan.line}`];
  }
  const chromium = String(executable);
  /** @type {string[]} */
  const lines = [];

  const page = path.join(app, "bundle-page");
  mkdirSync(page, { recursive: true });
  for (const file of [
    "index.html",
    "element.html",
    "main.js",
    "page.css",
    "copyFiles.mjs",
  ]) {
    copyFileSync(path.join(BROWSER_EXAMPLE, file), path.join(page, file));
  }
  for (const entry of readdirSync(BUNDLE_FIXTURE, { withFileTypes: true })) {
    if (entry.isFile()) {
      copyFileSync(
        path.join(BUNDLE_FIXTURE, entry.name),
        path.join(page, entry.name),
      );
    }
  }
  runNode(
    "copy the browser bundle's files (the example's copyFiles.mjs)",
    [path.join(page, "copyFiles.mjs")],
    page,
  );
  // A second copy of every file, for the page that loads the package twice.
  cpSync(path.join(page, "mapcairn"), path.join(page, "mapcairn-copy"), {
    recursive: true,
  });
  // Lit's own renderer, for the page that plants a style binding.
  copyFileSync(
    path.join(app, "node_modules", "lit-html", "lit-html.js"),
    path.join(page, "lit-html.js"),
  );
  lines.push(
    ...runBundleRun("page", page, chromium, app).map(
      (line) => `the example page in Chromium, ${line}`,
    ),
  );
  const webkit = webkitLegPlan({
    installed: engineAvailable(REPO, "webkit"),
    playwright: playwrightAvailable(REPO),
  });
  if (webkit.action === "fail") {
    throw new Error(webkit.message);
  }
  if (webkit.action === "skip") {
    lines.push(webkit.line);
  }
  // Firefox is not one of the web host's projects, so it runs when it is there and is otherwise left out.
  /** @type {("webkit" | "firefox")[]} */
  const engines = [];
  if (webkit.action === "run") {
    engines.push("webkit");
  }
  if (engineAvailable(REPO, "firefox")) {
    engines.push("firefox");
  }
  for (const engine of engines) {
    lines.push(
      ...runBundleRun("page", page, chromium, app, engine).map(
        (line) => `the example page in ${engine}, ${line}`,
      ),
    );
  }
  const served = path.join(page, "mapcairn");
  const sizes = bundleLoadSizes(
    Object.fromEntries(
      readdirSync(served).map((name) => [
        name,
        readFileSync(path.join(served, name)),
      ]),
    ),
  );
  const sizeProblems = bundleSizeProblems(sizes, BROWSER_BUNDLE_BUILDS);
  if (sizeProblems.length > 0) {
    throw new Error(sizeProblems.join("\n"));
  }
  const kilobytes = (/** @type {string} */ name) =>
    Math.round(
      (sizes.find((build) => build.name === name)?.gzipBytes ?? 0) / 1000,
    );
  lines.push(
    `the bundle's files are within their size budget, gzipped (first load ${kilobytes(FIRST_LOAD_BUILD)}, engine and worker ${kilobytes(ENGINE_BUILD)} kB): ok`,
  );

  const viteApp = path.join(app, "bundle-app");
  cpSync(path.join(BUNDLE_FIXTURE, "app"), viteApp, { recursive: true });
  lines.push(
    ...runBundleRun("dev", viteApp, chromium, app).map(
      (line) => `vite dev, ${line}`,
    ),
  );
  const vite = path.join(app, "node_modules", "vite", "bin", "vite.js");
  runNode(
    "vite build (browser bundle)",
    [
      vite,
      "build",
      "bundle-app",
      "--outDir",
      "../dist/bundle-vite",
      "--emptyOutDir",
    ],
    app,
  );
  lines.push(
    ...runBundleRun(
      "built",
      path.join(app, "dist", "bundle-vite"),
      chromium,
      app,
    ).map((line) => `vite build, ${line}`),
  );

  // The tag alone, with no call of the page's own: a bundler that drops an
  // import for its effects would leave a bare tag that never draws.
  const elementApp = path.join(app, "bundle-element-app");
  cpSync(path.join(BUNDLE_FIXTURE, "element-app"), elementApp, {
    recursive: true,
  });
  runNode(
    "vite build (browser element)",
    [
      vite,
      "build",
      "bundle-element-app",
      "--outDir",
      "../dist/bundle-element-vite",
      "--emptyOutDir",
    ],
    app,
  );
  lines.push(
    ...runBundleRun(
      "built",
      path.join(app, "dist", "bundle-element-vite"),
      chromium,
      app,
    ).map((line) => `vite build of a bare <mapcairn-map>, ${line}`),
  );

  const webpackApp = path.join(app, "bundle-webpack");
  cpSync(path.join(BUNDLE_FIXTURE, "webpack"), webpackApp, { recursive: true });
  writeFileSync(
    path.join(app, "webpack.page.mjs"),
    webpackBuildScript("bundle-webpack/main.js", "dist/bundle-webpack"),
  );
  runNode("webpack build (browser bundle)", ["webpack.page.mjs"], app);
  const webpackOut = path.join(app, "dist", "bundle-webpack");
  for (const [from, to] of [
    [path.join(webpackApp, "index.html"), "index.html"],
    [path.join(BUNDLE_FIXTURE, "app", "page.css"), "page.css"],
    [path.join(served, "browser.css"), "browser.css"],
  ]) {
    copyFileSync(from, path.join(webpackOut, to));
  }
  lines.push(
    ...runBundleRun("built", webpackOut, chromium, app).map(
      (line) => `webpack build, ${line}`,
    ),
  );
  const webpackElementApp = path.join(app, "bundle-element-webpack");
  cpSync(path.join(BUNDLE_FIXTURE, "element-webpack"), webpackElementApp, {
    recursive: true,
  });
  writeFileSync(
    path.join(app, "webpack.element.mjs"),
    webpackBuildScript(
      "bundle-element-webpack/main.js",
      "dist/bundle-element-webpack",
    ),
  );
  runNode("webpack build (browser element)", ["webpack.element.mjs"], app);
  const webpackElementOut = path.join(app, "dist", "bundle-element-webpack");
  for (const [from, to] of [
    [path.join(webpackElementApp, "index.html"), "index.html"],
    [path.join(BUNDLE_FIXTURE, "element-app", "page.css"), "page.css"],
    [path.join(served, "browser.css"), "browser.css"],
  ]) {
    copyFileSync(from, path.join(webpackElementOut, to));
  }
  lines.push(
    ...runBundleRun("built", webpackElementOut, chromium, app).map(
      (line) => `webpack build of a bare <mapcairn-map>, ${line}`,
    ),
  );
  return lines.map((line) => `${prefix}${line}`);
}

/** The folder of the page the upgrade leg starts from, in the repository. */
const UPGRADE_PAGE_FOLDER = "scripts/release/consumer-browser";

/**
 * Type-checks the browser page and builds it with Vite, in the app, and says
 * what went wrong instead of throwing, so the upgrade leg can read it against
 * the release notes.
 *
 * @param {string} app
 * @returns {{ ok: boolean, output: string }}
 */
function buildBrowserPage(app) {
  const tsc = path.join(app, "node_modules", "typescript", "bin", "tsc");
  const typeCheck = runStep({
    args: [tsc, "-p", "browser/tsconfig.json"],
    cwd: app,
  });
  if (!typeCheck.ok) {
    return typeCheck;
  }
  const vite = path.join(app, "node_modules", "vite", "bin", "vite.js");
  return runStep({
    args: [
      vite,
      "build",
      "browser",
      "--outDir",
      "../dist/browser",
      "--emptyOutDir",
    ],
    cwd: app,
  });
}

/**
 * Writes the app the upgrade starts from and installs the latest published
 * release into it: the browser page as the release's tag left it, a manifest
 * that lists the umbrella at that version, and a three-day minimum release age in `.npmrc`.
 *
 * @param {{ app: string, versions: Record<string, string>, from: string }} input
 * @returns {void}
 */
function installLatestRelease({ app, versions, from }) {
  const page = path.join(app, "browser");
  for (const { file, text } of fixtureAtTag({
    root: REPO,
    tag: `v${from}`,
    folder: UPGRADE_PAGE_FOLDER,
  })) {
    mkdirSync(path.dirname(path.join(page, file)), { recursive: true });
    writeFileSync(path.join(page, file), text);
  }
  writeFileSync(
    path.join(page, ".env.production"),
    `VITE_STYLE_URL=${BROWSER_STYLE_URL}\n`,
  );
  writeManifestOf(
    app,
    publishedManifest({ version: from, versions, direct: [UMBRELLA_PACKAGE] }),
  );
  writeFileSync(path.join(app, ".npmrc"), npmSettings());
  install(app, installFlags({ published: from }));
}

/**
 * Replaces the app's manifest.
 *
 * @param {string} app
 * @param {Record<string, unknown>} manifest
 * @returns {void}
 */
function writeManifestOf(app, manifest) {
  writeFileSync(
    path.join(app, "package.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
}

/**
 * Draws the upgraded app's built page in Chromium, or says why it did not.
 *
 * @param {string} app
 * @param {string} prefix Put before each line of the report.
 * @returns {string[]}
 */
function drawUpgradedPage(app, prefix) {
  const executable = chromiumExecutable(REPO);
  const draw = browserLegPlan({
    playwright: playwrightAvailable(REPO),
    executable,
  });
  if (draw.action === "fail") {
    throw new Error(draw.message);
  }
  if (draw.action === "skip") {
    return [`${prefix}${draw.line}`];
  }
  return drawBuiltPage(app, executable).map(
    (line) => `${prefix}real map in Chromium, ${line}`,
  );
}

/**
 * The upgrade leg: an app written for the latest release, with that release
 * installed, is upgraded in place to the packed tarballs. It must still
 * type-check, build and draw a map. If it does not, the notes of the version
 * being released must name what broke, under "What to change when you
 * upgrade", or the leg fails. A break the notes name stops the leg there: the
 * app is not changed for the person, so it is not built or drawn.
 *
 * The app is the page as the latest release's tag left it
 * (`consumer-browser`), so it holds only what that release had.
 *
 * @param {{ root: string, packed: Record<string, string>, versions: Record<string, string>, plan: { from: string, to: string }, notes: string }} input
 *   `notes` is `migrationNotes` of the packed version's release notes.
 * @returns {string[]} One line for each check.
 */
function checkUpgrade({ root, packed, versions, plan, notes }) {
  const prefix = `upgrade from ${plan.from} to ${plan.to}: `;
  const app = path.join(root, "upgrade");
  installLatestRelease({ app, versions, from: plan.from });
  const before = buildBrowserPage(app);
  if (!before.ok) {
    throw new Error(
      `The app does not build on the published ${plan.from}, so the upgrade proves nothing:\n${before.output}`,
    );
  }

  writeManifestOf(
    app,
    consumerManifest({
      tarballs: packed,
      versions,
      direct: [UMBRELLA_PACKAGE],
    }),
  );
  assertOneCopyOfEach(app, install(app, []));
  assertNoStrandedPackage(app);
  const after = buildBrowserPage(app);
  if (after.ok) {
    return [
      `${prefix}the app type-checks and builds with no change`,
      ...drawUpgradedPage(app, prefix),
    ];
  }
  const { problems, documented } = upgradeProblems({
    output: after.output,
    notes,
    version: plan.to,
  });
  if (problems.length > 0) {
    throw new Error(
      `${prefix}the app no longer builds, and the notes do not cover it:\n${problems.join("\n")}`,
    );
  }
  return [
    `${prefix}the app needs the changes the notes name (${documented.join(", ")}), so it was not built or drawn`,
  ];
}

/**
 * The manifest of an app that lists the given packages, from the tarballs or
 * from the registry.
 *
 * @param {{ packed: Record<string, string>, published: string | null, versions: Record<string, string>, direct: string[] }} input
 * @returns {Record<string, unknown>}
 */
function manifestListing({ packed, published, versions, direct }) {
  return published === null
    ? consumerManifest({ tarballs: packed, versions, direct })
    : publishedManifest({ version: published, versions, direct });
}

/**
 * The checks for an app that lists only the umbrella (and the map engine, its
 * required peer): the other packages come in through it alone, so this is what
 * a reader of the README does. Its source imports the umbrella
 * (`umbrellaSource`; the adapter through the subpath, which the three type
 * checks resolve), and the declaration merged into the app's types is merged
 * through it. The root must hold no map engine (`checkEngineFreeRoot`). It also
 * installs with pnpm as strictly as pnpm goes, where nothing but the umbrella
 * and the engine is reachable from the app.
 *
 * @param {{ root: string, packed: Record<string, string>, published: string | null, versions: Record<string, string> }} input
 * @returns {string[]} One line for each check.
 */
function checkUmbrella({ root, packed, published, versions }) {
  const prefix = `umbrella only (@mapcairn/${UMBRELLA_PACKAGE}): `;
  const manifest = manifestListing({
    packed,
    published,
    versions,
    direct: [UMBRELLA_PACKAGE],
  });
  const app = path.join(root, "umbrella");
  prepareApp(app, manifest, { umbrella: true });
  assertOneCopyOfEach(app, install(app, installFlags({ published })));
  const lines = [
    `${prefix}npm install: ok, one copy of each package and no peer message`,
    ...checkApp(app, prefix, { engineStyles: true }),
    ...checkEngineFreeRoot(app, prefix),
    ...checkRealMap(app, prefix),
    ...checkQuickstart(app, prefix),
    ...checkInterfaceChunk(app, prefix, published),
    ...checkBrowserBundle(app, prefix),
  ];
  if (published !== null) {
    return [
      ...lines,
      `${prefix}the pnpm strict-peer install is not repeated for the published packages`,
    ];
  }
  if (!pnpmAvailable(app)) {
    return [...lines, pnpmSkipped()];
  }
  const strict = path.join(root, "umbrella-strict");
  prepareApp(strict, manifest, { umbrella: true });
  return [
    ...lines,
    `${prefix}${checkPnpmStrict(strict, /** @type {Record<string, string>} */ (manifest.overrides))}`,
  ];
}

/**
 * The program that imports the design tokens file by its package name and
 * fails unless it holds the three token sets, each with colour or layer tokens.
 */
const TOKENS_PROBE = `import tokens from "@mapcairn/theme/tokens.json" with { type: "json" };
const sets = ["light", "dark", "global"];
const missing = sets.filter((name) => typeof tokens[name] !== "object");
if (missing.length > 0) {
  throw new Error("tokens.json has no " + missing.join(", ") + " set");
}
if (tokens.light.colour.text.$type !== "color" || tokens.global.layer.toast.$type !== "number") {
  throw new Error("tokens.json does not have the expected tokens");
}`;

/**
 * The headless route: an app that lists only `@mapcairn/core`,
 * `@mapcairn/theme` and `@mapcairn/adapter-maplibre` (and the engine), built from
 * `examples/headless`. The install must hold no React and none of the
 * interface packages (`headlessInstallProblems`, read from the installed
 * lock, not from `npm ls`), and the page must type-check and build with plain
 * Vite, so the guide for the route is shown to work from the packed files.
 *
 * @param {{ root: string, packed: Record<string, string>, published: string | null, versions: Record<string, string> }} input
 * @returns {string[]} One line for each check.
 */
function checkHeadless({ root, packed, published, versions }) {
  const prefix = "headless (core, theme and adapter-maplibre only): ";
  const app = path.join(root, "headless");
  cpSync(HEADLESS_EXAMPLE, app, {
    recursive: true,
    filter: (source) =>
      isHeadlessAppFile(
        path.relative(HEADLESS_EXAMPLE, source).split(path.sep).join("/"),
      ),
  });
  writeFileSync(
    path.join(app, "package.json"),
    `${JSON.stringify(headlessManifest({ tarballs: packed, versions, published }), null, 2)}\n`,
  );
  writeFileSync(path.join(app, ".npmrc"), npmSettings());
  install(app, installFlags({ published }));
  const installed = JSON.parse(
    readFileSync(path.join(app, "node_modules", ".package-lock.json"), "utf8"),
  );
  const problems = headlessInstallProblems(installed.packages);
  if (problems.length > 0) {
    throw new Error(problems.join("\n"));
  }
  const tsc = path.join(app, "node_modules", "typescript", "bin", "tsc");
  runNode("tsc (headless example)", [tsc, "-p", "tsconfig.json"], app);
  const vite = path.join(app, "node_modules", "vite", "bin", "vite.js");
  runNode("vite build (headless example)", [vite, "build"], app);
  const lines = [
    `${prefix}npm install: ok, with no React and no interface package`,
    `${prefix}tsc and vite build of examples/headless: ok`,
  ];
  if (published === null) {
    // Through the package's exports map, as a build script reads it. An
    // earlier release has no such file, so the published check leaves it out.
    runNode(
      "read @mapcairn/theme/tokens.json (headless example)",
      ["--input-type=module", "-e", TOKENS_PROBE],
      app,
    );
    lines.push(`${prefix}@mapcairn/theme/tokens.json imports as JSON: ok`);
  }
  return [...lines, ...drawHeadless(app, prefix)];
}

/**
 * Draws the built headless page in Chromium under the README's policy line
 * and works its keyboard (`headlessRun.mjs`). Skips and fails as
 * `checkRealMap` does.
 *
 * @param {string} app The installed and built headless app.
 * @param {string} prefix Put before each line of the report.
 * @returns {string[]} One line for each check.
 */
function drawHeadless(app, prefix) {
  const executable = chromiumExecutable(REPO);
  const plan = browserLegPlan({
    playwright: playwrightAvailable(REPO),
    executable,
  });
  if (plan.action === "fail") {
    throw new Error(plan.message);
  }
  if (plan.action === "skip") {
    return [`${prefix}${plan.line}`];
  }
  const { policy } = readmeQuickstart(
    readFileSync(path.join(REPO, "README.md"), "utf8"),
  );
  const policyFile = path.join(app, "headless-policy.txt");
  writeFileSync(policyFile, policy);
  const lines = JSON.parse(
    runNode(
      "draw examples/headless in Chromium",
      [
        path.join(REPO, "scripts", "release", "headlessRun.mjs"),
        path.join(app, "dist"),
        String(executable),
        policyFile,
      ],
      app,
      BROWSER_TIMEOUT,
    ),
  );
  return lines.map((line) => `${prefix}in Chromium, ${line}`);
}

/**
 * The check that a copy of `core` at another version beside the adapter is
 * refused. The adapter takes `core` as an exact peer, so npm must fail the
 * install with `ERESOLVE` naming `@mapcairn/core`, where it once installed a
 * second copy and said nothing. It always runs on the packed tarballs, and a
 * later change to the range policy cannot regress it unseen.
 *
 * @param {{ root: string, packed: Record<string, string>, published: string | null, versions: Record<string, string> }} input
 * @returns {string[]} The line for the check, or the line that says it was skipped.
 */
function checkPeers({ root, packed, published, versions }) {
  const prefix = "core at another version beside adapter-maplibre: ";
  if (published !== null) {
    return [
      `${prefix}not repeated for the published packages; it needs the tarballs`,
    ];
  }
  const manifestText = readTarballFile(
    path.join(root, "tarballs", packed[UMBRELLA_PACKAGE]),
    "package.json",
  );
  const version = JSON.parse(manifestText ?? "{}").version;
  if (typeof version !== "string") {
    throw new Error(
      `The ${UMBRELLA_PACKAGE} tarball has no package.json with a version, so the other version of core cannot be made.`,
    );
  }
  const started = Date.now();
  const other = path.join(root, "other-core");
  mkdirSync(other);
  writeFileSync(
    path.join(other, "package.json"),
    `${JSON.stringify(otherCoreManifest(version), null, 2)}\n`,
  );
  const app = path.join(root, "peers");
  mkdirSync(app);
  writeFileSync(
    path.join(app, "package.json"),
    `${JSON.stringify(mismatchManifest({ tarballs: packed, versions, otherCore: "file:../other-core" }), null, 2)}\n`,
  );
  writeFileSync(path.join(app, ".npmrc"), npmSettings());
  const result = runNpm(
    ["install", "--no-audit", "--no-fund", "--ignore-scripts"],
    { cwd: app },
  );
  const problems = peerMismatchProblems(result, version);
  if (problems.length > 0) {
    throw new Error(problems.join("\n"));
  }
  const seconds = ((Date.now() - started) / MILLISECONDS).toFixed(1);
  return [
    `${prefix}npm refuses the install with ERESOLVE, naming @mapcairn/core: ok (${seconds} seconds)`,
  ];
}

/**
 * The check for an app that lists the umbrella and also `core`, `map` and the
 * adapter directly, at the umbrella's version, as the documents tell a host
 * that merges a declaration. It must install one copy of each package, so the
 * umbrella's `defineMapCairnElement` is the one from `@mapcairn/map`, the adapter factory
 * at the umbrella's subpath is the one from `@mapcairn/adapter-maplibre`, a
 * provider from one renders a component from the other, and a service merged
 * into `core` must be visible through the umbrella's types.
 *
 * @param {{ root: string, packed: Record<string, string>, published: string | null, versions: Record<string, string> }} input
 * @returns {string[]} One line for each check.
 */
function checkMixed({ root, packed, published, versions }) {
  const prefix = `umbrella with core, map and adapter-maplibre listed too: `;
  const app = path.join(root, "mixed");
  mkdirSync(path.join(app, "src"), { recursive: true });
  cpSync(MIXED_FIXTURE, app, { recursive: true });
  copyFileSync(
    path.join(FIXTURE, "src", "merging.ts"),
    path.join(app, "src", "merging.ts"),
  );
  copyFileSync(
    path.join(FIXTURE, "tsconfig.json"),
    path.join(app, "tsconfig.json"),
  );
  const manifest = manifestListing({
    packed,
    published,
    versions,
    direct: [UMBRELLA_PACKAGE, "core", "map", ...SUBPATH_ONLY_PACKAGES],
  });
  writeFileSync(
    path.join(app, "package.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  writeFileSync(path.join(app, ".npmrc"), npmSettings());
  install(app, installFlags({ published }));
  const scope = path.join(app, "node_modules", "@mapcairn");
  for (const installed of readdirSync(scope)) {
    const nested = path.join(scope, installed, "node_modules");
    if (existsSync(nested)) {
      throw new Error(
        `@mapcairn/${installed} installed its own copies of ${readdirSync(nested).join(", ")}, so a host gets two of each.`,
      );
    }
  }
  const answer = JSON.parse(runNode("mixed render", ["mixed.mjs"], app));
  const absent = missingLandmarks(answer.html);
  if (absent.length > 0) {
    throw new Error(`The mixed render lacks: ${absent.join(", ")}`);
  }
  if (!(answer.sameChrome && answer.sameServices && answer.sameAdapter)) {
    throw new Error(
      "The umbrella and the package it re-exports are two copies, not one.",
    );
  }
  const tsc = path.join(app, "node_modules", "typescript", "bin", "tsc");
  runNode(
    "tsc (mixed)",
    [
      tsc,
      "-p",
      "tsconfig.json",
      "--module",
      "esnext",
      "--moduleResolution",
      "bundler",
    ],
    app,
  );
  return [
    `${prefix}one copy of each package, the adapter factory the same function at both names, and a render across the two: ok`,
    `${prefix}a service merged into core is visible through the umbrella's types: ok`,
  ];
}

/**
 * Decides whether the upgrade leg runs, and runs it: it needs the version the
 * tarballs hold, the latest published release, and the release notes of the
 * packed version (`CHANGELOG.md`, the text the GitHub Release carries).
 *
 * @param {{ root: string, packed: Record<string, string>, versions: Record<string, string>, upgradeFrom: string | null }} input
 * @returns {string[]} One line for each check, or the one line that says it was skipped.
 */
function runUpgradeLeg({ root, packed, versions, upgradeFrom }) {
  const manifest = JSON.parse(
    readTarballFile(
      path.join(root, "tarballs", packed[UMBRELLA_PACKAGE]),
      "package.json",
    ) ?? "{}",
  );
  const plan = upgradePlan({
    packed: manifest.version,
    latest:
      upgradeFrom === null
        ? latestPublished(`@mapcairn/${UMBRELLA_PACKAGE}`, REPO)
        : null,
    from: upgradeFrom,
  });
  if (plan.action === "skip") {
    return [plan.line];
  }
  const releaseNotes = extractNotes(
    readFileSync(path.join(REPO, "CHANGELOG.md"), "utf8"),
    plan.to,
  );
  const started = Date.now();
  const lines = checkUpgrade({
    root,
    packed,
    versions,
    plan,
    notes: migrationNotes(releaseNotes ?? ""),
  });
  const seconds = Math.round((Date.now() - started) / MILLISECONDS);
  return [
    ...lines,
    `upgrade from ${plan.from} to ${plan.to}: took ${seconds} seconds${releaseNotes === null ? `; CHANGELOG.md has no section for ${plan.to}, so no notes covered a break` : ""}`,
  ];
}

/**
 * Runs every check and returns one line for each. With `published`, it
 * installs that version of the five packages from the registry instead of
 * packing the repository's, skips the pnpm install, and audits the
 * signatures of what it installed. The Yarn and Bun installs are skipped
 * for the published packages too, because their three-day release age would
 * refuse a release made today; with `tarballs` they run on the tarballs.
 *
 * @param {{ published?: string | null, tarballs?: string | null, upgradeFrom?: string | null, integrities?: Record<string, string | undefined> }} [options] `integrities` is the registry's `dist.integrity` of each SDK package, required with `published`. `tarballs` is a folder of the four packed tarballs to check, copied so the originals are untouched; without it the packages are packed here. `upgradeFrom` is the published version the upgrade leg starts from, instead of the latest release, and runs it even when the packed version is not newer.
 * @returns {string[]} What was checked, and what was skipped and why.
 */
export function runConsumerCheck({
  published = null,
  tarballs = null,
  upgradeFrom = null,
  integrities = {},
} = {}) {
  if (published !== null && Object.keys(integrities).length === 0) {
    throw new Error(
      "A published check needs the registry's integrity of each package.",
    );
  }
  const report = [];
  /** @type {string[]} */
  const auditLines = [];
  publishedGate =
    published === null
      ? null
      : (checked) => {
          auditLines.push(auditSignatures(checked));
          assertInstalledVersion(checked, published, integrities);
        };
  const root = mkdtempSync(path.join(tmpdir(), "mapcairn-consumer-"));
  if (realpathSync(root).startsWith(realpathSync(REPO) + path.sep)) {
    throw new Error("The temporary folder is inside the repository.");
  }
  try {
    const versions = lockedToolVersions(REPO);
    /** @type {Record<string, unknown>} */
    let manifest;
    /** @type {Record<string, string>} */
    let packed = {};
    if (published === null) {
      const copies = path.join(root, "tarballs");
      mkdirSync(copies);
      if (tarballs === null) {
        packed = packTarballs(copies);
        report.push(`packed ${Object.keys(packed).length} tarballs`);
      } else {
        packed = findTarballs(readdirSync(tarballs));
        for (const file of Object.values(packed)) {
          copyFileSync(path.join(tarballs, file), path.join(copies, file));
        }
        report.push(
          `using the ${Object.keys(packed).length} tarballs in the release folder`,
        );
      }
      manifest = consumerManifest({ tarballs: packed, versions });
    } else {
      manifest = publishedManifest({ version: published, versions });
    }

    const app = path.join(root, "app");
    prepareApp(app, manifest);
    install(app, installFlags({ published }));
    report.push(
      published === null
        ? "npm install: ok"
        : `npm install of the published ${published}: ok`,
    );
    if (published !== null) {
      report.push(auditLines[0]);
    }

    report.push(...checkApp(app));

    const legacy = path.join(root, "legacy");
    prepareApp(legacy, manifest);
    install(legacy, installFlags({ published, extra: ["--legacy-peer-deps"] }));
    const legacyMissing = missingLandmarks(renderPlain(legacy).html);
    if (legacyMissing.length > 0) {
      throw new Error(
        `--legacy-peer-deps render lacks: ${legacyMissing.join(", ")}`,
      );
    }
    report.push("npm install --legacy-peer-deps and plain Node render: ok");

    if (published !== null) {
      report.push(
        "the pnpm strict-peer install is not repeated for the published packages; the pull request's own check did it",
      );
    } else if (pnpmAvailable(app)) {
      const strict = path.join(root, "strict");
      prepareApp(strict, manifest);
      report.push(
        checkPnpmStrict(
          strict,
          /** @type {Record<string, string>} */ (manifest.overrides),
        ),
      );
    } else {
      report.push(pnpmSkipped());
    }

    const yarn = path.join(root, "yarn");
    prepareApp(yarn, manifest);
    report.push(
      publishedLegSkip("Yarn", published) ?? checkYarn(yarn, manifest),
    );

    const bun = path.join(root, "bun");
    prepareApp(bun, manifest);
    report.push(publishedLegSkip("Bun", published) ?? checkBun(bun));

    report.push(
      ...checkUmbrella({ root, packed, published, versions }),
      ...checkMixed({ root, packed, published, versions }),
      ...checkHeadless({ root, packed, published, versions }),
      ...checkPeers({ root, packed, published, versions }),
    );
    if (published === null) {
      report.push(...runUpgradeLeg({ root, packed, versions, upgradeFrom }));
    }
  } finally {
    publishedGate = null;
    rmSync(root, REMOVE_OPTIONS);
  }
  return report;
}

if (isEntryPoint(import.meta.url)) {
  try {
    const flag = process.argv.indexOf("--tarballs");
    const folder = flag === -1 ? null : (process.argv[flag + 1] ?? null);
    for (const line of runConsumerCheck({
      tarballs: folder === null ? null : path.resolve(folder),
      upgradeFrom: upgradeFromArgument(process.argv.slice(2)),
    })) {
      console.log(line);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
