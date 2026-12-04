// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import testAssets from "../../workers/testPageAssets";
import { COPY_CODE_SCRIPT } from "../app/copyCodeScript";
import { MAP_LINK_REDIRECT_SCRIPT } from "../app/mapLinkRedirect";
import { THEME_BOOTSTRAP_SCRIPT } from "../app/themeBootstrap";
import { SECURITY_HEADERS } from "../constants/securityHeaders";
import { RELEASE } from "../product/releaseFacts.server";
import { type AppDependencies, createApp } from "./app";
import { incomingRequest } from "./incomingRequest";
import { TEXT_ROUTES } from "./textRoutes";

const reactRouter = vi.fn(async (_request: Request) => new Response("router"));

/** The app over stand-ins for the build's assets and React Router. */
function app(overrides: Partial<AppDependencies> = {}) {
  return createApp({
    pageAssets: testAssets,
    reactRouter,
    mode: "production",
    development: false,
    ...overrides,
  });
}

/** A request to the app. */
function get(
  path: string,
  init: RequestInit = {},
  instance = app(),
): Promise<Response> | Response {
  return instance.fetch(new Request(`https://mapcairn.com${path}`, init));
}

/** The nonce a response's policy carries. */
function policyNonce(response: Response): string | undefined {
  return response.headers
    .get("Content-Security-Policy")
    ?.match(/'nonce-([^']+)'/)?.[1];
}

/** The nonces on a page's scripts. */
function scriptNonces(html: string): string[] {
  return [...html.matchAll(/<script[^>]* nonce="([^"]+)"/g)].map(
    (match) => match[1] ?? "",
  );
}

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  reactRouter.mockClear();
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the privacy page", () => {
  it("is HTML, never cached without revalidation, with the security headers and a policy that carries the page's nonce", async () => {
    const response = await get("/privacy");

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html");
    expect(response.headers.get("Cache-Control")).toBe("no-cache");
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      if (name !== "Content-Security-Policy") {
        expect(response.headers.get(name), name).toBe(value);
      }
    }
    const nonce = policyNonce(response);
    expect(nonce).toBeDefined();
    expect(scriptNonces(await response.text())).toEqual([nonce]);
  });

  it("uses a fresh nonce for each request", async () => {
    const first = await get("/privacy");
    const second = await get("/privacy");

    expect(policyNonce(first)).not.toBe(policyNonce(second));
  });

  it("starts in English, links its entry and styles, and has Afrikaans in a template", async () => {
    const html = await (await get("/privacy")).text();

    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain('<html lang="en-GB" dir="ltr">');
    expect(html).toContain("<title>Privacy policy | MapCairn</title>");
    expect(html).toContain(`src="${testAssets.privacy.script}"`);
    expect(html).toContain(`href="${testAssets.privacy.css[0]}"`);
    expect(html).toContain(
      '<template data-language="af" data-title="Privaatheidsbeleid | MapCairn">',
    );
    expect(html).toContain("The site sets no cookies.");
  });

  it("answers HEAD with the headers and no body", async () => {
    const response = await get("/privacy", { method: "HEAD" });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html");
    expect(await response.text()).toBe("");
  });

  it("answers any other method with 405 and Allow, and does not log it", async () => {
    for (const method of ["POST", "PUT", "DELETE", "PATCH"]) {
      const response = await get("/privacy", { method });
      expect(response.status, method).toBe(405);
      expect(response.headers.get("Allow"), method).toBe("GET, HEAD");
    }
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("is served on a redirected hostname only after the redirect, never from there", async () => {
    const response = await app().fetch(
      new Request("https://www.mapcairn.com/privacy"),
    );

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(
      "https://mapcairn.com/privacy",
    );
  });
});

/** The scripts of a page: attribute text and body, read from an inert template, so nothing loads. */
function scriptTags(html: string): { attributes: string; body: string }[] {
  const template = document.createElement("template");
  template.innerHTML = html;
  return [...template.content.querySelectorAll("script")].map((script) => ({
    attributes: script
      .getAttributeNames()
      .map((name) => ` ${name}="${script.getAttribute(name) ?? ""}"`)
      .join(""),
    body: script.textContent ?? "",
  }));
}

