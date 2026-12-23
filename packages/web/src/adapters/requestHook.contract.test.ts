// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type RequestHook,
  type RequestHookInit,
  SAMPLE_FEED_LAYER,
  type ServiceError,
} from "@mapcairn/core";
import { FetchLayerSource } from "@mapcairn/map/browser-services";
import { describe, expect, it, vi } from "vitest";
import { BeaconErrorReporter } from "./errorReporting/BeaconErrorReporter";
import { ValhallaRoutingProvider } from "./routing/ValhallaRoutingProvider";
import { NominatimSearchProvider } from "./search/NominatimSearchProvider";
import { PhotonSuggestionProvider } from "./search/PhotonSuggestionProvider";

/** A value that must never show up anywhere but in the request the hook shaped. */
const SECRET = "tok-9f2c1e-secret";

interface Call {
  readonly url: string;
  readonly init: RequestInit | undefined;
}

/** Builds one adapter with a `fetch` and a hook, and makes one request through it. */
interface AdapterUnderTest {
  readonly name: string;
  request(
    fetch: typeof globalThis.fetch,
    requestInit: RequestHook,
  ): Promise<unknown>;
}

const ADAPTERS: readonly AdapterUnderTest[] = [
  {
    name: "FetchLayerSource",
    request: (fetch, requestInit) =>
      new FetchLayerSource({ fetch, requestInit }).load({
        definition: SAMPLE_FEED_LAYER,
        controls: {},
        now: Date.parse("2026-01-01T00:00:00Z"),
      }),
  },
  {
    name: "NominatimSearchProvider",
    request: (fetch, requestInit) =>
      new NominatimSearchProvider({ fetch, requestInit }).search("cape town"),
  },
  {
    name: "PhotonSuggestionProvider",
    request: (fetch, requestInit) =>
      new PhotonSuggestionProvider({ fetch, requestInit }).suggest("cape"),
  },
  {
    name: "ValhallaRoutingProvider",
    request: (fetch, requestInit) =>
      new ValhallaRoutingProvider({ fetch, requestInit }).route({
        stops: [
          { lat: 48.8566, lng: 2.3522 },
          { lat: 45.764, lng: 4.8357 },
        ],
        mode: "drive",
      }),
  },
];

/** A `fetch` that records each call and answers `status` with an empty body. */
function recordingFetch(status: number) {
  const calls: Call[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return new Response("{}", { status });
  });
  return { calls, fetch: fetch as unknown as typeof globalThis.fetch };
}

/** Everything an error report could say about `error`. */
function readableFrom(error: unknown): string {
  const parts: string[] = [];
  for (let next = error; next !== undefined; ) {
    const asError = next as Error & { cause?: unknown };
    parts.push(
      String(asError),
      asError.stack ?? "",
      JSON.stringify(next, Object.getOwnPropertyNames(next)),
    );
    next = asError.cause;
  }
  return parts.join("\n");
}

