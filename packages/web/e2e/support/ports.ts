// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/** The ports the three servers of an e2e run listen on, as the text the variables hold. */
export interface E2ePorts {
  /** The host's end-to-end build. */
  readonly host: string;
  /** The browser-route pages and bundle. */
  readonly browser: string;
  /** The component-states fixture. */
  readonly fixture: string;
}

const DEFAULTS: E2ePorts = { host: "4173", browser: "4892", fixture: "4894" };
const BROWSER_OFFSET = 10;
const FIXTURE_OFFSET = 20;
const MAX_PORT = 65_535;

/** The variables the ports are read from. */
export interface E2ePortEnv {
  readonly MAPCAIRN_E2E_PORT?: string;
  readonly MAPCAIRN_BROWSER_E2E_PORT?: string;
  readonly MAPCAIRN_FIXTURE_PORT?: string;
}

/**
 * The ports for one run. Unset, they are the fixed defaults that CI uses. When
 * `MAPCAIRN_E2E_PORT` is set, the browser-route and fixture servers sit ten and
 * twenty ports above it, so a second run on a host port in the same block of ten
 * shares no port with the first; `MAPCAIRN_BROWSER_E2E_PORT` and
 * `MAPCAIRN_FIXTURE_PORT` still win when they are set.
 *
 * @throws when `MAPCAIRN_E2E_PORT` is not a port number that leaves room for the
 * two derived ports.
 */
export function e2ePorts(env: E2ePortEnv): E2ePorts {
  const base = env.MAPCAIRN_E2E_PORT;
  if (!base) {
    return {
      host: DEFAULTS.host,
      browser: env.MAPCAIRN_BROWSER_E2E_PORT || DEFAULTS.browser,
      fixture: env.MAPCAIRN_FIXTURE_PORT || DEFAULTS.fixture,
    };
  }
  const host = Number(base);
  if (!/^\d+$/.test(base) || host + FIXTURE_OFFSET > MAX_PORT) {
    throw new Error(
      `MAPCAIRN_E2E_PORT must be a port number up to ${MAX_PORT - FIXTURE_OFFSET}, got "${base}".`,
    );
  }
  return {
    host: base,
    browser: env.MAPCAIRN_BROWSER_E2E_PORT || String(host + BROWSER_OFFSET),
    fixture: env.MAPCAIRN_FIXTURE_PORT || String(host + FIXTURE_OFFSET),
  };
}