describe("the product page", () => {
  it("is HTML, never cached without revalidation, with the security headers and a policy whose nonce no script of the page carries", async () => {
    const response = await get("/");

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html");
    expect(response.headers.get("Cache-Control")).toBe("no-cache");
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      if (name !== "Content-Security-Policy") {
        expect(response.headers.get(name), name).toBe(value);
      }
    }
    expect(policyNonce(response)).toBeDefined();
    expect(scriptNonces(await response.text())).toEqual([]);
  });

  it("uses a fresh nonce for each request", async () => {
    expect(policyNonce(await get("/"))).not.toBe(policyNonce(await get("/")));
  });

  it("is English whatever the visitor chose, and says so for the theme script to leave alone", async () => {
    const html = await (await get("/")).text();

    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain(
      '<html lang="en-GB" dir="ltr" data-fixed-language="true">',
    );
    expect(html).not.toContain("<template");
  });

  it("loads no script file and no chunk, only its stylesheets", async () => {
    const html = await (await get("/")).text();

    expect(html).not.toMatch(/<script[^>]* src=/);
    expect(html).not.toContain("modulepreload");
    expect(html).toContain(`href="${testAssets.product.css[0]}"`);
    expect(html).not.toContain(testAssets.product.script);
  });

  it("carries exactly the three inline scripts the policy hashes, and the structured data", async () => {
    const html = await (await get("/")).text();
    const inline = scriptTags(html).filter(
      ({ attributes }) => !attributes.includes("application/ld+json"),
    );

    expect(inline.map(({ body }) => body)).toEqual([
      THEME_BOOTSTRAP_SCRIPT,
      MAP_LINK_REDIRECT_SCRIPT,
      COPY_CODE_SCRIPT,
    ]);
    for (const { attributes } of inline) {
      expect(attributes).toBe("");
    }
    expect(html).toContain('<script type="application/ld+json">');
  });

  it("has its own title, canonical address and Markdown alternate", async () => {
    const html = await (await get("/")).text();

    expect(html).toContain(
      "<title>MapCairn | Open-source SDK for accessible map applications</title>",
    );
    expect(html).toContain(
      '<link rel="canonical" href="https://mapcairn.com/"/>',
    );
    const alternate = html.match(/<link [^>]*rel="alternate"[^>]*>/)?.[0] ?? "";
    expect(alternate).toContain('type="text/markdown"');
    expect(alternate).toContain('href="/index.md"');
    expect(alternate).toContain('title="MapCairn product page as Markdown"');
  });

  it("names the latest release the changelog holds", async () => {
    const html = await (await get("/")).text();

    expect(html).toContain(`The latest release is ${RELEASE.version}`);
  });

  it.each(["/", "//", "/?utm=1"])("is served at %s", async (path) => {
    const response = await get(path);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('data-testid="product-page"');
  });

  it("answers HEAD with the headers and no body", async () => {
    const response = await get("/", { method: "HEAD" });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html");
    expect(await response.text()).toBe("");
  });

  it("answers any other method with 405 and Allow, and does not log it", async () => {
    for (const method of ["POST", "PUT", "DELETE", "PATCH"]) {
      const response = await get("/", { method, body: "{}" });
      expect(response.status, method).toBe(405);
      expect(response.headers.get("Allow"), method).toBe("GET, HEAD");
    }
    expect(consoleError).not.toHaveBeenCalled();
    expect(reactRouter).not.toHaveBeenCalled();
  });

  it("is never handed to React Router", async () => {
    await get("/");
    await get("/_root.data");

    expect(reactRouter).not.toHaveBeenCalled();
  });

  it("shows the bilingual error page in 500, logged once, when it cannot be drawn", async () => {
    const withoutProduct = { ...testAssets, product: undefined };

    const response = await get(
      "/",
      {},
      app({ pageAssets: withoutProduct as never }),
    );
    const html = await response.text();

    expect(response.status).toBe(500);
    expect(html).toContain('data-testid="error-page"');
    expect(html).toContain('<template data-language="af">');
    expect(html).toContain("data-reload");
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('page assets of "product"'),
    );
  });
});

