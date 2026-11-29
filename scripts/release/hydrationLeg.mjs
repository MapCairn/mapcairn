// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * The pure parts of the consumer check's hydration leg (`hydrationRun.mjs`):
 * which built file holds the part of the interface that is fetched apart, how
 * the server's markup is put into the page, and what each of the three runs
 * (the file served, held back and refused) must have seen. They are kept apart
 * so unit tests can cover them without a browser.
 */

/** The reason a `MapView` reports when that part of its interface does not load. */
export const INTERFACE_LOAD_FAILED = "interface-load-failed";

/** What a failure notice must do with focus, in the words of a failed run. */
export const INTERFACE_NOTICE_FOCUS = {
  taken:
    "focus was inside the view that the failure notice replaced, and the notice did not take it",
  kept: "focus was outside the view, and the failure notice took it or it was lost",
};

/** The built chunk the private elements are fetched in: `elements.ts` of `map`, hashed by the bundler. */
const INTERFACE_CHUNK = /^elements-[\w-]+\.js$/;

/**
 * Finds the chunk a `MapView` fetches apart in the file names of a built app.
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
export function hydrationPlan({ published, hasElements }) {
  if (published !== null && !hasElements) {
    return {
      action: "skip",
      line: `hydration in Chromium skipped: ${published} fetches no part of its interface apart`,
    };
  }
  return { action: "run" };
}

/** The empty element the page's script hydrates. */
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
 * @param {number} groups How many segmented controls the page holds.
 * @returns {string[]}
 */
function arrivedProblems(groups) {
  return groups === 1
    ? []
    : [
        `the segmented control was drawn ${groups} times after the interface file arrived, not once`,
      ];
}

/**
 * The problems with a run where the file was served: the server's region and
 * its one map are kept, and the control appears once.
 *
 * @param {{ hosts: number, canvases: number, groups: number, sameRegion: boolean }} seen
 * @returns {string[]}
 */
export function servedProblems({ hosts, canvases, groups, sameRegion }) {
  return [
    ...(sameRegion
      ? []
      : ["the server's map region was replaced during hydration"]),
    ...(hosts === 1 ? [] : [`the page has ${hosts} map regions, not one`]),
    ...(canvases === 1
      ? []
      : [`the page has ${canvases} map canvases, not one`]),
    ...arrivedProblems(groups),
  ];
}

/**
 * The problems with a run where the file was held back, then let through: the
 * server-drawn map works meanwhile, with no control and no notice, and is the
 * same map when the control arrives.
 *
 * @param {{ groupsWhileHeld: number, canvasesWhileHeld: number, failedWhileHeld: boolean, groupsAfter: number, canvasesAfter: number, sameRegion: boolean }} seen
 * @returns {string[]}
 */
export function heldProblems({
  groupsWhileHeld,
  canvasesWhileHeld,
  failedWhileHeld,
  groupsAfter,
  canvasesAfter,
  sameRegion,
}) {
  return [
    ...(groupsWhileHeld === 0
      ? []
      : ["the segmented control was drawn while its file was held back"]),
    ...(canvasesWhileHeld === 1
      ? []
      : ["the map was not drawn while the interface file was held back"]),
    ...(failedWhileHeld
      ? [
          "the view showed the failure notice while the interface file was only held back",
        ]
      : []),
    ...(sameRegion
      ? []
      : ["the map region was replaced when the interface file arrived"]),
    ...(canvasesAfter === 1
      ? []
      : [
          `the page has ${canvasesAfter} map canvases after the file arrived, not one`,
        ]),
    ...arrivedProblems(groupsAfter),
  ];
}

/**
 * The problems with a run where the file was refused after the view had been
 * drawn: the notice replaces the view, takes focus only when the focused
 * element went with the view, and the host is told once and with the reason
 * that is not about the basemap.
 *
 * @param {{ focusWasInside: boolean, notices: number, canvases: number, groups: number, focusOnNotice: boolean, focusStayed: boolean, engineErrors: string[] }} seen
 * @returns {string[]}
 */
export function refusedProblems({
  focusWasInside,
  notices,
  canvases,
  groups,
  focusOnNotice,
  focusStayed,
  engineErrors,
}) {
  const told =
    engineErrors.length === 1 && engineErrors[0] === INTERFACE_LOAD_FAILED;
  const focusOk = focusWasInside
    ? focusOnNotice
    : focusStayed && !focusOnNotice;
  const focusProblem = focusWasInside
    ? INTERFACE_NOTICE_FOCUS.taken
    : INTERFACE_NOTICE_FOCUS.kept;
  return [
    ...(notices === 1
      ? []
      : [`the page has ${notices} failure notices, not one`]),
    ...(canvases === 0
      ? []
      : ["a map was left drawn beside the failure notice"]),
    ...(groups === 0
      ? []
      : ["a segmented control was left beside the failure notice"]),
    ...(focusOk ? [] : [focusProblem]),
    ...(told
      ? []
      : [
          `onEngineError reported ${engineErrors.join(", ") || "nothing"}, not ${INTERFACE_LOAD_FAILED} once`,
        ]),
  ];
}
