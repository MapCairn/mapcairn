// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { incomingRequest } from "../src/server/incomingRequest";
import testAssets from "./testPageAssets";

/** The most the first import of the Worker may take: it transforms the whole host. */
const FIRST_IMPORT_TIMEOUT_MS = 60_000;

// Transform the Worker's modules before any test's own timeout starts.
beforeAll(async () => {
  await import("./app");
}, FIRST_IMPORT_TIMEOUT_MS);

/**
 * The worker as the build wires it, with the page assets it would have made.
 * A page the assets leave out cannot be drawn, which is how these tests make
 * the Worker fail.
 */
async function workerWithout(page: keyof typeof testAssets) {
  vi.resetModules();
  vi.doMock("virtual:mapcairn/page-assets", () => ({
    default: { ...testAssets, [page]: undefined },
  }));
  return (await import("./app")).default;
}

afterEach(() => {
  vi.doUnmock("virtual:mapcairn/page-assets");
  vi.doUnmock("../src/server/catalogues");
  vi.resetModules();
  vi.restoreAllMocks();
});

describe("worker fetch handler", () => {
  it("answers a path nobody serves, such as the route manifest a client router asks for, with the not-found page", async () => {
    const workerModule = await import("./app");
    const request = new Request("https://mapcairn.org/__manifest");
    const response = await workerModule.default.fetch(request);

    expect(response.status).toBe(404);
    expect(await response.text()).toContain('data-testid="error-page"');
  });

  it("accepts a report with its length from the site's own origin, as the deployed Worker does", async () => {
    const workerModule = await import("./app");
    const body = JSON.stringify({
      message: "boom",
      url: `https://mapcairn.org/`,
      source: "error",
    });
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const response = await workerModule.default.fetch(
      incomingRequest(`https://mapcairn.org/log-error`, {
        body,
        headers: {
          Origin: `https://mapcairn.org`,
          "Content-Length": String(new TextEncoder().encode(body).length),
        },
      }),
    );

    expect(response.status).toBe(204);
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  it("refuses a report from another origin", async () => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      incomingRequest(`https://mapcairn.org/log-error`, {
        body: "{}",
        headers: { Origin: "https://elsewhere.example", "Content-Length": "2" },
      }),
    );

    expect(response.status).toBe(403);
  });

  it("renders the product page", async () => {
    const workerModule = await import("./app");
    const request = new Request("https://mapcairn.org/");

    const response = await workerModule.default.fetch(request);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('data-testid="product-page"');
  });

  it("logs and answers with the error page in 500 when a page cannot be drawn", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const worker = await workerWithout("privacy");

    const response = await worker.fetch(
      new Request("https://mapcairn.org/privacy"),
    );

    expect(response.status).toBe(500);
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('page assets of "privacy"'),
    );
  });

  it("applies every SECURITY_HEADERS entry to a response with no policy of its own, including the default Content-Security-Policy", async () => {
    const { SECURITY_HEADERS } = await import(
      "../src/constants/securityHeaders"
    );
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request("https://mapcairn.org/robots.txt"),
    );

    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(response.headers.get(name)).toBe(value);
    }
  });

  it("preserves the Content-Security-Policy a page set, with its nonce, rather than overwriting it with the default", async () => {
    const { SECURITY_HEADERS } = await import(
      "../src/constants/securityHeaders"
    );
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request("https://mapcairn.org/privacy"),
    );

    const policy = response.headers.get("Content-Security-Policy");
    expect(policy).toMatch(/'nonce-[^']+'/);
    expect(policy).not.toBe(SECURITY_HEADERS["Content-Security-Policy"]);
  });

  it("answers a thrown error with the error page in 500, with the security headers and a policy that carries a nonce", async () => {
    const { SECURITY_HEADERS } = await import(
      "../src/constants/securityHeaders"
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    const worker = await workerWithout("privacy");

    const response = await worker.fetch(
      new Request("https://mapcairn.org/privacy"),
    );

    expect(response.status).toBe(500);
    expect(response.headers.get("X-Content-Type-Options")).toBe(
      SECURITY_HEADERS["X-Content-Type-Options"],
    );
    expect(response.headers.get("Content-Security-Policy")).toMatch(
      /'nonce-[^']+'/,
    );
    expect(await response.text()).toContain('data-testid="error-page"');
  });

  it("falls back to plain text, with the default policy, when the error page cannot be drawn", async () => {
    const { SECURITY_HEADERS } = await import(
      "../src/constants/securityHeaders"
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.doMock("../src/server/catalogues", () => ({
      offeredCatalogues: () => Promise.reject(new Error("no catalogues")),
    }));
    const worker = await workerWithout("privacy");

    const response = await worker.fetch(
      new Request("https://mapcairn.org/privacy"),
    );

    expect(response.status).toBe(500);
    expect(await response.text()).toBe("Internal Server Error");
    expect(response.headers.get("Content-Security-Policy")).toBe(
      SECURITY_HEADERS["Content-Security-Policy"],
    );
  });
});