describe("the text files", () => {
  it.each(TEXT_ROUTES)(
    "$path is served with its type and cached",
    async (route) => {
      const response = await get(route.path);

      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe(route.contentType);
      expect(response.headers.get("Cache-Control")).toBe(
        "public, max-age=3600",
      );
      expect(await response.text()).toBe(route.body);
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    },
  );

  it.each(TEXT_ROUTES)(
    "$path answers a POST with 405 and Allow",
    async (route) => {
      const response = await get(route.path, { method: "POST", body: "x" });

      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe("GET, HEAD");
      expect(reactRouter).not.toHaveBeenCalled();
    },
  );

  it("serves the product page as Markdown without handing it to React Router", async () => {
    const response = await get("/index.md");

    expect(await response.text()).toMatch(/^# /);
    expect(reactRouter).not.toHaveBeenCalled();
  });
});

describe("the paths React Router serves", () => {
  it.each(["/map", "/map.data", "/__manifest"])(
    "hands %s to it, with the request unchanged",
    async (path) => {
      const request = new Request(`https://mapcairn.com${path}`);
      const response = await app().fetch(request);

      expect(await response.text()).toBe("router");
      expect(reactRouter).toHaveBeenCalledExactlyOnceWith(request);
    },
  );

  it("hands it a POST to a page it serves, so it gives its own answer", async () => {
    await get("/map", { method: "POST", body: "{}" });

    expect(reactRouter).toHaveBeenCalledTimes(1);
  });

  it("gives its response the security headers it lacks, and keeps the policy it set", async () => {
    reactRouter.mockResolvedValueOnce(
      new Response("x", {
        headers: { "Content-Security-Policy": "default-src 'nonce-abc'" },
      }),
    );

    const response = await get("/map");

    expect(response.headers.get("Content-Security-Policy")).toBe(
      "default-src 'nonce-abc'",
    );
    expect(response.headers.get("Strict-Transport-Security")).toBe(
      SECURITY_HEADERS["Strict-Transport-Security"],
    );
  });

  it("serves the style guide in an e2e or development build only", async () => {
    for (const mode of ["e2e", "development"]) {
      reactRouter.mockClear();
      await get("/design", {}, app({ mode }));
      await get("/design/two-maps", {}, app({ mode }));
      await get("/design/host-theme/ink", {}, app({ mode }));
      expect(reactRouter, mode).toHaveBeenCalledTimes(3);
    }
    reactRouter.mockClear();
    const response = await get("/design", {}, app({ mode: "production" }));
    expect(response.status).toBe(404);
    expect(reactRouter).not.toHaveBeenCalled();
  });
});

describe("the client error report endpoint", () => {
  const report = JSON.stringify({
    message: "boom",
    url: "https://mapcairn.com/",
    source: "error",
  });

  it("answers a report itself, without handing it to React Router", async () => {
    const response = await get("/log-error", { method: "POST", body: report });

    expect(response.status).toBe(411);
    expect(reactRouter).not.toHaveBeenCalled();
  });

  it("accepts a report with its length from the site's own origin", async () => {
    const response = await app().fetch(
      incomingRequest("https://mapcairn.com/log-error", {
        body: report,
        headers: {
          Origin: "https://mapcairn.com",
          "Content-Length": String(new TextEncoder().encode(report).length),
        },
      }),
    );

    expect(response.status).toBe(204);
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(reactRouter).not.toHaveBeenCalled();
  });

  it("refuses a report from another origin, and does not log it", async () => {
    const response = await app().fetch(
      incomingRequest("https://mapcairn.com/log-error", {
        body: report,
        headers: {
          Origin: "https://elsewhere.example",
          "Content-Length": String(new TextEncoder().encode(report).length),
        },
      }),
    );

    expect(response.status).toBe(403);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it.each(["/log-error/", "/LOG-ERROR"])("answers at %s too", async (path) => {
    const response = await get(path, { method: "POST", body: report });

    expect(response.status).toBe(411);
  });

  it.each(["GET", "HEAD", "PUT", "DELETE", "PATCH"])(
    "answers %s with 405 and Allow, and does not log it",
    async (method) => {
      const response = await get("/log-error", { method });

      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe("POST");
      expect(consoleError).not.toHaveBeenCalled();
      expect(reactRouter).not.toHaveBeenCalled();
    },
  );

  it("gives its answers the security headers", async () => {
    const response = await get("/log-error", { method: "POST", body: report });

    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});

describe("the way a path is matched, as React Router matched it", () => {
  it.each(["/privacy/", "/Privacy", "/PRIVACY/", "/privacy//"])(
    "serves the privacy page at %s",
    async (path) => {
      const response = await get(path);

      expect(response.status).toBe(200);
      expect(await response.text()).toContain('data-testid="privacy-page"');
    },
  );

  it.each(TEXT_ROUTES)(
    "serves $path with a trailing slash and in capitals",
    async (route) => {
      for (const path of [`${route.path}/`, route.path.toUpperCase()]) {
        const response = await get(path);
        expect(response.status, path).toBe(200);
        expect(response.headers.get("Content-Type"), path).toBe(
          route.contentType,
        );
      }
    },
  );

  it.each(["/map/", "/MAP", "/Map/"])(
    "hands %s to React Router, with the request as it came",
    async (path) => {
      const request = new Request(`https://mapcairn.com${path}`);
      await app().fetch(request);

      expect(reactRouter).toHaveBeenCalledExactlyOnceWith(request);
    },
  );

  it("matches the style guide's paths in any case in a build that has it", async () => {
    await get("/Design/Two-Maps/", {}, app({ mode: "e2e" }));

    expect(reactRouter).toHaveBeenCalledTimes(1);
  });

  it("keeps the query out of the match and in the request", async () => {
    const request = new Request("https://mapcairn.com/MAP/?Layers=A");
    await app().fetch(request);

    expect(reactRouter).toHaveBeenCalledExactlyOnceWith(request);
  });

  it("answers /health only at exactly /health, as it did", async () => {
    expect((await get("/health")).status).toBe(200);
    for (const path of ["/health/", "/Health", "/HEALTH/"]) {
      expect((await get(path)).status, path).toBe(404);
    }
  });

  it("still redirects a moved page whatever the case", async () => {
    const response = await app().fetch(
      new Request("https://www.mapcairn.com/Privacy/"),
    );

    expect(response.status).toBe(301);
  });
});

describe("a path nobody serves", () => {
  it("shows the not-found page in 404, with a nonce, the security headers and a way back to the map, and logs nothing", async () => {
    const response = await get("/this-route-does-not-exist");
    const html = await response.text();

    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toBe("text/html");
    expect(response.headers.get("Cache-Control")).toBe("no-cache");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(scriptNonces(html)).toEqual([policyNonce(response)]);
    expect(html).toContain('data-testid="error-page"');
    expect(html).toContain("<h1");
    expect(html).toContain("Page not found");
    expect(html).toContain('href="/map"');
    expect(html).toContain(`src="${testAssets.error.script}"`);
    expect(html).toContain('<template data-language="af">');
    expect(consoleError).not.toHaveBeenCalled();
    expect(reactRouter).not.toHaveBeenCalled();
  });

  it("is not found for any method, and for the scanner probes a site gets", async () => {
    for (const path of ["/.env", "/.git/config", "/wp-admin", "/phpinfo.php"]) {
      expect((await get(path)).status, path).toBe(404);
    }
    expect((await get("/nothing", { method: "POST", body: "x" })).status).toBe(
      404,
    );
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("is not found for a path that merely starts like one the Worker serves", async () => {
    for (const path of [
      "/privacy/x",
      "/privacy.html",
      "/robots.txt/x",
      "/maps",
    ]) {
      expect((await get(path)).status, path).toBe(404);
    }
  });

  it("falls back to plain text, still logged, when the not-found page cannot be drawn", async () => {
    const response = await get("/nothing", {}, app({ pageAssets: null }));

    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not Found");
    expect(consoleError).toHaveBeenCalledTimes(1);
  });
});

describe("a failure the Worker did not expect", () => {
  it("logs it and shows the error page with Reload in 500", async () => {
    reactRouter.mockRejectedValueOnce(new Error("boom"));

    const response = await get("/map");
    const html = await response.text();

    expect(response.status).toBe(500);
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("Error: boom"),
    );
    expect(html).toContain("data-reload");
    expect(html).not.toContain("boom");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(scriptNonces(html)).toEqual([policyNonce(response)]);
  });

  it("names the Reload button by its words alone, in each language, with a decorative icon", async () => {
    reactRouter.mockRejectedValueOnce(new Error("boom"));

    const html = await (await get("/map")).text();
    const reload = [
      ...html.matchAll(/<button[^>]*data-reload[^>]*>([\s\S]*?)<\/button>/g),
    ].map(([, inner]) => inner ?? "");

    expect(reload).toHaveLength(2);
    for (const inner of reload) {
      expect(inner).toMatch(
        /^<svg[^>]*focusable="false"[^>]*aria-hidden="true"/,
      );
      expect(inner).not.toContain("<title");
    }
    expect(
      reload.map((inner) => inner.replace(/<svg[\s\S]*?<\/svg>/, "")),
    ).toEqual(["Reload", "Herlaai"]);
  });

  it("fails each page request, naming the page, when the build made no assets", async () => {
    const response = await get("/privacy", {}, app({ pageAssets: null }));

    expect(response.status).toBe(500);
    expect(await response.text()).toBe("Internal Server Error");
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining('page assets of "privacy"'),
    );
  });
});

describe("the dev server", () => {
  it("relaxes the policy for it only", async () => {
    const dev = await get("/privacy", {}, app({ development: true }));
    const built = await get("/privacy");

    expect(dev.headers.get("Content-Security-Policy")).toContain(
      "style-src 'self' 'unsafe-inline'",
    );
    expect(built.headers.get("Content-Security-Policy")).toContain(
      "style-src 'self';",
    );
  });

  it("loads Vite's client with the nonce before the entry", async () => {
    const dev = {
      ...testAssets,
      privacy: { ...testAssets.privacy, dev: true },
    };
    const response = await get("/privacy", {}, app({ pageAssets: dev }));
    const html = await response.text();

    expect(scriptNonces(html)).toEqual([
      policyNonce(response),
      policyNonce(response),
    ]);
    expect(html.indexOf("/@vite/client")).toBeLessThan(
      html.indexOf(testAssets.privacy.script),
    );
  });
});
