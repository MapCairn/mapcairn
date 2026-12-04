// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { incomingRequest } from "../src/server/incomingRequest";

const requestHandlerMock = vi.fn(async () => new Response("ok"));
const createRequestHandlerMock = vi.fn(
  (..._args: unknown[]) => requestHandlerMock,
);

vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return {
    ...actual,
    createRequestHandler: (...args: unknown[]) =>
      createRequestHandlerMock(...args),
  };
});

describe("worker fetch handler", () => {
  beforeEach(() => {
    requestHandlerMock.mockClear();
    createRequestHandlerMock.mockClear();
  });

  it("passes requests on the new domain through to the request handler unchanged", async () => {
    const workerModule = await import("./app");
    const request = new Request("https://mapcairn.com/__manifest");
    const response = await workerModule.default.fetch(request);
    expect(response.status).toBe(200);
  });

  it("accepts a report with its length from the site's own origin, as the deployed Worker does", async () => {
    const workerModule = await import("./app");
    const body = JSON.stringify({
      message: "boom",
      url: `https://mapcairn.com/`,
      source: "error",
    });
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const response = await workerModule.default.fetch(
      incomingRequest(`https://mapcairn.com/log-error`, {
        body,
        headers: {
          Origin: `https://mapcairn.com`,
          "Content-Length": String(new TextEncoder().encode(body).length),
        },
      }),
    );

    expect(response.status).toBe(204);
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(requestHandlerMock).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("refuses a report from another origin", async () => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      incomingRequest(`https://mapcairn.com/log-error`, {
        body: "{}",
        headers: { Origin: "https://elsewhere.example", "Content-Length": "2" },
      }),
    );

    expect(response.status).toBe(403);
    expect(requestHandlerMock).not.toHaveBeenCalled();
  });

  it("renders the product page itself, without asking the request handler", async () => {
    const workerModule = await import("./app");
    const request = new Request("https://mapcairn.com/");

    const response = await workerModule.default.fetch(request);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('data-testid="product-page"');
    expect(requestHandlerMock).not.toHaveBeenCalled();
  });

  it("passes the request through to the request handler unmodified", async () => {
    const workerModule = await import("./app");
    const request = new Request("https://mapcairn.com/__manifest");

    await workerModule.default.fetch(request);

    expect(requestHandlerMock).toHaveBeenCalledTimes(1);
    expect(requestHandlerMock).toHaveBeenCalledWith(request);
  });

  it("logs and returns a 500 if the request handler throws", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const error = new Error("boom");
    requestHandlerMock.mockRejectedValueOnce(error);
    const workerModule = await import("./app");
    const request = new Request("https://mapcairn.com/__manifest");

    const response = await workerModule.default.fetch(request);

    expect(response.status).toBe(500);
    expect(consoleErrorSpy).toHaveBeenCalledExactlyOnceWith(error.stack);
    consoleErrorSpy.mockRestore();
  });

  it("applies every SECURITY_HEADERS entry to the SSR response, including the default Content-Security-Policy", async () => {
    const { SECURITY_HEADERS } = await import(
      "../src/constants/securityHeaders"
    );
    const workerModule = await import("./app");
    const request = new Request("https://mapcairn.com/__manifest");

    const response = await workerModule.default.fetch(request);

    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(response.headers.get(name)).toBe(value);
    }
  });

  it("preserves a Content-Security-Policy the request handler's response already set, rather than overwriting it", async () => {
    // entry.server.tsx sets a per-request, nonce-bearing CSP on a real SSR
    // response before workers/app.ts ever sees it; withSecurityHeaders
    // must leave that alone instead of replacing it with the nonce-free
    // static default meant for responses with no CSP of their own.
    requestHandlerMock.mockResolvedValueOnce(
      new Response("ok", {
        headers: { "Content-Security-Policy": "default-src 'nonce-abc123'" },
      }),
    );
    const workerModule = await import("./app");
    const request = new Request("https://mapcairn.com/__manifest");

    const response = await workerModule.default.fetch(request);

    expect(response.headers.get("Content-Security-Policy")).toBe(
      "default-src 'nonce-abc123'",
    );
  });

  it("answers a thrown error with the error page in 500, with the security headers and a policy that carries a nonce", async () => {
    const { SECURITY_HEADERS } = await import(
      "../src/constants/securityHeaders"
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    requestHandlerMock.mockRejectedValueOnce(new Error("boom"));
    const workerModule = await import("./app");
    const request = new Request("https://mapcairn.com/__manifest");

    const response = await workerModule.default.fetch(request);

    expect(response.status).toBe(500);
    expect(response.headers.get("X-Content-Type-Options")).toBe(
      SECURITY_HEADERS["X-Content-Type-Options"],
    );
    expect(response.headers.get("Content-Security-Policy")).toMatch(
      /'nonce-[^']+'/,
    );
    expect(await response.text()).toContain('data-testid="error-page"');
    vi.restoreAllMocks();
  });

  it("falls back to plain text, with the default policy, when the error page cannot be drawn", async () => {
    const { SECURITY_HEADERS } = await import(
      "../src/constants/securityHeaders"
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.resetModules();
    vi.doMock("../src/server/catalogues", () => ({
      offeredCatalogues: () => Promise.reject(new Error("no catalogues")),
    }));
    requestHandlerMock.mockRejectedValueOnce(new Error("boom"));
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request("https://mapcairn.com/__manifest"),
    );

    expect(response.status).toBe(500);
    expect(await response.text()).toBe("Internal Server Error");
    expect(response.headers.get("Content-Security-Policy")).toBe(
      SECURITY_HEADERS["Content-Security-Policy"],
    );
    vi.doUnmock("../src/server/catalogues");
    vi.resetModules();
    vi.restoreAllMocks();
  });
});

