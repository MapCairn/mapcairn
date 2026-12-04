// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import testAssets from "../../workers/testPageAssets";
import { HOST_THEMES } from "../designGuide/hostThemes";
import { DESIGN_GUIDE_MARKER } from "../designGuide/marker";
import { createApp } from "./app";
import { registerDesignGuide } from "./designGuide";

const reactRouter = vi.fn(async (_request: Request) => new Response("router"));

/** The app as an e2e build runs it, with the guide's routes. */
const guideApp = () =>
  createApp({
    pageAssets: testAssets,
    reactRouter,
    mode: "e2e",
    designGuide: registerDesignGuide,
    development: false,
  });

/** A request to the guide app. */
const get = (path: string, init: RequestInit = {}) =>
  guideApp().fetch(new Request(`https://mapcairn.com${path}`, init));

beforeEach(() => {
  reactRouter.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the style guide's page", () => {
  it("is a nonced page of its own, kept out of search engines, with the marker and its script", async () => {
    const response = await get("/design");
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html");
    expect(html).toContain("<title>Design system | MapCairn</title>");
    expect(html).toContain('<meta name="robots" content="noindex"');
    expect(html).toContain(`data-design-guide="${DESIGN_GUIDE_MARKER}"`);
    expect(html).toContain(`src="${testAssets.design?.script}"`);
    expect(reactRouter).not.toHaveBeenCalled();
  });

  it("answers any other method with 405 and Allow", async () => {
    const response = await get("/design", { method: "POST", body: "{}" });

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, HEAD");
  });
});

describe("the two-maps page", () => {
  it("labels the two boxes by default", async () => {
    const html = await (await get("/design/two-maps")).text();

    expect(html).toContain("<title>Two maps | MapCairn</title>");
    expect(html).toContain('data-label="First"');
    expect(html).toContain('data-label="Second"');
  });

  it("leaves them unlabelled with the query", async () => {
    const html = await (await get("/design/two-maps?unlabelled")).text();

    expect(html).not.toContain("data-label=");
    const template = document.createElement("template");
    template.innerHTML = html;
    expect(
      template.content.querySelectorAll("[data-example-map]"),
    ).toHaveLength(2);
  });
});

describe("the host theme stylesheets", () => {
  it("serves each theme as a stylesheet scoped to its selector, with the guide's marker", async () => {
    for (const [name, theme] of Object.entries(HOST_THEMES)) {
      const response = await get(`/design/host-theme/${name}`);

      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe(
        "text/css; charset=utf-8",
      );
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(response.headers.get("X-Mapcairn-Design-Guide")).toBe(
        DESIGN_GUIDE_MARKER,
      );
      expect(await response.text()).toContain(theme.scope);
    }
  });

  it("gives the themes that stand in for separate maps different scopes", () => {
    const scopes = Object.values(HOST_THEMES)
      .map((theme) => theme.scope)
      .filter((scope) => scope !== ":root");

    expect(scopes.length).toBeGreaterThan(1);
    expect(new Set(scopes).size).toBe(scopes.length);
  });

  it("scopes the page-wide themes to the root, where each applies on its own", () => {
    for (const name of ["wide", "square", "round"]) {
      expect(HOST_THEMES[name]?.scope).toBe(":root");
    }
  });

  it("answers 404 for a name it does not hold, including one on the object's prototype", async () => {
    expect((await get("/design/host-theme/missing")).status).toBe(404);
    expect((await get("/design/host-theme/toString")).status).toBe(404);
  });
});

describe("a build without the guide", () => {
  it("finds no guide page, whether or not the routes are handed over", async () => {
    for (const designGuide of [undefined, registerDesignGuide]) {
      const app = createApp({
        pageAssets: testAssets,
        reactRouter,
        mode: "production",
        designGuide,
        development: false,
      });
      for (const path of [
        "/design",
        "/design/two-maps",
        "/design/host-theme/ink",
      ]) {
        const response = await app.fetch(
          new Request(`https://mapcairn.com${path}`),
        );
        expect(response.status, path).toBe(404);
      }
    }
    expect(reactRouter).not.toHaveBeenCalled();
  });
});