describe("worker /health", () => {
  it.each([
    "https://mapcairn.org/health",
    "https://mapcairn.org/health?probe=1",
    "https://www.mapcairn.org/health",
    "https://mapcairn.com/health",
  ])("answers GET %s with the liveness JSON, uncached", async (url) => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(new Request(url));

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("answers HEAD with the same status and headers and no body", async () => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request("https://mapcairn.org/health", { method: "HEAD" }),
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
      new Request("https://mapcairn.org/health"),
    );

    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(response.headers.get("X-Content-Type-Options")).toBe(
      SECURITY_HEADERS["X-Content-Type-Options"],
    );
  });

  it("answers 405 with an Allow header to a method it does not serve", async () => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request("https://mapcairn.org/health", {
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
      new Request("https://mapcairn.timothybrits.co.za/health"),
    );

    expect(response.status).toBe(200);
  });

  it("does not take a longer path for the endpoint: it is not found", async () => {
    const workerModule = await import("./app");

    const extra = await workerModule.default.fetch(
      new Request("https://mapcairn.org/health/extra"),
    );
    const longer = await workerModule.default.fetch(
      new Request("https://mapcairn.org/healthz"),
    );

    expect(extra.status).toBe(404);
    expect(longer.status).toBe(404);
  });
});

const REDIRECTED = [
  "mapcairn.com",
  "www.mapcairn.com",
  "www.mapcairn.org",
  "mapcairn.timothybrits.co.za",
];

describe.each(REDIRECTED)("worker fetch handler on %s", (hostname) => {
  it("redirects a page permanently to the same path and query on mapcairn.org", async () => {
    const workerModule = await import("./app");
    const request = new Request(`https://${hostname}/privacy?x=1`);

    const response = await workerModule.default.fetch(request);

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(
      "https://mapcairn.org/privacy?x=1",
    );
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
  });

  it.each([
    ["/docs", "https://docs.mapcairn.org/"],
    ["/docs/", "https://docs.mapcairn.org/"],
    [
      "/docs/guides/public-api/?a=1",
      "https://docs.mapcairn.org/guides/public-api/?a=1",
    ],
    ["/docs/llms.txt", "https://docs.mapcairn.org/llms.txt"],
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
      "https://mapcairn.org/docsify",
    );
  });
});

describe("worker fetch handler on a host that is not the site's", () => {
  it.each([
    "https://karta.timothybrits.co.za/privacy",
    "https://mapcairn.org/privacy",
  ])("does not redirect %s", async (url) => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(new Request(url));

    expect(response.status).toBe(200);
  });
});

describe("worker redirects never leave the site's own origins", () => {
  it.each([
    [
      "https://www.mapcairn.org//evil.example/x",
      "https://mapcairn.org/evil.example/x",
    ],
    [
      "https://mapcairn.timothybrits.co.za///evil.example",
      "https://mapcairn.org/evil.example",
    ],
    [
      "https://mapcairn.timothybrits.co.za/\\evil.example",
      "https://mapcairn.org/evil.example",
    ],
    [
      "https://mapcairn.com///evil.example",
      "https://mapcairn.org/evil.example",
    ],
    [
      "https://www.mapcairn.com/\\evil.example",
      "https://mapcairn.org/evil.example",
    ],
    [
      "https://mapcairn.com/@evil.example/x",
      "https://mapcairn.org/@evil.example/x",
    ],
    [
      "https://mapcairn.com/%2f%2fevil.example",
      "https://mapcairn.org/%2f%2fevil.example",
    ],
    [
      "https://mapcairn.com/a?next=//evil.example",
      "https://mapcairn.org/a?next=//evil.example",
    ],
    [
      "https://mapcairn.com/a%0d%0aSet-Cookie:x=1",
      "https://mapcairn.org/a%0d%0aSet-Cookie:x=1",
    ],
    [
      "https://mapcairn.org/docs//evil.example",
      "https://docs.mapcairn.org/evil.example",
    ],
    [
      "https://mapcairn.org/docs/\\evil.example",
      "https://docs.mapcairn.org/evil.example",
    ],
    [
      "https://www.mapcairn.org/docs///evil.example/y?q=1",
      "https://docs.mapcairn.org/evil.example/y?q=1",
    ],
  ])("sends %s to %s", async (from, expected) => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(new Request(from));

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(expected);
  });
});

describe("worker fetch handler on mapcairn.org for the old documentation path", () => {
  it("sends /docs/... to the documentation site, which people type from habit", async () => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request("https://mapcairn.org/docs/guides/licence/"),
    );

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(
      "https://docs.mapcairn.org/guides/licence/",
    );
  });

  it("serves the playground", async () => {
    const workerModule = await import("./app");

    const response = await workerModule.default.fetch(
      new Request("https://mapcairn.org/map"),
    );

    expect(response.status).toBe(200);
  });
});

describe("the build's mode and dev flag", () => {
  beforeEach(() => {
    vi.resetModules();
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

  it("serves no style guide in a production build", async () => {
    const worker = await workerIn("production", false);

    const response = await worker.fetch(
      new Request("https://mapcairn.org/design"),
    );

    expect(response.status).toBe(404);
  });

  it("serves the style guide in an e2e build", async () => {
    const worker = await workerIn("e2e", false);

    const response = await worker.fetch(
      new Request("https://mapcairn.org/design"),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("MAPCAIRN_DESIGN_GUIDE_MARKER");
  });

  it("sends the strict page policy in a build and the relaxed one from the dev server", async () => {
    const policyOf = async (mode: string, dev: boolean) =>
      (
        await (
          await workerIn(mode, dev)
        ).fetch(new Request("https://mapcairn.org/privacy"))
      ).headers.get("Content-Security-Policy");
    vi.resetModules();

    expect(await policyOf("production", false)).toContain("style-src 'self';");
    vi.resetModules();
    expect(await policyOf("development", true)).toContain(
      "style-src 'self' 'unsafe-inline'",
    );
  });
});