/** What `BeaconErrorReporter` would send for `error`. */
function reportedBody(error: unknown): string {
  const sent: string[] = [];
  new BeaconErrorReporter({
    getWindow: () => ({
      location: { origin: "https://host.test", pathname: "/map" },
      navigator: {
        sendBeacon: (_url, data) => {
          sent.push(String(data.size));
          return false;
        },
      },
      fetch: async (_url, init) => {
        sent.push(String(init.body));
        return undefined;
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  }).report(error, "unhandledrejection");
  return sent.join("\n");
}

describe.each(ADAPTERS)("the request hook of $name", ({ request }) => {
  it("sends the headers and credentials mode the hook gives, for each request, and nothing else", async () => {
    const net = recordingFetch(401);
    const hook = vi.fn(() => ({
      headers: { Authorization: `Bearer ${SECRET}` },
      credentials: "include" as const,
    }));
    await request(net.fetch, hook).catch(() => undefined);
    expect(net.calls).toHaveLength(1);
    const [{ url, init }] = net.calls as [Call];
    expect(hook).toHaveBeenCalledWith({ url });
    expect(new Headers(init?.headers).get("authorization")).toBe(
      `Bearer ${SECRET}`,
    );
    expect(init?.credentials).toBe("include");
    expect(init?.referrerPolicy).toBeDefined();
    expect(init?.method).toBeUndefined();
    expect(init?.body).toBeUndefined();
  });

  it("awaits a hook that returns a promise", async () => {
    const net = recordingFetch(401);
    await request(net.fetch, async () => ({
      headers: { "X-Key": SECRET },
    })).catch(() => undefined);
    expect(new Headers(net.calls[0]?.init?.headers).get("x-key")).toBe(SECRET);
  });

  it("keeps the credentials mode it sends without a hook when the hook sets none", async () => {
    const net = recordingFetch(401);
    await request(net.fetch, () => ({ headers: { "X-Key": SECRET } })).catch(
      () => undefined,
    );
    expect(net.calls[0]?.init?.credentials).toBe("omit");
  });

  it("never puts a value the hook returns in the URL", async () => {
    const net = recordingFetch(401);
    await request(net.fetch, () => ({
      headers: { Authorization: `Bearer ${SECRET}` },
    })).catch(() => undefined);
    expect(decodeURIComponent(net.calls[0]?.url ?? "")).not.toContain(SECRET);
  });

  it("never writes a value the hook returns to storage, a cookie or the page address", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const addressBefore = globalThis.location.href;
    const net = recordingFetch(401);
    await request(net.fetch, () => ({
      headers: { Authorization: `Bearer ${SECRET}` },
    })).catch(() => undefined);
    expect(JSON.stringify(setItem.mock.calls)).not.toContain(SECRET);
    expect(globalThis.localStorage.length).toBe(0);
    expect(globalThis.sessionStorage.length).toBe(0);
    expect(globalThis.document.cookie).not.toContain(SECRET);
    expect(globalThis.location.href).toBe(addressBefore);
    setItem.mockRestore();
  });

  it("maps a 401 and a 403 to unauthorized, and the error and its report hold no header", async () => {
    for (const status of [401, 403]) {
      const net = recordingFetch(status);
      const error = (await request(net.fetch, () => ({
        headers: { Authorization: `Bearer ${SECRET}` },
      })).catch((caught: unknown) => caught)) as ServiceError;
      expect(error).toMatchObject({ kind: "unauthorized", status });
      expect(readableFrom(error)).not.toContain(SECRET);
      expect(reportedBody(error)).not.toContain(SECRET);
    }
  });

  it.each([
    ["a newline in a token", { Authorization: `Bearer ${SECRET}\n` }],
    ["a non-Latin-1 value", { "X-Key": `${SECRET}\u2603` }],
    ["a non-Latin-1 name", { [`X-${SECRET}\u2603`]: "v" }],
    ["a Headers instance", new Headers({ "X-Key": SECRET })],
  ])(
    "fails as network, with no value anywhere, for malformed headers: %s",
    async (_label, headers) => {
      const consoleCalls = ["error", "warn", "log", "info", "debug"].map(
        (method) =>
          vi
            .spyOn(console, method as "error")
            .mockImplementation(() => undefined),
      );
      const net = recordingFetch(200);
      const error = (await request(net.fetch, () => ({
        headers: headers as Record<string, string>,
      })).catch((caught: unknown) => caught)) as ServiceError;
      expect(error).toMatchObject({ kind: "network" });
      expect(net.calls).toHaveLength(0);
      expect(readableFrom(error)).not.toContain(SECRET);
      expect(reportedBody(error)).not.toContain(SECRET);
      expect(
        JSON.stringify(
          consoleCalls.flatMap((spy) => spy.mock.calls.map(String)),
        ),
      ).not.toContain(SECRET);
      for (const spy of consoleCalls) {
        spy.mockRestore();
      }
    },
  );

  const boom = () => {
    throw new Error(`getter failed for ${SECRET}`);
  };
  it.each<[string, () => RequestHookInit]>([
    [
      "a throwing headers getter",
      () =>
        Object.defineProperty({}, "headers", { get: boom, enumerable: true }),
    ],
    [
      "a throwing credentials getter",
      () =>
        Object.defineProperty({}, "credentials", {
          get: boom,
          enumerable: true,
        }),
    ],
    [
      "a throwing per-header getter",
      () => ({
        headers: Object.defineProperty({}, "X-Key", {
          get: boom,
          enumerable: true,
        }),
      }),
    ],
    [
      "a proxy whose getPrototypeOf throws",
      () => ({ headers: new Proxy({}, { getPrototypeOf: boom }) }),
    ],
    [
      "a proxy whose ownKeys throws",
      () => ({
        headers: new Proxy(
          {},
          { ownKeys: boom, getPrototypeOf: () => Object.prototype },
        ),
      }),
    ],
  ])(
    "fails as network, with no value anywhere, for %s",
    async (_label, make) => {
      const consoleCalls = ["error", "warn", "log", "info", "debug"].map(
        (method) =>
          vi
            .spyOn(console, method as "error")
            .mockImplementation(() => undefined),
      );
      const net = recordingFetch(200);
      const error = (await request(net.fetch, make).catch(
        (caught: unknown) => caught,
      )) as ServiceError;
      expect(error).toMatchObject({ kind: "network" });
      expect(net.calls).toHaveLength(0);
      expect(readableFrom(error)).not.toContain(SECRET);
      expect(reportedBody(error)).not.toContain(SECRET);
      expect(
        JSON.stringify(
          consoleCalls.flatMap((spy) => spy.mock.calls.map(String)),
        ),
      ).not.toContain(SECRET);
      for (const spy of consoleCalls) {
        spy.mockRestore();
      }
    },
  );

  it("sends the one value it read when a getter would answer differently the next time", async () => {
    let reads = 0;
    const headers = Object.defineProperty({}, "X-Key", {
      get: () => (++reads === 1 ? "first" : `${SECRET}\r\nX-Evil: 1`),
      enumerable: true,
    });
    const net = recordingFetch(401);
    const error = (await request(net.fetch, () => ({ headers })).catch(
      (caught: unknown) => caught,
    )) as ServiceError;
    expect(reads).toBe(1);
    expect(new Headers(net.calls[0]?.init?.headers).get("x-key")).toBe("first");
    expect(readableFrom(error)).not.toContain(SECRET);
  });

  it("fails as network, with none of the hook's own error, when the hook throws or rejects", async () => {
    for (const hook of [
      () => {
        throw new Error(`refresh failed for ${SECRET}`);
      },
      () => Promise.reject(new Error(`refresh failed for ${SECRET}`)),
    ] as RequestHook[]) {
      const net = recordingFetch(200);
      const error = (await request(net.fetch, hook).catch(
        (caught: unknown) => caught,
      )) as ServiceError;
      expect(error).toMatchObject({ kind: "network" });
      expect(net.calls).toHaveLength(0);
      expect(readableFrom(error)).not.toContain(SECRET);
      expect(reportedBody(error)).not.toContain(SECRET);
    }
  });
});