describe("worker /health", () => {
  beforeEach(() => {
    requestHandlerMock.mockClear();
  });

  it.each([
    "https://mapcairn.com/health",
    "https://mapcairn.com/health?probe=1",
    "https://www.mapcairn.com/health",
  ])("answers GET %s with the liveness JSON, uncached", async (url) => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(new Request(url));

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok" });
    expect(requestHandlerMock).not.toHaveBeenCalled();
  });

  it("answers HEAD with the same status and headers and no body", async () => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request("https://mapcairn.com/health", { method: "HEAD" }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("");
  });

  it("sets no cookie and keeps the security headers", async () => {
    const { SECURITY_HEADERS } = await import(
      "../src/constants/securityHeaders"
    );
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request("https://mapcairn.com/health"),
    );

    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(response.headers.get("X-Content-Type-Options")).toBe(
      SECURITY_HEADERS["X-Content-Type-Options"],
    );
  });

  it("answers 405 with an Allow header to a method it does not serve", async () => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request("https://mapcairn.com/health", {
        method: "POST",
        body: "{}",
      }),
    );

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, HEAD");
  });

  it("is not redirected on a redirected hostname, so a monitor on any address gets the answer", async () => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request("https://karta.timothybrits.co.za/health"),
    );

    expect(response.status).toBe(200);
  });

  it("does not take a longer path for the endpoint: it is not found, and no page is handed to React Router", async () => {
    const workerModule = await import("./app");

    const extra = await workerModule.default.fetch(
      new Request("https://mapcairn.com/health/extra"),
    );
    const longer = await workerModule.default.fetch(
      new Request("https://mapcairn.com/healthz"),
    );

    expect(extra.status).toBe(404);
    expect(longer.status).toBe(404);
    expect(requestHandlerMock).not.toHaveBeenCalled();
  });
});

const REDIRECTED = [
  "karta.timothybrits.co.za",
  "mapcairn.timothybrits.co.za",
  "www.mapcairn.com",
];

describe.each(REDIRECTED)("worker fetch handler on %s", (hostname) => {
  beforeEach(() => {
    requestHandlerMock.mockClear();
  });

  it("redirects a page permanently to the same path and query on mapcairn.com", async () => {
    const workerModule = await import("./app");
    const request = new Request(`https://${hostname}/privacy?x=1`);

    const response = await workerModule.default.fetch(request);

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(
      "https://mapcairn.com/privacy?x=1",
    );
    expect(requestHandlerMock).not.toHaveBeenCalled();
  });

  it("leaves the fragment out of the address, so the browser keeps the visitor's own", async () => {
    const workerModule = await import("./app");
    const request = new Request(`https://${hostname}/`);

    const response = await workerModule.default.fetch(request);

    expect(response.headers.get("Location")).not.toContain("#");
  });

  it("redirects a HEAD request the same way", async () => {
    const workerModule = await import("./app");
    const request = new Request(`https://${hostname}/`, { method: "HEAD" });

    const response = await workerModule.default.fetch(request);

    expect(response.status).toBe(301);
  });

  it("does not redirect a POST, so a report from a page still open on this address is received", async () => {
    const workerModule = await import("./app");
    const request = new Request(`https://${hostname}/log-error`, {
      method: "POST",
      body: "{}",
    });

    const response = await workerModule.default.fetch(request);

    // The report endpoint answers it, and refuses it for the length a Request
    // made here does not carry: not a redirect, and not handed to the router.
    expect(response.status).toBe(411);
    expect(requestHandlerMock).not.toHaveBeenCalled();
  });

  it.each([
    ["/docs", "https://docs.mapcairn.com/"],
    ["/docs/", "https://docs.mapcairn.com/"],
    [
      "/docs/guides/public-api/?a=1",
      "https://docs.mapcairn.com/guides/public-api/?a=1",
    ],
    ["/docs/llms.txt", "https://docs.mapcairn.com/llms.txt"],
  ])(
    "sends %s to the documentation site without the /docs prefix",
    async (path, expected) => {
      const workerModule = await import("./app");

      const response = await workerModule.default.fetch(
        new Request(`https://${hostname}${path}`),
      );

      expect(response.status).toBe(301);
      expect(response.headers.get("Location")).toBe(expected);
    },
  );

  it("does not take a path that only starts with the letters docs for the documentation", async () => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request(`https://${hostname}/docsify`),
    );

    expect(response.headers.get("Location")).toBe(
      "https://mapcairn.com/docsify",
    );
  });
});

