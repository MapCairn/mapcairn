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
      headers: { authorization: "Bearer t" },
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
      headers: { "x-call": "2" },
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
    ).toEqual({ headers: { "x-key": "caf\u00e9" } });
  });

  describe("a hostile hook result", () => {
    const fail = async (hook: RequestHook) => {
      const error = await resolveRequestHook(hook, "https://a.test/").catch(
        (caught: unknown) => caught,
      );
      expect(error).toBeInstanceOf(RequestHookError);
      const { message, stack, cause } = error as Error;
      expect(`${message} ${stack} ${String(cause)}`).not.toContain(SECRET);
      expect(cause).toBeUndefined();
    };
    const hostile = (message: string) => () => {
      throw new Error(`${message} ${SECRET}`);
    };

    it("fails with the fixed error for a throwing headers getter", async () => {
      await fail(() =>
        Object.defineProperty({}, "headers", {
          get: hostile("headers"),
          enumerable: true,
        }),
      );
    });

    it("fails with the fixed error for a throwing credentials getter", async () => {
      await fail(() =>
        Object.defineProperty({}, "credentials", {
          get: hostile("credentials"),
          enumerable: true,
        }),
      );
    });

    it("fails with the fixed error for a throwing per-header getter", async () => {
      await fail(() => ({
        headers: Object.defineProperty({}, "X-Key", {
          get: hostile("value"),
          enumerable: true,
        }),
      }));
    });

    it("reads each header value once, so a getter cannot pass the check and then change", async () => {
      let reads = 0;
      const headers = Object.defineProperty({}, "X-Key", {
        get: () => (++reads === 1 ? "ok" : `${SECRET}\r\nX-Evil: 1`),
        enumerable: true,
      });
      const result = await resolveRequestHook(
        () => ({ headers }),
        "https://a.test/",
      );
      expect(reads).toBe(1);
      expect(result).toEqual({ headers: { "x-key": "ok" } });
      expect(result.headers).not.toBe(headers);
      expect(Object.getPrototypeOf(result.headers)).toBeNull();
    });

    it("reads headers and credentials once each", async () => {
      let reads = 0;
      const result = Object.defineProperties(
        {},
        {
          headers: {
            get: () => {
              reads += 1;
              return { "X-Key": "k" };
            },
            enumerable: true,
          },
          credentials: {
            get: () => {
              reads += 1;
              return "include";
            },
            enumerable: true,
          },
        },
      );
      await resolveRequestHook(() => result, "https://a.test/");
      expect(reads).toBe(2);
    });

    it("fails with the fixed error for a Proxy whose traps throw", async () => {
      const trap = hostile("trap");
      for (const handler of [
        { getPrototypeOf: trap },
        { ownKeys: trap, getPrototypeOf: () => Object.prototype },
      ]) {
        await fail(() => ({ headers: new Proxy({}, handler) }));
      }
    });

    it("settles once for a thenable that settles twice", async () => {
      const thenable = {
        // biome-ignore lint/suspicious/noThenProperty: the test needs a thenable that settles twice
        then(resolve: (value: unknown) => void) {
          resolve({ headers: { "X-Key": "first" } });
          resolve({ headers: { "X-Key": `${SECRET}\n` } });
        },
      };

      expect(
        await resolveRequestHook(() => thenable as never, "https://a.test/"),
      ).toEqual({ headers: { "x-key": "first" } });
    });

    it("lower-cases names, so two spellings are one header", async () => {
      const result = await resolveRequestHook(
        () => ({ headers: { Authorization: "a", authorization: "b" } }),
        "https://a.test/",
      );
      expect(result.headers).toEqual({ authorization: "b" });
    });

    it("keeps no header that is inherited or not enumerable", async () => {
      const headers = Object.defineProperty({ "X-Key": "k" }, "X-Hidden", {
        value: SECRET,
        enumerable: false,
      });
      expect(
        await resolveRequestHook(() => ({ headers }), "https://a.test/"),
      ).toEqual({ headers: { "x-key": "k" } });
    });
  });
});
