// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { act } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
  mountWithSlots,
} from "./elementTestHarness";
import { MountMapError } from "./MountMapError";

afterEach(destroyMounted);

describe("the id of the map region", () => {
  it("is the one a page gave, on the map region and nowhere else", async () => {
    const element = container();
    await drawn(mountOn(element, harness(), { regionId: "depots-map" }));
    const region = document.getElementById("depots-map");
    expect(region?.hasAttribute("data-map-host")).toBe(true);
    expect(region?.tagName).toBe("SECTION");
    expect(element.querySelectorAll("#depots-map")).toHaveLength(1);
  });

  it("leaves the ids that link parts of the interface to the map's own prefix", async () => {
    const element = container();
    await drawn(
      mountOn(element, harness(), {
        regionId: "depots-map",
        tools: ["search"],
      }),
    );
    const others = [...element.querySelectorAll("[id]")].filter(
      (node) => node.id !== "depots-map",
    );
    expect(others.length).toBeGreaterThan(0);
    for (const node of others) {
      expect(node.id).toMatch(/^_?mc\d+[a-z0-9]*-/);
    }
  });

  it("gives the region no id when none was given", async () => {
    const element = container();
    await drawn(mountOn(element, harness()));
    expect(element.querySelector("[data-map-host]")?.id).toBe("");
  });

  it.each([
    ["has a space", "two words"],
    ["is empty", ""],
    ["is not text", 7],
  ])("refuses an id that %s, naming the option", (_why, regionId) => {
    expect(() =>
      mountOn(container(), harness(), { regionId: regionId as string }),
    ).toThrow(MountMapError);
    expect(() =>
      mountOn(container(), harness(), { regionId: regionId as string }),
    ).toThrow(/regionId/);
  });
});

describe("the main landmark", () => {
  it("wraps the map region in main when the page asks, and only then", async () => {
    const element = container();
    await drawn(mountOn(element, harness(), { mainLandmark: true }));
    const main = element.querySelector("main");
    expect(main).not.toBeNull();
    expect(main?.querySelector("[data-map-host]")).not.toBeNull();
  });

  it("draws none when the page says no", async () => {
    const element = container();
    await drawn(mountOn(element, harness(), { mainLandmark: false }));
    expect(element.querySelector("main")).toBeNull();
  });

  it("refuses a value that is not true or false", () => {
    expect(() =>
      mountOn(container(), harness(), { mainLandmark: "yes" as never }),
    ).toThrow(/mainLandmark must be true or false/);
  });
});

describe("the brand container", () => {
  const withSheet = { tools: ["settings"] } as const;

  function sheetBrand(element: HTMLElement): HTMLElement | null {
    return element.querySelector<HTMLElement>('[data-testid="sheet-brand"]');
  }

  it("draws no row while it is empty, and a row once a plain append fills it", async () => {
    const element = container();
    const brand = document.createElement("div");
    await drawn(mountWithSlots(element, harness(), withSheet, { brand }));
    expect(sheetBrand(element)).toBeNull();
    brand.append("MapCairn");
    await vi.waitFor(() => {
      expect(sheetBrand(element)?.contains(brand)).toBe(true);
    });
    brand.replaceChildren();
    await vi.waitFor(() => expect(sheetBrand(element)).toBeNull());
  });

  it("draws no row for a comment, an empty or blank text node, and a row once text with something in it is written", async () => {
    const element = container();
    const brand = document.createElement("div");
    brand.append(
      document.createComment("a mark goes here"),
      document.createTextNode(""),
      document.createTextNode("   "),
    );
    await drawn(mountWithSlots(element, harness(), withSheet, { brand }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sheetBrand(element)).toBeNull();
    const text = brand.appendChild(document.createTextNode(""));
    text.data = "Depots";
    await vi.waitFor(() => expect(sheetBrand(element)).not.toBeNull());
  });

  it("shows what a React portal renders into it", async () => {
    const element = container();
    const brand = document.createElement("div");
    await drawn(mountWithSlots(element, harness(), withSheet, { brand }));
    const hostRoot = createRoot(document.createElement("div"));
    await act(async () => {
      hostRoot.render(createPortal(<b data-testid="mark">Depots</b>, brand));
    });
    await vi.waitFor(() => {
      expect(sheetBrand(element)?.querySelector("b")?.textContent).toBe(
        "Depots",
      );
    });
    await act(async () => hostRoot.unmount());
  });

  it("is decorative: the row is hidden from assistive technology and holds nothing to focus", async () => {
    const element = container();
    const brand = document.createElement("div");
    brand.append(document.createElement("button"));
    await drawn(mountWithSlots(element, harness(), withSheet, { brand }));
    await vi.waitFor(() => expect(sheetBrand(element)).not.toBeNull());
    expect(sheetBrand(element)?.getAttribute("aria-hidden")).toBe("true");
    expect(brand.parentElement?.hasAttribute("inert")).toBe(true);
  });

  it("keeps the host's nodes in it when the map is destroyed, and takes none of them away", async () => {
    const element = container();
    const brand = document.createElement("div");
    const mark = document.createElement("span");
    brand.append(mark);
    const handle = mountWithSlots(element, harness(), withSheet, { brand });
    await drawn(handle);
    await vi.waitFor(() => expect(sheetBrand(element)).not.toBeNull());
    handle.destroy();
    expect(brand.contains(mark)).toBe(true);
    expect(element.contains(brand)).toBe(false);
  });

  it("is drawn again in a map mounted next on the same container", async () => {
    const element = container();
    const brand = document.createElement("div");
    brand.append("Depots");
    const first = mountWithSlots(element, harness(), withSheet, { brand });
    await drawn(first);
    first.destroy();
    const second = mountWithSlots(element, harness(), withSheet, { brand });
    await drawn(second);
    await vi.waitFor(() => {
      expect(sheetBrand(element)?.contains(brand)).toBe(true);
    });
  });
});
