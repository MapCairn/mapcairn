// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type RequestHook, RequestHookError } from "@mapcairn/core";
import type { RequestTransformFunction } from "maplibre-gl";
import { describe, expect, it, vi } from "vitest";
import { withRequestHook } from "./requestHookTransform";

const SECRET = "tok-9f2c1e-secret";
const URL_ = "https://tiles.test/1/2/3.pbf";
const base: RequestTransformFunction = (url) => ({
  url,
  referrerPolicy: "no-referrer",
});

describe("withRequestHook", () => {
  it("returns the base transform itself when there is no hook", () => {
    expect(withRequestHook(base, undefined)).toBe(base);
  });

  it("adds the hook's headers and credentials to what the base transform gives, for each request", async () => {
    const hook = vi.fn<RequestHook>(() => ({
      headers: { Authorization: `Bearer ${SECRET}` },
      credentials: "include",
    }));
    const transform = withRequestHook(base, hook);
    const params = await transform(URL_, "Tile");
    expect(params).toEqual({
      url: URL_,
      referrerPolicy: "no-referrer",
      headers: { authorization: `Bearer ${SECRET}` },
      credentials: "include",
    });
    await transform("https://tiles.test/style.json", "Style");
    expect(hook.mock.calls.map(([request]) => request.url)).toEqual([
      URL_,
      "https://tiles.test/style.json",
    ]);
  });

  it("awaits a hook that returns a promise and keeps the base headers", async () => {
    const transform = withRequestHook(
      (url) => ({ url, headers: { Accept: "x" } }),
      async () => ({ headers: { "X-Key": SECRET } }),
    );
    expect(await transform(URL_, "Tile")).toMatchObject({
      headers: { Accept: "x", "x-key": SECRET },
    });
  });

  it("leaves the engine's default for the credentials mode `omit`, which it cannot send, and `same-origin` as given", async () => {
    const omit = withRequestHook(base, () => ({ credentials: "omit" }));
    expect(await omit(URL_, "Tile")).not.toHaveProperty("credentials");
    const same = withRequestHook(base, () => ({ credentials: "same-origin" }));
    expect(await same(URL_, "Tile")).toMatchObject({
      credentials: "same-origin",
    });
  });

  it("never puts a value the hook returns in the URL", async () => {
    const transform = withRequestHook(base, () => ({
      headers: { Authorization: `Bearer ${SECRET}` },
    }));
    const params = (await transform(URL_, "Tile")) as { url: string };
    expect(params.url).toBe(URL_);
  });

  it("fails with a fixed error holding none of the hook's own when the hook throws", async () => {
    const transform = withRequestHook(base, () => {
      throw new Error(`refresh failed for ${SECRET}`);
    });
    const error = await Promise.resolve(transform(URL_, "Tile")).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(RequestHookError);
    expect(`${String(error)} ${(error as Error).stack}`).not.toContain(SECRET);
  });

  it.each([
    ["a newline in a token", { Authorization: `Bearer ${SECRET}\n` }],
    ["a non-Latin-1 value", { "X-Key": `${SECRET}\u2603` }],
    ["a non-Latin-1 name", { [`X-${SECRET}\u2603`]: "v" }],
    ["a Headers instance", new Headers({ "X-Key": SECRET })],
  ])(
    "fails with the fixed error, holding no value, for malformed headers: %s",
    async (_label, headers) => {
      const logged = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      const transform = withRequestHook(base, () => ({
        headers: headers as Record<string, string>,
      }));
      const error = await Promise.resolve(transform(URL_, "Tile")).catch(
        (caught: unknown) => caught,
      );
      expect(error).toBeInstanceOf(RequestHookError);
      expect(`${String(error)} ${(error as Error).stack}`).not.toContain(
        SECRET,
      );
      expect(JSON.stringify(logged.mock.calls.map(String))).not.toContain(
        SECRET,
      );
      logged.mockRestore();
    },
  );

  it("replaces a base header of the same name whatever its case", async () => {
    const transform = withRequestHook(
      (url) => ({ url, headers: { Authorization: "base", Accept: "x" } }),
      () => ({ headers: { authorization: "hook" } }),
    );
    const { headers } = (await transform(URL_, "Tile")) as {
      headers: Record<string, string>;
    };
    expect(headers).toEqual({ Accept: "x", authorization: "hook" });
  });

  it("fails with the fixed error for a hostile result, whatever it throws", async () => {
    const boom = () => {
      throw new Error(`getter failed for ${SECRET}`);
    };
    const logged = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    for (const make of [
      () =>
        Object.defineProperty({}, "headers", { get: boom, enumerable: true }),
      () => ({ headers: new Proxy({}, { getPrototypeOf: boom }) }),
      () => ({
        headers: Object.defineProperty({}, "X-Key", {
          get: boom,
          enumerable: true,
        }),
      }),
    ]) {
      const error = await Promise.resolve(
        withRequestHook(base, make)(URL_, "Tile"),
      ).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(RequestHookError);
      expect(`${String(error)} ${(error as Error).stack}`).not.toContain(
        SECRET,
      );
    }
    expect(JSON.stringify(logged.mock.calls.map(String))).not.toContain(SECRET);
    logged.mockRestore();
  });
});
