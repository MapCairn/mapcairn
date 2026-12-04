// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * Turns anything thrown into text for a log line. Logging the value itself
 * would show an object as `[object Object]` in Workers Logs.
 * @remarks An `Error` gives its stack, or `name: message` without one. Any
 *   other value gives its JSON, or `String(value)` when JSON cannot hold it.
 */
export function describeServerError(error: unknown): string {
  if (error instanceof Error) {
    return error.stack ?? `${error.name}: ${error.message}`;
  }
  if (typeof error === "string") {
    return error;
  }
  try {
    return JSON.stringify(error) ?? String(error);
  } catch {
    return String(error);
  }
}