describe("worker redirects never leave the site's own origins", () => {
  beforeEach(() => {
    requestHandlerMock.mockClear();
  });

  it.each([
    [
      "https://www.mapcairn.com//evil.example/x",
      "https://mapcairn.com/evil.example/x",
    ],
    [
      "https://karta.timothybrits.co.za///evil.example",
      "https://mapcairn.com/evil.example",
    ],
    [
      "https://karta.timothybrits.co.za/\\evil.example",
      "https://mapcairn.com/evil.example",
    ],
    [
      "https://mapcairn.com/docs//evil.example",
      "https://docs.mapcairn.com/evil.example",
    ],
    [
      "https://mapcairn.com/docs/\\evil.example",
      "https://docs.mapcairn.com/evil.example",
    ],
    [
      "https://www.mapcairn.com/docs///evil.example/y?q=1",
      "https://docs.mapcairn.com/evil.example/y?q=1",
    ],
  ])("sends %s to %s", async (from, expected) => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(new Request(from));

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(expected);
  });
});

describe("worker fetch handler on mapcairn.com for the old documentation path", () => {
  beforeEach(() => {
    requestHandlerMock.mockClear();
  });

  it("sends /docs/... to the documentation site, which people type from habit", async () => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request("https://mapcairn.com/docs/guides/licence/"),
    );

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(
      "https://docs.mapcairn.com/guides/licence/",
    );
    expect(requestHandlerMock).not.toHaveBeenCalled();
  });

  it("serves the playground itself, without React Router", async () => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request("https://mapcairn.com/map"),
    );

    expect(response.status).toBe(200);
    expect(requestHandlerMock).not.toHaveBeenCalled();
  });
});

describe("the build's mode and dev flag", () => {
  beforeEach(() => {
    vi.resetModules();
    requestHandlerMock.mockClear();
    createRequestHandlerMock.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  /** The worker as a build of this mode would run it. */
  async function workerIn(mode: string, dev: boolean) {
    vi.stubEnv("MODE", mode);
    vi.stubEnv("DEV", dev);
    return (await import("./app")).default;
  }

  it("serves no style guide in a production build, and hands none to React Router", async () => {
    const worker = await workerIn("production", false);

    const response = await worker.fetch(
      new Request("https://mapcairn.com/design"),
    );

    expect(response.status).toBe(404);
    expect(requestHandlerMock).not.toHaveBeenCalled();
  });

  it("serves the style guide itself in an e2e build, and gives React Router the mode", async () => {
    const worker = await workerIn("e2e", false);

    const response = await worker.fetch(
      new Request("https://mapcairn.com/design"),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("MAPCAIRN_DESIGN_GUIDE_MARKER");
    expect(requestHandlerMock).not.toHaveBeenCalled();
    expect(createRequestHandlerMock).toHaveBeenCalledWith(
      expect.any(Function),
      "e2e",
    );
  });

  it("sends the strict page policy in a build and the relaxed one from the dev server", async () => {
    const policyOf = async (mode: string, dev: boolean) =>
      (
        await (
          await workerIn(mode, dev)
        ).fetch(new Request("https://mapcairn.com/privacy"))
      ).headers.get("Content-Security-Policy");
    vi.resetModules();

    expect(await policyOf("production", false)).toContain("style-src 'self';");
    vi.resetModules();
    expect(await policyOf("development", true)).toContain(
      "style-src 'self' 'unsafe-inline'",
    );
  });
});
