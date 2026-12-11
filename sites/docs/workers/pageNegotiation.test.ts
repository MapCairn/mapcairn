// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { SITE_ORIGIN } from "../src/siteConfig";
import type { AssetsFetcher } from "./docsIndex";
import { fakeAssets } from "./fakeAssets";
import { isPagePath, prefersMarkdown, respondToPage } from "./pageNegotiation";

const HTML = "<!doctype html><title>Theming</title>";
const MARKDOWN = "# Theming\n";

const FILES = {
  "/guides/theming/": HTML,
  "/guides/theming.md": MARKDOWN,
  "/": HTML,
  "/index.md": MARKDOWN,
  "/changelog/0.1.0/": HTML,
  "/changelog/0.1.0.md": MARKDOWN,
  "/blog/hello/": HTML,
};

function request(path: string, accept?: string, method = "GET"): Request {
  return new Request(`${SITE_ORIGIN}${path}`, {
    method,
    headers: accept === undefined ? {} : { Accept: accept },
  });
}

/** Assets that answer like the platform's: HTML pages with their type, copies with theirs. */
function assets(): ReturnType<typeof fakeAssets> {
  const fake = fakeAssets(FILES);
  const inner = fake.fetch.bind(fake);
  return {
    ...fake,
    async fetch(req: Request): Promise<Response> {
      const answer = await inner(req);
      const path = new URL(req.url).pathname;
      const type = path.endsWith(".md") ? "text/markdown" : "text/html";
      answer.headers.set("Content-Type", type);
      return answer;
    },
  };
}

describe("prefersMarkdown", () => {
  it.each([
    ["text/markdown", true],
    ["text/markdown, text/html;q=0.9", true],
    ["text/markdown;q=0.8, text/html;q=0.5", true],
    ["TEXT/MARKDOWN", true],
    ["text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", false],
    ["*/*", false],
    ["text/*", false],
    ["text/html", false],
    ["text/markdown;q=0.5, text/html", false],
    ["text/markdown;q=0", false],
    ["text/markdown, text/html", false],
    ["application/json", false],
    ["", false],
  ])("reads %j as %s", (accept, expected) => {
    expect(prefersMarkdown(accept)).toBe(expected);
  });

  it("answers false for a missing header", () => {
    expect(prefersMarkdown(null)).toBe(false);
  });

  it("reads only the first media ranges of a very long header", () => {
    const filler = Array.from({ length: 200 }, () => "a/b").join(",");

    expect(prefersMarkdown(`${filler},text/markdown`)).toBe(false);
  });
});

describe("isPagePath", () => {
  it("is true for a page's address, with or without its slash, and for the front page", () => {
    expect(isPagePath("/guides/theming/")).toBe(true);
    expect(isPagePath("/guides/theming")).toBe(true);
    expect(isPagePath("/")).toBe(true);
  });

  it("is true for a folder whose name has a dot, when the address ends in a slash", () => {
    expect(isPagePath("/changelog/0.1.0/")).toBe(true);
  });

  it("is false for a file, which has an extension", () => {
    expect(isPagePath("/guides/theming.md")).toBe(false);
    expect(isPagePath("/assets/js/main.abc.js")).toBe(false);
    expect(isPagePath("/changelog/0.1.0")).toBe(false);
  });
});

