// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapDefinition,
  createFakeServices,
  DEFAULT_FAKE_VIEW,
  FAKE_VECTOR_BASEMAP,
} from "@mapcairn/core";
import { act, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MapContext } from "../../host";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider } from "../../services";
import { renderChrome, testMapContext } from "../MapChrome/chromeTestHarness";
import { Attribution } from "./Attribution";
import { elementHost } from "./Attribution.css";
import type { CreditsElement } from "./CreditsElement";
import { ATTRIBUTION_FADE_MS, ATTRIBUTION_INTRO_MS } from "./creditsSession";

const BASEMAP: BasemapDefinition = {
  ...FAKE_VECTOR_BASEMAP,
  attribution: [
    { text: "OpenStreetMap contributors", href: "https://osm.example/copy" },
  ],
};

/** A map with no engine, so the credits start collapsed. */
const SETTLED = testMapContext({ adapter: null });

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
    const { container } = renderChrome(<Attribution basemap={BASEMAP} />);

    expect(credits(container).localName).toMatch(/^mapcairn-credits-/);
    expect(credits(container).className).toBe(elementHost);
    // Shown at once: the credits are never a turn behind a started map.
    expect(popover(container).hidden).toBe(false);
    expect(items(container)).toContain("OpenStreetMap contributors");
  });

  it("draws nothing on a server, and no style attribute", () => {
    const html = renderToString(
      <ServicesProvider services={createFakeServices()}>
        <MapContext.Provider value={testMapContext()}>
          <Attribution basemap={BASEMAP} />
        </MapContext.Provider>
      </ServicesProvider>,
    );

    expect(html).not.toContain("attribution");
    expect(html).not.toMatch(/style=/);
  });

  it("hands over the basemap, the layer credits and the About link, and follows each", () => {
    const { container, rerenderChrome } = renderChrome(
      <Attribution basemap={BASEMAP} />,
      { map: SETTLED },
    );
    expect(items(container)).toEqual([
      "OpenStreetMap contributors",
      "MapLibre",
    ]);

    rerenderChrome(
      <Attribution
        basemap={{ ...BASEMAP, attribution: [{ text: "Another map" }] }}
        layerCredits={[{ text: "Layer credit" }]}
        aboutLink={{ href: "/about", label: "About MapCairn" }}
      />,
    );

    expect(items(container)).toEqual([
      "Another map",
      "MapLibre",
      "Layer credit",
      "About MapCairn",
    ]);
  });

  it("names the button and the popover from the catalogue, with the map's label on the popover", async () => {
    const { container, services } = renderChrome(
      <Attribution basemap={BASEMAP} />,
      { map: testMapContext({ adapter: null, label: "Pine" }) },
    );
    await press(container);

    expect(button()).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Map credits (Pine)" })).toBe(
      popover(container),
    );
    expect(services.fakes.messages.calls.map((call) => call.key)).toContain(
      "chrome.attribution.label",
    );
  });

  it("gives each of two maps' credits an id of its own", () => {
    const { container } = renderChrome(
      <>
        <Attribution basemap={BASEMAP} />
        <Attribution basemap={BASEMAP} />
      </>,
      { map: SETTLED },
    );

    const ids = [
      ...container.querySelectorAll('[data-chrome="attribution-popover"]'),
    ].map((region) => region.id);

    expect(new Set(ids).size).toBe(2);
    expect(ids.every((id) => id !== "")).toBe(true);
    expect(
      screen
        .getAllByRole("button", { name: "Map credits" })
        .map((each) => each.getAttribute("aria-controls")),
    ).toEqual(ids);
  });

  it("tells the element when the map has started", () => {
    const { container, rerenderChrome } = renderChrome(
      <Attribution basemap={BASEMAP} />,
      { map: SETTLED },
    );
    expect(popover(container).hidden).toBe(true);

    rerenderChrome(<Attribution basemap={BASEMAP} />, {
      map: testMapContext(),
    });

    expect(popover(container).hidden).toBe(false);
  });

  it("hands over the view, so a move closes the credits", async () => {
    const { container, rerenderChrome } = renderChrome(
      <Attribution basemap={BASEMAP} />,
      { map: SETTLED },
    );
    await press(container);

    await act(async () => {
      rerenderChrome(<Attribution basemap={BASEMAP} />, {
        map: testMapContext({
          adapter: null,
          view: { ...DEFAULT_FAKE_VIEW, zoom: 5 },
        }),
      });
    });

    expect(popover(container).hidden).toBe(true);
  });

  it("hands over the host's hold on the first showing", () => {
    const { container, rerenderChrome } = renderChrome(
      <Attribution basemap={BASEMAP} introHeld />,
    );
    expect(popover(container).hidden).toBe(true);

    rerenderChrome(<Attribution basemap={BASEMAP} introHeld={false} />);

    expect(popover(container).hidden).toBe(false);
  });

  it("hands over the map's user zooms", async () => {
    const listeners = new Set<() => void>();
    const { container } = renderChrome(<Attribution basemap={BASEMAP} />, {
      map: testMapContext({
        onUserZoom: (listener) => {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
      }),
    });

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
    const services = createFakeServices();
    services.fakes.preferences.set({ reducedMotion: true });
    const { container } = renderChrome(<Attribution basemap={BASEMAP} />, {
      services,
    });

    act(() => {
      vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS);
    });

    expect(credits(container).reducedMotion).toBe(true);
    vi.advanceTimersByTime(ATTRIBUTION_FADE_MS / 2);
    expect(popover(container).hasAttribute("data-closing")).toBe(false);
  });
});
