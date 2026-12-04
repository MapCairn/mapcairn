// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A page with Afrikaans content in a template, as the server writes it. */
function writePage(): void {
  document.documentElement.lang = "en-GB";
  document.title = "Privacy policy";
  document.body.innerHTML = `<main>English<template data-language="af" data-title="Privaatheidsbeleid">Afrikaans</template></main>`;
}

beforeEach(() => {
  vi.resetModules();
  writePage();
  localStorage.clear();
});

afterEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
});

describe.each(["./privacy", "./error"])("the %s entry", (entry) => {
  it("shows the page in the language the device wants when it loads", async () => {
    localStorage.setItem("mapcairn:language", JSON.stringify("af"));

    await import(/* @vite-ignore */ entry);

    expect(document.documentElement.lang).toBe("af");
    expect(document.title).toBe("Privaatheidsbeleid");
    expect(document.querySelector("main")?.textContent).toBe("Afrikaans");
  });

  it("leaves the English page as written for an English device", async () => {
    await import(/* @vite-ignore */ entry);

    expect(document.documentElement.lang).toBe("en-GB");
    expect(document.querySelector("main")?.textContent).toContain("English");
  });
});

vi.mock("@mapcairn/map", async (importOriginal) =>
  (await import("../host/mapElementStandIn")).withStandInElement(
    await importOriginal<object>(),
  ),
);

describe("the map entry", () => {
  it("puts the map element in the stage and hands the placeholder over to it", async () => {
    document.body.innerHTML = `<div data-map-stage><main id="map" data-map-placeholder></main><template data-brand-template><span>MapCairn</span></template></div>`;

    await import("./map");

    const stage = document.querySelector("[data-map-stage]");
    const element = stage?.firstElementChild;
    expect(element?.localName).toBe("mapcairn-map");
    expect(element?.getAttribute("main-landmark")).toBe("");
    expect(document.querySelector("[data-map-placeholder]")).not.toBeNull();

    // Once the element holds its map region, the placeholder goes.
    const region = document.createElement("section");
    region.setAttribute("data-map-host", "");
    element?.append(region);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(document.querySelector("[data-map-placeholder]")).toBeNull();
    expect(stage?.querySelector("mapcairn-map")).toBe(element);
  });
});

describe("the design entry", () => {
  it("draws a map in each box the style guide's server markup leaves, and the theme control", async () => {
    document.body.innerHTML = `<div data-theme-control></div><div data-example-map data-label="First"></div>`;

    await import("./design");

    expect(
      document
        .querySelector("[data-example-map] > mapcairn-map")
        ?.getAttribute("label"),
    ).toBe("First");
    expect(document.querySelector('[role="radiogroup"]')).not.toBeNull();
  });
});
