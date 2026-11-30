// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * The pure parts of the consumer check's interface chunk leg (`chunkRun.mjs`):
 * which built file holds the part of the interface that is fetched apart, how
 * the server's skeleton is put into the page, whether the leg runs, and what
 * each of the three runs (the file served, held back and refused) must have
 * seen. They are kept apart so unit tests can cover them without a browser.
 */

/** The reason a map element reports when that part of its interface does not load. */
export const INTERFACE_LOAD_FAILED = "interface-load-failed";

/** The built chunk the private elements are fetched in: `elements.ts` of `map`, hashed by the bundler. */
const INTERFACE_CHUNK = /^elements-[\w-]+\.js$/;

/**
 * Finds the chunk a map element fetches apart in the file names of a built app.
 *
 * @param {string[]} files The names of the built page's assets.
 * @returns {string} The chunk's file name.
 * @throws When there is not exactly one.
 */
export function interfaceChunk(files) {
  const found = files.filter((file) => INTERFACE_CHUNK.test(file));
  if (found.length > 1) {
    throw new Error(
      `more than one interface chunk in the build: ${found.join(", ")}`,
    );
  }
  if (found.length === 0) {
    throw new Error(
      `no interface chunk (elements-*.js) in the build: ${files.join(", ")}`,
    );
  }
  return found[0];
}

/**
 * Whether a request is for the interface chunk.
 *
 * @param {string} url
 * @param {string} chunk The file name from {@link interfaceChunk}.
 * @returns {boolean}
 */
export function isInterfaceChunkUrl(url, chunk) {
  try {
    return new URL(url).pathname.endsWith(`/${chunk}`);
  } catch {
    return false;
  }
}

/**
 * Whether the leg runs. The packed packages always do, so a change that takes
 * the interface file away fails the leg instead of skipping it. A published
 * release from before the interface was fetched apart has no such file, and
 * the leg has nothing to hold back or refuse there.
 *
 * @param {{ published: string | null, hasElements: boolean }} input
 *   `published` is the version under check, or null for the packed packages;
 *   `hasElements` is whether `@mapcairn/map` ships `dist/lit/elements.js`.
 * @returns {{ action: "run" } | { action: "skip", line: string }}
 */
export function chunkPlan({ published, hasElements }) {
  if (published !== null && !hasElements) {
    return {
      action: "skip",
      line: `interface chunk in Chromium skipped: ${published} fetches no part of its interface apart`,
    };
  }
  return { action: "run" };
}

/** The empty element the page's script finds beside the map's place. */
const EMPTY_ROOT = '<div id="root"></div>';

/**
 * Puts the server's markup into the built page, as a server does.
 *
 * @param {string} page The built `index.html`.
 * @param {string} markup What the server rendered.
 * @returns {string}
 * @throws When the page has no empty root to fill.
 */
export function splice(page, markup) {
  if (!page.includes(EMPTY_ROOT)) {
    throw new Error(`the built page has no empty root (${EMPTY_ROOT})`);
  }
  return page.replace(EMPTY_ROOT, () => `<div id="root">${markup}</div>`);
}

/**
 * @param {number} skeletons How many copies of the server's skeleton the page holds.
 * @returns {string[]}
 */
function skeletonProblems(skeletons) {
  return skeletons === 1
    ? []
    : [`the page holds ${skeletons} copies of the server's skeleton, not one`];
}

/**
 * The problems with a run where the file was served: one map region and one
 * canvas draw, and the server's skeleton is left as it was sent.
 *
 * @param {{ hosts: number, canvases: number, notices: number, skeletons: number }} seen
 * @returns {string[]}
 */
export function servedProblems({ hosts, canvases, notices, skeletons }) {
  return [
    ...(hosts === 1 ? [] : [`the page has ${hosts} map regions, not one`]),
    ...(canvases === 1
      ? []
      : [`the page has ${canvases} map canvases, not one`]),
    ...(notices === 0 ? [] : ["the map showed a failure notice"]),
    ...skeletonProblems(skeletons),
  ];
}

/**
 * The problems with a run where the file was held back, then let through: the
 * element draws nothing and no failure meanwhile, and one map when it arrives.
 *
 * @param {{ hostsWhileHeld: number, noticesWhileHeld: number, skeletonsWhileHeld: number, hostsAfter: number, canvasesAfter: number }} seen
 * @returns {string[]}
 */
export function heldProblems({
  hostsWhileHeld,
  noticesWhileHeld,
  skeletonsWhileHeld,
  hostsAfter,
  canvasesAfter,
}) {
  return [
    ...(hostsWhileHeld === 0
      ? []
      : [
          "the element drew a map region while its interface file was held back",
        ]),
    ...(noticesWhileHeld === 0
      ? []
      : [
          "the element showed the failure notice while the interface file was only held back",
        ]),
    ...skeletonProblems(skeletonsWhileHeld),
    ...(hostsAfter === 1
      ? []
      : [
          `the page has ${hostsAfter} map regions after the file arrived, not one`,
        ]),
    ...(canvasesAfter === 1
      ? []
      : [
          `the page has ${canvasesAfter} map canvases after the file arrived, not one`,
        ]),
  ];
}

/**
 * The problems with a run where the file was refused: the notice stands in the
 * map's place, no map is drawn, and the host is told once, with the reason
 * that is not about the basemap.
 *
 * @param {{ notices: number, canvases: number, skeletons: number, errors: string[] }} seen
 * @returns {string[]}
 */
export function refusedProblems({ notices, canvases, skeletons, errors }) {
  const told = errors.length === 1 && errors[0] === INTERFACE_LOAD_FAILED;
  return [
    ...(notices === 1
      ? []
      : [`the page has ${notices} failure notices, not one`]),
    ...(canvases === 0 ? [] : ["a map was drawn beside the failure notice"]),
    ...skeletonProblems(skeletons),
    ...(told
      ? []
      : [
          `mapcairn-error reported ${errors.join(", ") || "nothing"}, not ${INTERFACE_LOAD_FAILED} once`,
        ]),
  ];
}
