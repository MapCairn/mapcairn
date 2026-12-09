// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FakeMessageCatalogue,
  PANEL_MAX_HEIGHT_EXCLUSIVE,
  PANEL_MIN_WIDTH,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import * as searchPill from "../../tools/SearchPill/SearchPill.css";
import { panelLayoutQuery } from "../MapChrome/MapChrome.css";
import * as toolBar from "../ToolBar/ToolBar.css";
import { chromeSkeletonCopy, chromeSkeletonHtml } from "./ChromeSkeleton";

const COPY = chromeSkeletonCopy(new FakeMessageCatalogue());

/** The skeleton's markup, parsed as a browser would parse the server's page. */
function parse(html: string): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = html;
  return host;
}

/** The visible labels of the skeleton's bar buttons. */
const barLabels = (skeleton: Element) =>
  [...skeleton.querySelectorAll('[data-skeleton="bar"] button')].map((found) =>
    found.textContent?.trim(),
  );

const skeletonOf = (html: string) => {
  const root = parse(html).querySelector('[data-testid="chrome-skeleton"]');
  if (root === null) {
    throw new Error("The skeleton's root is missing.");
  }
  return root;
};

describe("chromeSkeletonHtml", () => {
  it("returns one decorative root: hidden from assistive technology and inert", () => {
    const host = parse(chromeSkeletonHtml({ copy: COPY }));
    expect(host.children).toHaveLength(1);
    const root = skeletonOf(chromeSkeletonHtml({ copy: COPY }));
    expect(root).toHaveAttribute("aria-hidden", "true");
    expect(root).toHaveAttribute("inert");
  });

  it("draws every control the real chrome shows by default, in its slots", () => {
    const skeleton = skeletonOf(chromeSkeletonHtml({ copy: COPY }));
    const slot = (name: string) =>
      skeleton.querySelector(`[data-skeleton-slot="${name}"]`);

    expect(slot("top-start")?.querySelector("[data-skeleton]")).toHaveAttribute(
      "data-skeleton",
      "search",
    );
    const endStack = slot("end-stack");
    expect(
      endStack?.querySelector('[data-skeleton="controls"]'),
    ).not.toBeNull();
    expect(endStack?.querySelector('[data-skeleton="zoom"]')).not.toBeNull();
    expect(
      slot("bottom-end")?.querySelector('[data-skeleton="credits"]'),
    ).not.toBeNull();
  });

  it("ignores a field it does not draw, such as the name of the Measure button an older host still gives", () => {
    const withMeasure = {
      ...COPY,
      endStack: { ...COPY.endStack, measure: "Measure" },
    };
    const html = chromeSkeletonHtml({ copy: withMeasure });
    expect(html).toBe(chromeSkeletonHtml({ copy: COPY }));
    expect(html).not.toContain("Measure");
  });

  it("draws the end stack's group with Locate me, and the bar with Layers and Settings, in the slots the live chrome uses", () => {
    const skeleton = skeletonOf(chromeSkeletonHtml({ copy: COPY }));
    const labels = [
      ...skeleton.querySelectorAll('[data-skeleton="controls"] button'),
    ].map((button) => button.getAttribute("aria-label"));
    expect(labels).toEqual(["Locate me"]);
    expect(barLabels(skeleton)).toEqual(["Layers", "Settings"]);
    expect(
      skeleton.querySelector(
        '[data-skeleton-slot="bar"] [data-skeleton="bar"]',
      ),
    ).not.toBeNull();
    expect(skeleton).toHaveAttribute("data-bar", "true");
  });

  it("draws the Directions and Draw buttons of the bar only when the host offers them, in the live bar's order", () => {
    const labelsOf = (options: object) =>
      barLabels(skeletonOf(chromeSkeletonHtml({ copy: COPY, ...options })));
    expect(labelsOf({})).toEqual(["Layers", "Settings"]);
    expect(labelsOf({ directions: true })).toEqual([
      "Layers",
      "Directions",
      "Settings",
    ]);
    expect(labelsOf({ draw: true })).toEqual(["Layers", "Draw", "Settings"]);
    expect(labelsOf({ directions: true, draw: true })).toEqual([
      "Layers",
      "Directions",
      "Draw",
      "Settings",
    ]);
  });

  it("draws the Commands button in the search pill, before Search, and last in the bar, each left out where the other shows, only when the host offers it and the copy has its label", () => {
    const skeleton = (options: object, copy = COPY) =>
      skeletonOf(chromeSkeletonHtml({ copy, ...options }));
    const pillLabels = (options: object, copy = COPY) =>
      [
        ...skeleton(options, copy).querySelectorAll(
          '[data-skeleton="search"] button',
        ),
      ].map((button) => button.getAttribute("aria-label"));
    expect(pillLabels({})).toEqual(["Search"]);
    expect(pillLabels({ commands: true })).toEqual(["Commands", "Search"]);
    expect(barLabels(skeleton({ commands: true }))).toEqual([
      "Layers",
      "Settings",
      "Commands",
    ]);
    const drawn = skeleton({ commands: true });
    expect(
      drawn
        .querySelector('[data-skeleton="search"] [aria-label="Commands"]')
        ?.classList.contains(searchPill.commandsLeftOutWhenNarrow),
    ).toBe(true);
    expect(
      [...drawn.querySelectorAll('[data-skeleton="bar"] button')]
        .find((button) => button.textContent === "Commands")
        ?.classList.contains(toolBar.commandsLeftOutWhenWide),
    ).toBe(true);
    // An older host's copy has no label for it, and the skeleton draws no button without one.
    const older = { ...COPY, bar: { ...COPY.bar, commands: undefined } };
    expect(pillLabels({ commands: true }, older)).toEqual(["Search"]);
    expect(barLabels(skeleton({ commands: true }, older))).toEqual([
      "Layers",
      "Settings",
    ]);
    expect(chromeSkeletonHtml({ copy: COPY, commands: false })).toBe(
      chromeSkeletonHtml({ copy: COPY }),
    );
  });

  it("gives each bar button a visible label, which is its name, with no aria-label to differ from it", () => {
    const skeleton = skeletonOf(
      chromeSkeletonHtml({ copy: COPY, directions: true, draw: true }),
    );
    for (const found of skeleton.querySelectorAll(
      '[data-skeleton="bar"] button',
    )) {
      expect(found.hasAttribute("aria-label")).toBe(false);
      expect(found.textContent?.trim()).not.toBe("");
    }
  });

  it("draws each icon as a decorative svg holding one path", () => {
    const skeleton = skeletonOf(
      chromeSkeletonHtml({ copy: COPY, directions: true, draw: true }),
    );
    const icons = skeleton.querySelectorAll("button svg");
    expect(icons).toHaveLength(skeleton.querySelectorAll("button").length);
    for (const icon of icons) {
      expect(icon).toHaveAttribute("aria-hidden", "true");
      expect(icon).toHaveAttribute("viewBox", "0 0 256 256");
      expect(icon.querySelectorAll("path")).toHaveLength(1);
      expect(icon.querySelector("path")?.getAttribute("d")).toMatch(/^M/);
    }
  });

  it("offers nothing to tab to or click, because it is inert", () => {
    const skeleton = skeletonOf(
      chromeSkeletonHtml({ copy: COPY, directions: true, draw: true }),
    );
    for (const button of skeleton.querySelectorAll("button")) {
      expect(button).toHaveAttribute("tabindex", "-1");
      expect(button).toHaveAttribute("type", "button");
    }
    expect(skeleton.querySelector("input")).toHaveAttribute("readonly");
    expect(skeleton.querySelector("input")).toHaveAttribute("tabindex", "-1");
    expect(
      skeleton.querySelector('button[aria-label="Search"]'),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("writes no style attribute and no script", () => {
    const html = chromeSkeletonHtml({
      copy: COPY,
      directions: true,
      draw: true,
    });
    expect(html).not.toMatch(/\sstyle=/i);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/\son[a-z]+=/i);
  });

  it.each([
    { directions: false, draw: false },
    { directions: true, draw: false },
    { directions: false, draw: true },
    { directions: true, draw: true },
    { directions: true, draw: true, commands: true },
  ])("keeps the markup the server writes for %j", (options) => {
    expect(chromeSkeletonHtml({ copy: COPY, ...options })).toMatchSnapshot();
  });

  it("is a pure function: the same options give the same string", () => {
    const options = { copy: COPY, directions: true, draw: true };
    expect(chromeSkeletonHtml(options)).toBe(chromeSkeletonHtml(options));
  });
});

describe("chromeSkeletonHtml words", () => {
  it("takes every visible and accessible word from the copy it is given, which the host reads from the catalogue", () => {
    const words = chromeSkeletonCopy(
      new FakeMessageCatalogue({
        overrides: {
          "tools.search.places": "Soek plekke",
          "tools.search.label": "Soek",
          "chrome.endStack.controls": "Kaartkontroles",
          "chrome.bar.layers": "Lae",
          "chrome.bar.settings": "Instellings",
          "chrome.endStack.zoomIn": "Zoem in",
          "chrome.attribution.label": "Kaartkrediete",
        },
      }),
    );
    const skeleton = skeletonOf(
      chromeSkeletonHtml({ copy: words, directions: true, draw: true }),
    );
    expect(skeleton.querySelector("input")).toHaveAttribute(
      "placeholder",
      "Soek plekke",
    );
    const labels = [...skeleton.querySelectorAll("[aria-label]")].map(
      (element) => element.getAttribute("aria-label"),
    );
    expect(labels).toEqual(
      expect.arrayContaining([
        "Soek",
        "Kaartkontroles",
        "Zoem in",
        "Kaartkrediete",
      ]),
    );
    expect(barLabels(skeleton)).toEqual([
      "Lae",
      "Directions",
      "Draw",
      "Instellings",
    ]);
  });

  it("reads the same keys as the live controls, so the two say the same words", () => {
    const catalogue = new FakeMessageCatalogue();
    chromeSkeletonCopy(catalogue);
    expect(catalogue.calls.map((call) => call.key)).toEqual(
      expect.arrayContaining([
        "tools.search.places",
        "chrome.bar.layers",
        "chrome.attribution.label",
      ]),
    );
  });
});

describe("chromeSkeletonHtml escaping", () => {
  const PLANTED = `"><img src=x onerror=alert(1)> & 'quoted' <b>bold</b>`;

  const planted = () =>
    chromeSkeletonCopy(
      new FakeMessageCatalogue({
        overrides: {
          "tools.search.places": PLANTED,
          "tools.search.label": PLANTED,
          "chrome.endStack.controls": PLANTED,
          "chrome.bar.layers": PLANTED,
          "chrome.bar.directions": PLANTED,
          "chrome.bar.draw": PLANTED,
          "chrome.bar.settings": PLANTED,
          "chrome.bar.commands": PLANTED,
          "chrome.endStack.locate": PLANTED,
          "chrome.endStack.zoomControls": PLANTED,
          "chrome.endStack.zoomIn": PLANTED,
          "chrome.endStack.zoomOut": PLANTED,
          "chrome.attribution.label": PLANTED,
        },
      }),
    );

  it("escapes every word, so none of it becomes markup", () => {
    const html = chromeSkeletonHtml({
      copy: planted(),
      directions: true,
      draw: true,
      commands: true,
    });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&quot;&gt;&lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain("&amp;");
    expect(html).toContain("&#39;quoted&#39;");
    const skeleton = skeletonOf(html);
    expect(skeleton.querySelector("img")).toBeNull();
    expect(skeleton.querySelector("b")).toBeNull();
  });

  it("writes a missing or non-text word safely, rather than throwing", () => {
    const missing = {
      ...COPY,
      search: { ...COPY.search, placeholder: undefined as unknown as string },
      credits: null as unknown as string,
      endStack: { ...COPY.endStack, locate: 42 as unknown as string },
    };
    const html = chromeSkeletonHtml({ copy: missing });
    const skeleton = skeletonOf(html);
    expect(skeleton.querySelector("input")?.hasAttribute("placeholder")).toBe(
      false,
    );
    expect(
      skeleton
        .querySelector('[data-skeleton="credits"] button')
        ?.getAttribute("aria-label"),
    ).toBe("");
    expect(skeleton.querySelector('[aria-label="42"]')).not.toBeNull();
    expect(html).not.toContain("undefined");
    expect(html).not.toContain("null");
  });

  it("gives every word back unchanged once the browser has read it", () => {
    const skeleton = skeletonOf(
      chromeSkeletonHtml({
        copy: planted(),
        directions: true,
        draw: true,
        commands: true,
      }),
    );
    expect(skeleton.querySelector("input")?.getAttribute("placeholder")).toBe(
      PLANTED,
    );
    const labels = [...skeleton.querySelectorAll("[aria-label]")].map(
      (element) => element.getAttribute("aria-label"),
    );
    expect(labels).toHaveLength(8);
    expect(new Set(labels)).toEqual(new Set([PLANTED]));
    expect(new Set(barLabels(skeleton))).toEqual(new Set([PLANTED]));
    expect(barLabels(skeleton)).toHaveLength(5);
  });
});

describe("panelLayoutQuery", () => {
  it("is built from the constants chooseLayout uses, so the two cannot drift", () => {
    expect(panelLayoutQuery).toBe(
      `(min-width: ${PANEL_MIN_WIDTH}px), (height < ${PANEL_MAX_HEIGHT_EXCLUSIVE}px)`,
    );
  });
});
