// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { BeaconErrorReporter } from "../adapters/errorReporting/BeaconErrorReporter";

/**
 * The one reporter for this page load, created on first use. Sharing it
 * keeps de-duplication and the per-page cap across the window listeners. On
 * the server it is never asked to send anything, since it does nothing
 * without a window.
 */
let pageReporter: BeaconErrorReporter | undefined;

function getPageReporter(): BeaconErrorReporter {
  pageReporter ??= new BeaconErrorReporter();
  return pageReporter;
}

/**
 * Starts reporting uncaught client errors and unhandled rejections to
 * `/log-error`. Called once from the browser module of each page the Worker renders
 * (`host/startHostPage.ts`, `host/startMapPage.ts`).
 * @returns A function that stops reporting.
 */
export function installErrorReporting(): () => void {
  return getPageReporter().install();
}
