// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  HEALTH_BODY,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/healthBody.mjs";
import {
  assembleSite,
  buildContentSecurityPolicy,
  buildHeadersFile,
  externalLoads,
  inlineScriptHashes,
  main,
  ROBOTS_BODY,
  verifySite,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/storybookSite.mjs";
import {
  HEALTH_BODY as DOCS_HEALTH_BODY,
  buildContentSecurityPolicy as docsPolicy,
} from "../../../../sites/docs/scripts/securityHeaders";

const MANAGER_HTML = `<!doctype html><html><head>
<link href="./sb-manager/runtime.js" rel="modulepreload" />
<link rel="icon" href="/favicon.svg" />
<style>#root { display: block; }</style>
</head><body><div id="root"></div>
<script>window.FEATURES = {};</script>
<script type="module">import './sb-manager/runtime.js';</script>
</body></html>`;
const PREVIEW_HTML = `<!doctype html><html><head>
<script type="module" src="./vite-inject-mocker-entry.js"></script>
<script>window.CONFIG_TYPE = 'PRODUCTION';</script>
</head><body><div id="storybook-root"></div></body></html>`;

const DOCS_POLICY = docsPolicy([]);

let work: string;
let source: string;
let output: string;

/** Writes a small Storybook build to `source`. */
function writeSource(
  files: Record<string, string> = {
    "index.html": MANAGER_HTML,
    "iframe.html": PREVIEW_HTML,
    "assets/main-abc123.js": "export {};",
    "favicon.svg": "<svg/>",
  },
): void {
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(source, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
}

beforeEach(() => {
  work = mkdtempSync(path.join(tmpdir(), "storybook-site-"));
  source = path.join(work, "storybook-static");
  output = path.join(work, "build");
  mkdirSync(source);
});

afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

describe("inlineScriptHashes", () => {
  it("hashes each inline script and skips scripts with a src", () => {
    const hashes = inlineScriptHashes(PREVIEW_HTML);
    expect(hashes).toHaveLength(1);
    expect(hashes[0]).toMatch(/^sha256-[A-Za-z0-9+/]{43}=$/);
  });

  it("hashes the exact text, whitespace included", () => {
    const [plain] = inlineScriptHashes("<script>a()</script>");
    const [spaced] = inlineScriptHashes("<script>a() </script>");
    expect(plain).not.toBe(spaced);
  });

  it("returns the base64 SHA-256 of the script text, as a policy writes it", () => {
    expect(inlineScriptHashes("<script>alert('hi')</script>")).toEqual([
      "sha256-XTqNqFSUlZHAW7f/OGNYSOEzxKhjdAAGMXoid2VEbJk=",
    ]);
  });

  it("finds a script whose end tag has a space or an attribute, as a browser reads it", () => {
    expect(inlineScriptHashes("<script>alert('hi')</script >")).toEqual([
      "sha256-XTqNqFSUlZHAW7f/OGNYSOEzxKhjdAAGMXoid2VEbJk=",
    ]);
    expect(inlineScriptHashes("<script>alert('hi')</script foo>")).toHaveLength(
      1,
    );
  });

  it("ignores empty scripts and a page with none", () => {
    expect(inlineScriptHashes("<script></script><p>hi</p>")).toEqual([]);
  });

  it("skips a script whose src sits after an attribute value that holds a `>`", () => {
    expect(
      inlineScriptHashes(`<script data-x="a>b" src="/a.js">alert(1)</script>`),
    ).toEqual([]);
    expect(
      inlineScriptHashes(`<script data-x='a>b' src=/a.js>alert(1)</script>`),
    ).toEqual([]);
  });

  it("hashes an inline script whose only src-like attribute is data-src", () => {
    expect(
      inlineScriptHashes(`<script data-src="/a.js">alert('hi')</script>`),
    ).toEqual(["sha256-XTqNqFSUlZHAW7f/OGNYSOEzxKhjdAAGMXoid2VEbJk="]);
  });

  it("reads the body after an attribute value that holds a `>`", () => {
    expect(
      inlineScriptHashes(`<script data-x="a>b">alert('hi')</script >`),
    ).toEqual(["sha256-XTqNqFSUlZHAW7f/OGNYSOEzxKhjdAAGMXoid2VEbJk="]);
  });
});

describe("buildContentSecurityPolicy", () => {
  const policy = buildContentSecurityPolicy(["sha256-abc="]);
  const directives = Object.fromEntries(
    policy.split("; ").map((part) => {
      const [name, ...sources] = part.split(" ");
      return [name, sources];
    }),
  );

  it("allows inline scripts one by one, by hash, never with unsafe-inline or unsafe-eval", () => {
    expect(directives["script-src"]).toEqual([
      "'self'",
      "'sha256-abc='",
      "https://static.cloudflareinsights.com",
    ]);
  });

  it("names no origin but the two the documentation site allows for the page count", () => {
    expect(policy.match(/https?:\/\/[^\s;]+/g)).toEqual([
      "https://static.cloudflareinsights.com",
      "https://cloudflareinsights.com",
      "https://static.cloudflareinsights.com",
    ]);
    expect(policy).not.toContain("*");
  });

  it("allows the page count origins exactly as the documentation site does", () => {
    const docs = Object.fromEntries(
      (DOCS_POLICY as string).split("; ").map((part) => {
        const [name, ...sources] = part.split(" ");
        return [name, sources];
      }),
    );
    expect(directives["connect-src"]).toEqual(docs["connect-src"]);
    const origins = (sources: string[]) =>
      sources.filter((entry) => entry.startsWith("https://"));
    expect(origins(directives["script-src"])).toEqual(
      origins(docs["script-src"]),
    );
  });

  it("allows no data or blob source, and inline style only where the workbench injects it", () => {
    expect(policy).not.toMatch(/data:|blob:/);
    expect(directives["style-src"]).toEqual(["'self'", "'unsafe-inline'"]);
    expect(directives["img-src"]).toEqual(["'self'"]);
    expect(directives["font-src"]).toEqual(["'self'"]);
    expect(directives["worker-src"]).toEqual(["'self'"]);
  });

  it("lets only the same origin frame the preview", () => {
    expect(directives["frame-ancestors"]).toEqual(["'self'"]);
    expect(directives["frame-src"]).toEqual(["'self'"]);
  });

  it("restricts plugins, the base and forms, and defaults to the same origin", () => {
    expect(directives["default-src"]).toEqual(["'self'"]);
    expect(directives["object-src"]).toEqual(["'none'"]);
    expect(directives["base-uri"]).toEqual(["'self'"]);
    expect(directives["form-action"]).toEqual(["'none'"]);
  });
});

describe("robots.txt", () => {
  it("lets crawlers in, so they read the noindex header instead of listing the bare URL", () => {
    expect(ROBOTS_BODY).not.toMatch(/^Disallow:\s*\S/m);
    expect(ROBOTS_BODY).toContain("Allow: /");
    expect(buildHeadersFile([])).toContain("X-Robots-Tag: noindex, nofollow");
  });
});

describe("buildHeadersFile", () => {
  const headers = buildHeadersFile(["sha256-abc="]);

  it("allows the same-origin frame, hides the site from crawlers and sends the usual hardening headers", () => {
    expect(headers).toContain("X-Frame-Options: SAMEORIGIN");
    expect(headers).toContain("X-Robots-Tag: noindex, nofollow");
    expect(headers).toContain("X-Content-Type-Options: nosniff");
    expect(headers).toContain(
      "Referrer-Policy: strict-origin-when-cross-origin",
    );
    expect(headers).toContain("Strict-Transport-Security:");
    expect(headers).toContain("frame-ancestors 'self'");
  });

  it("gives /health a JSON type and no caching, and caches only hashed assets for a year", () => {
    expect(headers).toContain(
      "/health\n  Content-Type: application/json\n  Cache-Control: no-store",
    );
    expect(headers).toContain(
      "/assets/*\n  Cache-Control: public, max-age=31536000, immutable",
    );
    expect(headers.match(/immutable/g)).toHaveLength(1);
  });
});

describe("externalLoads", () => {
  it("finds scripts, styles, images and CSS urls that load from another origin", () => {
    const html = `<script src="https://cdn.example/a.js"></script>
<link rel="stylesheet" href="//cdn.example/a.css">
<img src="http://img.example/a.png">
<style>@import url("https://fonts.example/f.css"); a { background: url(https://x.example/y.png) }</style>`;
    expect(externalLoads(html)).toEqual([
      "https://cdn.example/a.js",
      "//cdn.example/a.css",
      "http://img.example/a.png",
      "https://fonts.example/f.css",
      "https://x.example/y.png",
    ]);
  });

  it("does not count links, relative loads, data urls or xml namespaces", () => {
    const html = `<a href="https://example.org/docs">docs</a>
<script src="./runtime.js"></script><link rel="icon" href="/favicon.svg">
<svg xmlns="http://www.w3.org/2000/svg"></svg>
<style>a { background: url(data:image/png;base64,AAAA) url(./f.woff2) }</style>`;
    expect(externalLoads(html)).toEqual([]);
  });

  it("reads unquoted attribute values and srcset candidates", () => {
    const html = `<script src=https://cdn.example/a.js></script>
<img src=/a.png srcset="/a.png 1x, https://img.example/b.png 2x">
<img srcset=https://img.example/c.png>
<source srcset='//img.example/d.webp 480w'>`;
    expect(externalLoads(html)).toEqual([
      "https://cdn.example/a.js",
      "https://img.example/b.png",
      "https://img.example/c.png",
      "//img.example/d.webp",
    ]);
  });

  it("scans object, embed, base and form action", () => {
    const html = `<object data="https://x.example/o.swf"></object>
<embed src="//x.example/e.swf">
<base href="https://x.example/">
<form action="https://x.example/post"></form>`;
    expect(externalLoads(html)).toEqual([
      "https://x.example/o.swf",
      "//x.example/e.swf",
      "https://x.example/",
      "https://x.example/post",
    ]);
  });

  it("reads a tag whose attribute value holds a `>`", () => {
    expect(
      externalLoads(`<img alt="a>b" src="https://img.example/a.png">`),
    ).toEqual(["https://img.example/a.png"]);
  });

  it("does not take data-src or a relative form action for a load", () => {
    expect(
      externalLoads(
        `<img data-src="https://x.example/a.png"><form action="/search"></form>`,
      ),
    ).toEqual([]);
  });

  it("counts a stylesheet file the same way as inline css", () => {
    expect(
      externalLoads("a{background:url('https://x.example/y.png')}"),
    ).toEqual(["https://x.example/y.png"]);
  });
});

describe("assembleSite", () => {
  it("copies the build and adds health, robots.txt and _headers from the page hashes", () => {
    writeSource();
    assembleSite(source, output);
    expect(readFileSync(path.join(output, "health"), "utf8")).toBe(HEALTH_BODY);
    expect(readFileSync(path.join(output, "robots.txt"), "utf8")).toBe(
      ROBOTS_BODY,
    );
    const hashes = [
      ...inlineScriptHashes(MANAGER_HTML),
      ...inlineScriptHashes(PREVIEW_HTML),
    ];
    expect(readFileSync(path.join(output, "_headers"), "utf8")).toBe(
      buildHeadersFile(hashes),
    );
    expect(existsSync(path.join(output, "assets/main-abc123.js"))).toBe(true);
    expect(existsSync(path.join(output, "favicon.svg"))).toBe(true);
  });

  it("replaces what an earlier run left in the output", () => {
    writeSource();
    mkdirSync(output);
    writeFileSync(path.join(output, "stale.html"), "old");
    assembleSite(source, output);
    expect(existsSync(path.join(output, "stale.html"))).toBe(false);
  });

  it("refuses a missing Storybook build", () => {
    expect(() => assembleSite(path.join(work, "none"), output)).toThrow(
      /storybook:build/,
    );
  });
});

describe("verifySite", () => {
  beforeEach(() => {
    writeSource();
    assembleSite(source, output);
  });

  function change(name: string, text: string): void {
    writeFileSync(path.join(output, name), text);
  }

  it("passes the assembled site", () => {
    expect(verifySite(output)).toEqual([]);
  });

  it("serves the same health answer as the documentation site", () => {
    expect(readFileSync(path.join(output, "health"), "utf8")).toBe(
      DOCS_HEALTH_BODY,
    );
    expect(DOCS_HEALTH_BODY).toBe('{"status":"ok"}\n');
  });

  it.each([
    ["health", "ok", /health/],
    ["robots.txt", "User-agent: *\nDisallow: /\n", /robots\.txt/],
    ["_headers", "/*\n  X-Frame-Options: DENY\n", /_headers/],
  ])("fails when %s is wrong", (name, text, finding) => {
    change(name, text);
    expect(verifySite(output).join("\n")).toMatch(finding);
  });

  it.each(["health", "robots.txt", "_headers", "index.html", "iframe.html"])(
    "fails when %s is missing",
    (name) => {
      rmSync(path.join(output, name));
      expect(verifySite(output).join("\n")).toContain(name);
    },
  );

  it("fails when a page's inline script changed after the headers were written", () => {
    change("iframe.html", PREVIEW_HTML.replace("PRODUCTION", "DEVELOPMENT"));
    expect(verifySite(output).join("\n")).toMatch(/_headers/);
  });

  it("fails when a page loads from another origin", () => {
    change(
      "index.html",
      MANAGER_HTML.replace(
        "</head>",
        '<script src="https://cdn.example/a.js"></script></head>',
      ),
    );
    expect(verifySite(output).join("\n")).toContain(
      "index.html loads https://cdn.example/a.js from another origin.",
    );
  });

  it("fails when a stylesheet loads from another origin", () => {
    writeFileSync(
      path.join(output, "assets/main.css"),
      "a{background:url(https://x.example/y.png)}",
    );
    expect(verifySite(output).join("\n")).toContain(
      "assets/main.css loads https://x.example/y.png from another origin.",
    );
  });
});

describe("main", () => {
  it("assembles and verifies, reporting success with the number of files", () => {
    writeSource();
    const lines: string[] = [];
    expect(main([source, output], (line: string) => lines.push(line))).toBe(0);
    expect(lines.join("\n")).toMatch(/Storybook site assembled and checked/);
    expect(existsSync(path.join(output, "_headers"))).toBe(true);
  });

  it("reports a missing Storybook build and returns 1", () => {
    const lines: string[] = [];
    expect(
      main([path.join(work, "none"), output], (line: string) =>
        lines.push(line),
      ),
    ).toBe(1);
    expect(lines.join("\n")).toMatch(/storybook:build/);
  });

  it("returns 1 and lists the findings when the output loads from another origin", () => {
    writeSource({
      "index.html": MANAGER_HTML.replace(
        "</head>",
        '<link rel="stylesheet" href="https://cdn.example/a.css"></head>',
      ),
      "iframe.html": PREVIEW_HTML,
    });
    const lines: string[] = [];
    expect(main([source, output], (line: string) => lines.push(line))).toBe(1);
    expect(lines.join("\n")).toContain("https://cdn.example/a.css");
  });
});
