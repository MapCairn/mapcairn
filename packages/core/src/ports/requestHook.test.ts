// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  type RequestHook,
  RequestHookError,
  resolveRequestHook,
} from "./requestHook";

describe("resolveRequestHook", () => {
  it("returns nothing to add when there is no hook", async () => {
    expect(await resolveRequestHook(undefined, "https://a.test/x")).toEqual({});
  });

  it("gives the hook the URL and nothing else", async () => {
    const seen: unknown[] = [];
    const hook: RequestHook = (request) => {
      seen.push(request);
      return undefined;
    };
    expect(await resolveRequestHook(hook, "https://a.test/x")).toEqual({});
    expect(seen).toEqual([{ url: "https://a.test/x" }]);
  });

  it("awaits a promise and keeps only headers and a valid credentials mode", async () => {
    const hook = async () =>
      ({
        headers: { Authorization: "Bearer t" },
        credentials: "include",
        method: "POST",
        body: "x",
      }) as never;
    expect(await resolveRequestHook(hook, "https://a.test/")).toEqual({
      headers: { Authorization: "Bearer t" },
      credentials: "include",
    });
  });

  it("drops a credentials mode it does not know", async () => {
    const hook = () => ({ credentials: "bogus" }) as never;
    expect(await resolveRequestHook(hook, "https://a.test/")).toEqual({});
  });

  it("calls the hook again for each request", async () => {
    let calls = 0;
    const hook: RequestHook = () => ({
      headers: { "X-Call": String(++calls) },
    });
    await resolveRequestHook(hook, "https://a.test/1");
    expect(await resolveRequestHook(hook, "https://a.test/2")).toEqual({
      headers: { "X-Call": "2" },
    });
  });

  it("replaces a throw or a rejection with a fixed error that holds none of the original", async () => {
    const secret = "s3cret-token";
    for (const hook of [
      () => {
        throw new Error(`bad ${secret}`);
      },
      () => Promise.reject(new Error(`bad ${secret}`)),
    ] as RequestHook[]) {
      const error = await resolveRequestHook(hook, "https://a.test/").catch(
        (caught: unknown) => caught,
      );
      expect(error).toBeInstanceOf(RequestHookError);
      const { message, stack, cause } = error as Error;
      expect(`${message} ${stack} ${String(cause)}`).not.toContain(secret);
      expect(cause).toBeUndefined();
    }
  });

  const SECRET = "tok-9f2c1e-secret";

  it.each([
    ["a newline in a value", { Authorization: `Bearer ${SECRET}\n` }],
    ["a carriage return in a value", { "X-Key": `${SECRET}\r\nX-Evil: 1` }],
    ["a character past Latin-1 in a value", { "X-Key": `${SECRET}\u2603` }],
    ["a non-Latin-1 name", { [`X-${SECRET}\u00e9\u2603`]: "v" }],
    ["a name with a space", { [`X Key ${SECRET}`]: "v" }],
    ["an empty name", { "": SECRET }],
    ["a value that is not a string", { "X-Key": 5 as never }],
  ])(
    "fails with the fixed error, holding no value, for %s",
    async (_label, headers) => {
      const error = await resolveRequestHook(
        () => ({ headers }),
        "https://a.test/",
      ).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(RequestHookError);
      const { message, stack, cause } = error as Error;
      expect(`${message} ${stack} ${String(cause)}`).not.toContain(SECRET);
      expect(cause).toBeUndefined();
    },
  );

  it.each([
    ["a Headers instance", () => new Headers({ "X-Key": SECRET })],
    ["an array", () => [["X-Key", SECRET]]],
    ["a string", () => SECRET],
  ])(
    "fails with the fixed error for headers that are %s",
    async (_label, make) => {
      const error = await resolveRequestHook(
        () => ({ headers: make() as never }),
        "https://a.test/",
      ).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(RequestHookError);
      expect(
        `${(error as Error).message} ${(error as Error).stack}`,
      ).not.toContain(SECRET);
    },
  );

  it("accepts a null-prototype record and a Latin-1 value", async () => {
    const headers = Object.assign(Object.create(null), {
      "X-Key": "caf\u00e9",
    });
    expect(
      await resolveRequestHook(() => ({ headers }), "https://a.test/"),
    ).toEqual({ headers });
  });
});