describe("respondToPage", () => {
  it("answers a page's address with its Markdown copy when the request asks for Markdown", async () => {
    const files = assets();

    const response = await respondToPage(
      request("/guides/theming/", "text/markdown"),
      files,
    );

    expect(await response.text()).toBe(MARKDOWN);
    expect(response.headers.get("Content-Type")).toBe(
      "text/markdown; charset=utf-8",
    );
    expect(response.headers.get("Vary")).toBe("Accept");
    expect(files.requested).toEqual(["/guides/theming.md"]);
  });

  it("answers the front page and a page whose folder has a dot with their copies", async () => {
    expect(
      await (
        await respondToPage(request("/", "text/markdown"), assets())
      ).text(),
    ).toBe(MARKDOWN);
    const dotted = await respondToPage(
      request("/changelog/0.1.0/", "text/markdown"),
      assets(),
    );
    expect(await dotted.text()).toBe(MARKDOWN);
  });

  it("answers an address with no slash the same way", async () => {
    const response = await respondToPage(
      request("/guides/theming", "text/markdown"),
      assets(),
    );

    expect(await response.text()).toBe(MARKDOWN);
  });

  it("answers the page itself, marked Vary: Accept and pointing at its copy, when the request does not ask for Markdown", async () => {
    const response = await respondToPage(
      request("/guides/theming/", "text/html,*/*;q=0.8"),
      assets(),
    );

    expect(await response.text()).toBe(HTML);
    expect(response.headers.get("Vary")).toBe("Accept");
    expect(response.headers.get("Link")).toBe(
      '</guides/theming.md>; rel="alternate"; type="text/markdown"',
    );
  });

  it("answers the page when the request names no type at all", async () => {
    const response = await respondToPage(request("/guides/theming/"), assets());

    expect(await response.text()).toBe(HTML);
    expect(response.headers.get("Vary")).toBe("Accept");
  });

  it("names no copy for a page that has none, such as a blog post", async () => {
    const response = await respondToPage(request("/blog/hello/"), assets());

    expect(response.status).toBe(200);
    expect(response.headers.get("Link")).toBeNull();
    expect(response.headers.get("Vary")).toBe("Accept");
  });

  it("falls back to the page when the copy asked for does not exist", async () => {
    const response = await respondToPage(
      request("/blog/hello/", "text/markdown"),
      assets(),
    );

    expect(await response.text()).toBe(HTML);
    expect(response.headers.get("Vary")).toBe("Accept");
  });

  it("gives an address the build does not hold the platform's answer, marked Vary: Accept, with no Link", async () => {
    const response = await respondToPage(request("/nope/"), assets());

    expect(response.status).toBe(404);
    expect(response.headers.get("Link")).toBeNull();
    expect(response.headers.get("Vary")).toBe("Accept");
  });

  it("gives each answer the site's headers it lacks and keeps one the platform sent", async () => {
    const files: AssetsFetcher = {
      async fetch() {
        return new Response(HTML, {
          headers: {
            "Content-Type": "text/html",
            "X-Frame-Options": "SAMEORIGIN",
          },
        });
      },
    };
    const site = {
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": "default-src 'self'",
    };

    const page = await respondToPage(request("/guides/theming/"), files, site);
    const copy = await respondToPage(
      request("/guides/theming/", "text/markdown"),
      files,
      site,
    );

    expect(page.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(page.headers.get("Content-Security-Policy")).toBe(
      "default-src 'self'",
    );
    expect(copy.headers.get("Content-Security-Policy")).toBe(
      "default-src 'self'",
    );
  });

  it("keeps a Vary value the platform already sent", async () => {
    const files: AssetsFetcher = {
      async fetch() {
        return new Response(HTML, {
          headers: { "Content-Type": "text/html", Vary: "Accept-Encoding" },
        });
      },
    };

    const response = await respondToPage(request("/guides/theming/"), files);

    expect(response.headers.get("Vary")).toBe("Accept-Encoding, Accept");
  });

  it("answers HEAD the same way, without reading a body", async () => {
    const markdown = await respondToPage(
      request("/guides/theming/", "text/markdown", "HEAD"),
      assets(),
    );
    const page = await respondToPage(
      request("/guides/theming/", undefined, "HEAD"),
      assets(),
    );

    expect(markdown.headers.get("Content-Type")).toContain("text/markdown");
    expect(page.headers.get("Link")).toContain("/guides/theming.md");
  });

  it("hands any other method, and any file, to the platform untouched", async () => {
    const post = assets();
    const file = assets();

    const posted = await respondToPage(
      request("/guides/theming/", "text/markdown", "POST"),
      post,
    );
    const served = await respondToPage(
      request("/guides/theming.md", "text/markdown"),
      file,
    );

    expect(posted.headers.get("Vary")).toBeNull();
    expect(served.headers.get("Vary")).toBeNull();
    expect(post.requested).toEqual(["/guides/theming/"]);
    expect(file.requested).toEqual(["/guides/theming.md"]);
  });
});
