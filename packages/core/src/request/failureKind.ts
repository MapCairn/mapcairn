// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  REQUEST_FAILURE_KINDS,
  type RequestFailureKind,
} from "../ports/errors";

/**
 * Whether a kind is one of the {@link REQUEST_FAILURE_KINDS} this release knows.
 *
 * @internal
 */
export function isRequestFailureKind(kind: string): kind is RequestFailureKind {
  return (REQUEST_FAILURE_KINDS as ReadonlySet<string>).has(kind);
}

/** No HTTP answer at all, as `fetch` reports a response it could not read. */
const NO_STATUS = 0;
const SUCCESS_MIN = 200;
const SUCCESS_MAX = 299;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_TOO_MANY_REQUESTS = 429;
const SERVER_MIN = 500;
const SERVER_MAX = 599;

/**
 * The kind for an HTTP status that is not a success: 401 and 403 are
 * `unauthorized`, 429 `rate-limited`, 5xx `server`, and every other status
 * `invalid`, including 400, 404, 1xx and a 3xx that reached the caller.
 * Status 0, which `fetch` gives an opaque or failed response, is `network`:
 * no answer was read.
 *
 * @throws RangeError for a 2xx status, which is not a failure.
 */
export function failureKindForStatus(status: number): RequestFailureKind {
  if (status === NO_STATUS) {
    return "network";
  }
  if (status >= SUCCESS_MIN && status <= SUCCESS_MAX) {
    throw new RangeError(`${status} is a success, not a failure.`);
  }
  if (status === HTTP_UNAUTHORIZED || status === HTTP_FORBIDDEN) {
    return "unauthorized";
  }
  if (status === HTTP_TOO_MANY_REQUESTS) {
    return "rate-limited";
  }
  if (status >= SERVER_MIN && status <= SERVER_MAX) {
    return "server";
  }
  return "invalid";
}
