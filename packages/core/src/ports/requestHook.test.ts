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
});
