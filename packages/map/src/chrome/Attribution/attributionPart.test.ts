// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapDefinition,
  createMessageCatalogue,
  DEFAULT_FAKE_VIEW,
  EN_GB_CATALOGUE,
  FAKE_VECTOR_BASEMAP,
  type LayerAttribution,
} from "@mapcairn/core";
import { act, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { definePrivateElements } from "../../lit/elements";
import { type MountedLeaf, mountLeaf } from "../../lit/mountLeaf";
import type { PrivateElementTags } from "../../lit/privateElements";
import { elementHost } from "./Attribution.css";
import { attributionPart } from "./attributionPart";
import type { AttributionProps } from "./attributionProps";
import type { CreditsElement } from "./CreditsElement";
import { type AttributionAboutLink, creditsContent } from "./creditsContent";
import { ATTRIBUTION_FADE_MS, ATTRIBUTION_INTRO_MS } from "./creditsSession";

const BASEMAP: BasemapDefinition = {
  ...FAKE_VECTOR_BASEMAP,
  attribution: [
    { text: "OpenStreetMap contributors", href: "https://osm.example/copy" },
  ],
};

const messages = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);

/** What the part is given besides its credits' words, which {@link props} builds. */
interface Given extends Partial<AttributionProps> {
  readonly basemap?: BasemapDefinition;
  readonly layerCredits?: readonly LayerAttribution[];
  readonly aboutLink?: AttributionAboutLink;
  readonly regionName?: string;
}

/** The part's properties as the chrome builds them; the map has started unless a test says otherwise. */
function props({
  basemap = BASEMAP,
  layerCredits = [],
  aboutLink,
  regionName = "Map credits",
  ...own
}: Given = {}): AttributionProps {
  return {
    content: creditsContent({
      basemap,
      layerCredits,
      aboutLink,
      messages,
      regionName,
    }),
    regionId: "credits-region",
    started: true,
    view: DEFAULT_FAKE_VIEW,
    reducedMotion: false,
    onUserZoom: () => () => {},
    ...own,
  };
}

let tags: PrivateElementTags;
const drawn: MountedLeaf<"credits", AttributionProps>[] = [];

beforeAll(() => {
  tags = definePrivateElements();
});

afterEach(() => {
  for (const credits of drawn.splice(0)) {
    credits.destroy();
  }
  vi.useRealTimers();
});

function draw(given: Given = {}) {
  const own = props(given);
  const credits = mountLeaf(tags, attributionPart, own);
  drawn.push(credits);
  document.body.append(credits.element);
  // The element starts its session only once it is in the page, as the chrome's draw does.
  credits.update(own);
  return credits;
}

const elementOf = (credits: { element: Element }) =>
  credits.element as CreditsElement;
const button = (name = "Map credits") => screen.getByRole("button", { name });
const popover = () =>
  document.querySelector('[data-chrome="attribution-popover"]') as HTMLElement;
const items = () =>
  [...popover().querySelectorAll("li")].map((item) => item.textContent);

/** A press of the button, as a browser makes it, then the element's redraw. */
async function press(credits: { element: Element }) {
  await act(async () => {
    button().click();
    await elementOf(credits).updateComplete;
  });
}

describe("attributionPart", () => {
  it("draws the credits at once, with a host that makes no box", () => {
    const credits = draw();

    expect(credits.element.localName).toMatch(/^mapcairn-credits-/);
    expect(credits.element.className).toBe(elementHost);
    // Shown at once: the credits are never a turn behind a started map.
    expect(popover().hidden).toBe(false);
    expect(items()).toContain("OpenStreetMap contributors");
  });

  it("draws the words it is given, and follows each change", () => {
    const credits = draw({ started: false });
    expect(items()).toEqual(["OpenStreetMap contributors", "MapLibre"]);

    credits.update(
      props({
        started: false,
        basemap: { ...BASEMAP, attribution: [{ text: "Another map" }] },
        layerCredits: [{ text: "Layer credit" }],
        aboutLink: { href: "/about", label: "About MapCairn" },
      }),
    );

    expect(items()).toEqual([
      "Another map",
      "MapLibre",
      "Layer credit",
      "About MapCairn",
    ]);
  });

  it("names the button and the popover from its words", async () => {
    const credits = draw({ started: false, regionName: "Map credits (Pine)" });
    await press(credits);

    expect(button()).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Map credits (Pine)" })).toBe(
      popover(),
    );
  });

  it("gives each of two maps' credits the id it is given", () => {
    draw({ started: false, regionId: "one" });
    draw({ started: false, regionId: "two" });

    const ids = [
      ...document.querySelectorAll('[data-chrome="attribution-popover"]'),
    ].map((region) => region.id);

    expect(ids).toEqual(["one", "two"]);
    expect(
      screen
        .getAllByRole("button", { name: "Map credits" })
        .map((each) => each.getAttribute("aria-controls")),
    ).toEqual(ids);
  });

  it("tells the element when the map has started", () => {
    const credits = draw({ started: false });
    expect(popover().hidden).toBe(true);

    credits.update(props({ started: true }));

    expect(popover().hidden).toBe(false);
  });

  it("hands over the view, so a move closes the credits", async () => {
    const credits = draw({ started: false });
    await press(credits);

    await act(async () => {
      credits.update(
        props({
          started: false,
          view: { ...DEFAULT_FAKE_VIEW, zoom: 5 },
        }),
      );
      await elementOf(credits).updateComplete;
    });

    expect(popover().hidden).toBe(true);
  });

  it("hands over the host's hold on the first showing", () => {
    const credits = draw({ introHeld: true });
    expect(popover().hidden).toBe(true);

    credits.update(props({ introHeld: false }));

    expect(popover().hidden).toBe(false);
  });

  it("hands over the map's user zooms", async () => {
    const listeners = new Set<() => void>();
    const credits = draw({
      onUserZoom: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    });

    await act(async () => {
      for (const listener of [...listeners]) {
        listener();
      }
      await elementOf(credits).updateComplete;
    });

    expect(button().getAttribute("aria-expanded")).toBe("false");
  });

  it("hands over the preference for reduced motion", () => {
    vi.useFakeTimers();
    const credits = draw({ reducedMotion: true });

    act(() => {
      vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS);
    });

    expect(elementOf(credits).reducedMotion).toBe(true);
    vi.advanceTimersByTime(ATTRIBUTION_FADE_MS / 2);
    expect(popover().hasAttribute("data-closing")).toBe(false);
  });
});
