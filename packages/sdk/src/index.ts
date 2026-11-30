// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * The whole SDK from one import: every export of `@mapcairn/core`,
 * `@mapcairn/map` and `@mapcairn/theme`.
 *
 * A name that two of those packages declare fails `tsc` until an explicit
 * export here decides it.
 *
 * The contract suites in `@mapcairn/core/contracts` import a test runner and
 * are reachable only from `@mapcairn/sdk/core/contracts`.
 */
export * from "@mapcairn/core";
export * from "@mapcairn/map";
export * from "@mapcairn/theme";
