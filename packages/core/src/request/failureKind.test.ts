// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { REQUEST_FAILURE_KINDS } from "../ports/errors";
import { failureKindForStatus, isRequestFailureKind } from "./failureKind";

describe("failureKindForStatus", () => {
  it.each([
    [0, "network"],
    [401, "unauthorized"],
    [403, "unauthorized"],
    [429, "rate-limited"],
    [500, "server"],
    [503, "server"],
    [599, "server"],
    [400, "invalid"],
    [404, "invalid"],
    [410, "invalid"],
    [100, "invalid"],
    [304, "invalid"],
  ] as const)("names %i as %s", (status, kind) => {
    expect(failureKindForStatus(status)).toBe(kind);
  });

  it.each([200, 204, 299])("refuses %i, which is a success", (status) => {
    expect(() => failureKindForStatus(status)).toThrow(RangeError);
  });

  it("names every status from 100 to 599 that is not a success, never as network", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 100, max: 599 }), (status) => {
        if (status >= 200 && status < 300) {
          expect(() => failureKindForStatus(status)).toThrow(RangeError);
          return;
        }
        const kind = failureKindForStatus(status);
        expect(REQUEST_FAILURE_KINDS.has(kind)).toBe(true);
        expect(kind).not.toBe("network");
        expect(kind === "server").toBe(status >= 500);
      }),
    );
  });
});

describe("REQUEST_FAILURE_KINDS", () => {
  it("holds the five request failure kinds", () => {
    expect([...REQUEST_FAILURE_KINDS].sort()).toEqual([
      "invalid",
      "network",
      "rate-limited",
      "server",
      "unauthorized",
    ]);
  });

  it.each([
    ["server", true],
    ["aborted", false],
    ["no-route", false],
    ["a-kind-from-a-later-release", false],
  ])("knows %s: %s", (kind, known) => {
    expect(isRequestFailureKind(kind)).toBe(known);
  });
});
