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
import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { privateElements } from "../../lit/privateElements";
import { Attribution, type AttributionProps } from "./Attribution";
import { elementHost } from "./Attribution.css";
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

/**
 * The part's properties as the chrome builds them. The map has started unless
 * a test says otherwise, so the credits show at once. Nothing is wrapped in
 * the services or the map's context: the part reads neither.
 */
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

beforeAll(async () => {
  await privateElements.define();
});

afterEach(() => {
  vi.useRealTimers();
});

/** The private element the part drew. */
function credits(container: Element): CreditsElement {
  return container.querySelector('[data-chrome="attribution"]')
    ?.parentElement as CreditsElement;
}

const button = (name = "Map credits") => screen.getByRole("button", { name });

function popover(container: Element): HTMLElement {
  return container.querySelector(
    '[data-chrome="attribution-popover"]',
  ) as HTMLElement;
}

/** A press of the button, as a browser makes it, then the element's redraw. */
async function press(container: Element) {
  await act(async () => {
    button().click();
    await credits(container).updateComplete;
  });
}

const items = (container: Element) =>
  [...popover(container).querySelectorAll("li")].map(
    (item) => item.textContent,
  );

describe("Attribution", () => {
  it("draws the credits in the commit it is drawn in, with a host that makes no box", () => {
    const { container } = render(<Attribution {...props()} />);

    expect(credits(container).localName).toMatch(/^mapcairn-credits-/);
    expect(credits(container).className).toBe(elementHost);
    // Shown at once: the credits are never a turn behind a started map.
    expect(popover(container).hidden).toBe(false);
    expect(items(container)).toContain("OpenStreetMap contributors");
  });

  it("draws nothing on a server, and no style attribute", () => {
    const html = renderToString(<Attribution {...props()} />);

    expect(html).not.toContain("attribution");
    expect(html).not.toMatch(/style=/);
  });

  it("draws the words it is given, and follows each change", () => {
    const { container, rerender } = render(
      <Attribution {...props({ started: false })} />,
    );
    expect(items(container)).toEqual([
      "OpenStreetMap contributors",
      "MapLibre",
    ]);

    rerender(
      <Attribution
        {...props({
          started: false,
          basemap: { ...BASEMAP, attribution: [{ text: "Another map" }] },
          layerCredits: [{ text: "Layer credit" }],
          aboutLink: { href: "/about", label: "About MapCairn" },
        })}
      />,
    );

    expect(items(container)).toEqual([
      "Another map",
      "MapLibre",
      "Layer credit",
      "About MapCairn",
    ]);
  });

  it("names the button and the popover from its words", async () => {
    const { container } = render(
      <Attribution
        {...props({ started: false, regionName: "Map credits (Pine)" })}
      />,
    );
    await press(container);

    expect(button()).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Map credits (Pine)" })).toBe(
      popover(container),
    );
  });

  it("gives each of two maps' credits the id it is given", () => {
    const { container } = render(
      <>
        <Attribution {...props({ started: false, regionId: "one" })} />
        <Attribution {...props({ started: false, regionId: "two" })} />
      </>,
    );

    const ids = [
      ...container.querySelectorAll('[data-chrome="attribution-popover"]'),
    ].map((region) => region.id);

    expect(ids).toEqual(["one", "two"]);
    expect(
      screen
        .getAllByRole("button", { name: "Map credits" })
        .map((each) => each.getAttribute("aria-controls")),
    ).toEqual(ids);
  });

  it("tells the element when the map has started", () => {
    const { container, rerender } = render(
      <Attribution {...props({ started: false })} />,
    );
    expect(popover(container).hidden).toBe(true);

    rerender(<Attribution {...props({ started: true })} />);

    expect(popover(container).hidden).toBe(false);
  });

  it("hands over the view, so a move closes the credits", async () => {
    const { container, rerender } = render(
      <Attribution {...props({ started: false })} />,
    );
    await press(container);

    await act(async () => {
      rerender(
        <Attribution
          {...props({
            started: false,
            view: { ...DEFAULT_FAKE_VIEW, zoom: 5 },
          })}
        />,
      );
    });

    expect(popover(container).hidden).toBe(true);
  });

  it("hands over the host's hold on the first showing", () => {
    const { container, rerender } = render(
      <Attribution {...props({ introHeld: true })} />,
    );
    expect(popover(container).hidden).toBe(true);

    rerender(<Attribution {...props({ introHeld: false })} />);

    expect(popover(container).hidden).toBe(false);
  });

  it("hands over the map's user zooms", async () => {
    const listeners = new Set<() => void>();
    const { container } = render(
      <Attribution
        {...props({
          onUserZoom: (listener) => {
            listeners.add(listener);
            return () => {
              listeners.delete(listener);
            };
          },
        })}
      />,
    );

    await act(async () => {
      for (const listener of [...listeners]) {
        listener();
      }
      await credits(container).updateComplete;
    });

    expect(button().getAttribute("aria-expanded")).toBe("false");
  });

  it("hands over the preference for reduced motion", () => {
    vi.useFakeTimers();
    const { container } = render(
      <Attribution {...props({ reducedMotion: true })} />,
    );

    act(() => {
      vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS);
    });

    expect(credits(container).reducedMotion).toBe(true);
    vi.advanceTimersByTime(ATTRIBUTION_FADE_MS / 2);
    expect(popover(container).hasAttribute("data-closing")).toBe(false);
  });
});
