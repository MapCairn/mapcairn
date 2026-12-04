/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { tokenValues } from "@mapcairn/theme";
import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { renderFragment } from "../server/render";
import { APP_ICONS } from "./appIcons";
import {
  DESIGN_GUIDE_MARKER,
  DesignGuide,
  GUIDE_SECTIONS,
} from "./DesignGuide";
import { CONTRAST_PAIRS } from "./guideData";

vi.setConfig({ testTimeout: 20_000 });

let html = "";

/** Puts the server's markup for the guide in the document, as the browser receives it. */
function renderGuide(): void {
  document.body.innerHTML = html;
}

beforeAll(async () => {
  html = await renderFragment(<DesignGuide />);
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

describe("DesignGuide", () => {
  it("has one h1, a main landmark and a navigation landmark", () => {
    renderGuide();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "On this page" }),
    ).toBeInTheDocument();
  });

  it("links to every section from the nav, and each section has its heading", () => {
    renderGuide();
    const nav = screen.getByRole("navigation", { name: "On this page" });
    for (const section of GUIDE_SECTIONS) {
      expect(
        within(nav).getByRole("link", { name: section.title }),
      ).toHaveAttribute("href", `#${section.id}`);
      const region = screen.getByRole("region", { name: section.title });
      expect(region).toHaveAttribute("id", section.id);
      expect(
        within(region).getByRole("heading", { level: 2, name: section.title }),
      ).toBeInTheDocument();
    }
  });

  it("renders the marker the build check looks for", () => {
    renderGuide();
    expect(DESIGN_GUIDE_MARKER).toBe("MAPCAIRN_DESIGN_GUIDE_MARKER");
    expect(screen.getByRole("main")).toHaveAttribute(
      "data-design-guide",
      DESIGN_GUIDE_MARKER,
    );
  });

  it("shows every colour role with light and dark hex values", () => {
    renderGuide();
    const colour = screen.getByRole("region", { name: "Colour" });
    for (const role of tokenValues.colourRoleNames) {
      expect(within(colour).getByTestId(`colour-${role}`)).toHaveTextContent(
        role,
      );
    }
    expect(within(colour).getAllByText(/^#[0-9a-f]{6,8}$/).length).toBe(
      tokenValues.colourRoleNames.length * 2,
    );
  });

  it("lists every contrast pair, all passing", () => {
    renderGuide();
    const table = screen.getByRole("table", { name: /contrast/i });
    // One header row plus one row per pair.
    expect(within(table).getAllByRole("row")).toHaveLength(
      CONTRAST_PAIRS.length + 1,
    );
    expect(within(table).queryByText(/Fail/)).toBeNull();
    expect(within(table).getAllByText(/Pass/).length).toBe(
      CONTRAST_PAIRS.length * 2,
    );
  });

  it("shows the type scale, spacing, radii, elevation, motion and z layers from the tokens", () => {
    renderGuide();
    const type = screen.getByRole("region", { name: "Type" });
    for (const name of Object.keys(tokenValues.typeScale)) {
      expect(within(type).getByTestId(`type-${name}`)).toBeInTheDocument();
    }
    const spacing = screen.getByRole("region", { name: "Spacing" });
    for (const value of Object.values(tokenValues.space)) {
      expect(within(spacing).getAllByText(value).length).toBeGreaterThan(0);
    }
    const radii = screen.getByRole("region", { name: "Radii" });
    for (const name of Object.keys(tokenValues.radius)) {
      expect(within(radii).getByText(name)).toBeInTheDocument();
    }
    const elevation = screen.getByRole("region", { name: "Elevation" });
    expect(within(elevation).getByText("floating")).toBeInTheDocument();
    expect(within(elevation).getByText("sheet")).toBeInTheDocument();
    const motion = screen.getByRole("region", { name: "Motion" });
    for (const value of Object.values(tokenValues.motion.duration)) {
      expect(within(motion).getByText(value)).toBeInTheDocument();
    }
    const layers = screen.getByRole("region", { name: "Z layers" });
    expect(
      within(layers)
        .getAllByRole("listitem")
        .map((item) => item.dataset.layer),
    ).toEqual([...tokenValues.zLayerOrder]);
  });

  it("shows the brand mark and name, the mark decorative", () => {
    renderGuide();
    const brand = screen.getByRole("region", { name: "Brand" });
    expect(within(brand).getAllByTestId("brand-mark").length).toBeGreaterThan(
      0,
    );
    expect(within(brand).getAllByTestId("brand-name").length).toBeGreaterThan(
      0,
    );
    for (const mark of within(brand).getAllByTestId("brand-mark")) {
      expect(mark).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("draws every icon the app uses, with its name", () => {
    renderGuide();
    const icons = screen.getByRole("region", { name: "Icons" });
    for (const name of Object.keys(APP_ICONS)) {
      expect(within(icons).getByText(name)).toBeInTheDocument();
    }
  });

  it("leaves one box for the map element, labelled for the script to read, with its loading text", () => {
    renderGuide();
    const section = screen.getByRole("region", { name: "Map element" });
    const slots = section.querySelectorAll("[data-example-map]");
    expect(slots).toHaveLength(1);
    expect(slots[0]?.getAttribute("data-label")).toBe("Example map");
    expect(slots[0]).toHaveTextContent("Loading the map");
    expect(section.querySelectorAll("mapcairn-map")).toHaveLength(0);
    expect(screen.getAllByRole("main")).toHaveLength(1);
  });

  it("draws four host-theme probes, each with an accent, a tint and a panel", () => {
    renderGuide();
    const section = screen.getByRole("region", { name: "Host themes" });
    for (const id of ["green", "brown", "sage", "plain"]) {
      const probe = within(section).getByTestId(`probe-${id}`);
      for (const name of ["accent", "tint", "panel"]) {
        expect(probe.querySelectorAll(`[data-probe="${name}"]`)).toHaveLength(
          1,
        );
      }
    }
  });

  it("shows no primitive of the SDK, whose states are shown on the fixture page", () => {
    renderGuide();
    const main = screen.getByRole("main");
    expect(within(main).queryByRole("switch")).toBeNull();
    expect(within(main).queryByRole("slider")).toBeNull();
    expect(within(main).queryByRole("alert")).toBeNull();
    expect(
      screen.queryByRole("heading", { level: 3, name: "IconButton" }),
    ).toBeNull();
  });

  it("leaves the theme control for the script, with its loading text", () => {
    renderGuide();
    const slot = document.querySelector("[data-theme-control]");
    expect(slot).toHaveTextContent("Loading the theme control");
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });

  it("starts the font check as pending, in words and as data", () => {
    renderGuide();
    const gate = screen.getByTestId("font-gate");
    expect(gate).toHaveAttribute("data-font-loaded", "pending");
    expect(gate).toHaveTextContent("Checking which font is rendering");
  });

  it("makes its skip link move focus to the main landmark", () => {
    renderGuide();
    const link = screen.getByRole("link", { name: "Skip to content" });
    expect(link).toHaveAttribute("href", "#design-guide-main");
    expect(link).toHaveAttribute("data-skip-link");
    expect(document.getElementById("design-guide-main")).toBe(
      screen.getByRole("main"),
    );
  });
});

describe("DesignGuide as the server writes it", () => {
  it("has no style attributes, which the CSP would block", () => {
    const template = document.createElement("template");
    template.innerHTML = html;
    expect(template.content.querySelector("[style]")).toBeNull();
  });

  it("has every section", () => {
    for (const section of GUIDE_SECTIONS) {
      expect(html).toContain(`id="${section.id}"`);
    }
  });
});
