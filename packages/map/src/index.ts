// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * The public surface of `@mapcairn/map`: the map element's definition function,
 * its types, and the server skeleton. The interface inside the element is
 * private. Nothing here imports a map engine, and importing it registers no
 * element.
 */
export * from "./chrome/ChromeSkeleton";
export * from "./element";
