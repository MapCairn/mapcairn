// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { withRequestHook } from "./requestHook";

const BASE: RequestInit = {
  headers: { Accept: "application/json" },
  credentials: "omit",
  referrerPolicy: "no-referrer",
};

describe("withRequestHook", () => {
  it("returns the base init as it is when there is no hook", async () => {
    expect(await withRequestHook(undefined, "https://a.test/", BASE)).toBe(
      BASE,
    );
  });

  it("returns the base init's values when the hook gives nothing", async () => {
    expect(
      await withRequestHook(() => undefined, "https://a.test/", BASE),
    ).toEqual(BASE);
  });

  it("adds headers, replacing one of the same name in any case", async () => {
    const init = await withRequestHook(
      () => ({ headers: { accept: "text/plain", Authorization: "Bearer t" } }),
      "https://a.test/",
      BASE,
    );
    const headers = new Headers(init.headers);
    expect(headers.get("accept")).toBe("text/plain");
    expect(headers.get("authorization")).toBe("Bearer t");
  });

  it("replaces the credentials mode and leaves the rest of the init", async () => {
    const init = await withRequestHook(
      () => ({ credentials: "include" }),
      "https://a.test/",
      BASE,
    );
    expect(init).toMatchObject({
      credentials: "include",
      referrerPolicy: "no-referrer",
    });
  });

  it("copes with a base init that has no headers", async () => {
    const init = await withRequestHook(
      () => ({ headers: { "X-Key": "k" } }),
      "https://a.test/",
      {},
    );
    expect(new Headers(init.headers).get("x-key")).toBe("k");
  });
});
