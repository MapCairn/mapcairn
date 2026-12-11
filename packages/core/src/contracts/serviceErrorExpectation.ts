// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect } from "vitest";
import { ServiceError } from "../ports/errors";

/**
 * Checks what every contract suite requires of a port's request error: it is
 * the port's own error class, a {@link ServiceError} of the `kind` asked for,
 * and its `status` is either absent or a whole number, never a URL or text.
 *
 * @internal
 */
export function expectServiceError(
  error: unknown,
  errorClass: new (kind: never) => ServiceError,
  kind: string,
): void {
  expect(error).toBeInstanceOf(errorClass);
  expect(error).toBeInstanceOf(ServiceError);
  const { kind: actual, status } = error as ServiceError;
  expect(actual).toBe(kind);
  if (status !== undefined) {
    expect(Number.isInteger(status)).toBe(true);
  }
}
