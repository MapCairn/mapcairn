// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import { elementHost } from "./MapReadout.css";
import type { ReadoutElement } from "./ReadoutElement";
import type { ReadoutContent } from "./readoutContent";
import { SCALE_BAR_MAX_WIDTH_PX } from "./readoutContent";
import { SCALE_BAR_IDLE_MS } from "./scaleFade";

const tags = definePrivateElements();

const POSITION = "-26.20410, 28.04730";
const CONTENT: ReadoutContent = {
  landmarkName: "Map scale",
  scale: { label: "200 m", spokenLabel: "Scale: 200 metres", ratio: 0.5 },
  coordinates: {
    position: POSITION,
    zoom: { shown: "z 12.4", spoken: ", Zoom 12.4" },
  },
};

type Settable = Partial<
  Pick<ReadoutElement, "content" | "zoom" | "hostElement" | "reducedMotion">
> & { readonly onCursorLeave?: () => void };

async function mountReadout(
  properties: Settable = {},
): Promise<ReadoutElement> {
  const element = document.createElement(tags.readout) as ReadoutElement;
  element.content = CONTENT;
  element.zoom = 12;
  Object.assign(element, properties);
  return mountElement(element);
}

async function set(element: ReadoutElement, properties: Settable) {
  Object.assign(element, properties);
  await element.updateComplete;
}

const readout = () => screen.getByTestId("map-readout");
const image = () => screen.getByRole("img");
const idle = () => image().getAttribute("data-idle");

/** A map host whose focus is keyboard focus. */
function mapHost(): HTMLElement {
  const host = document.createElement("section");
  Object.defineProperty(host, "matches", {
    value: (selector: string) => selector === ":focus-visible",
  });
  document.body.append(host);
  hosts.push(host);
  return host;
}

const hosts: HTMLElement[] = [];

const focusIn = (host: HTMLElement) => {
  host.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
};

afterEach(() => {
  unmountElements();
  for (const host of hosts.splice(0)) {
    host.remove();
  }
  vi.useRealTimers();
});

describe("the private readout element", () => {
  it("is a landmark named as it is told, in the light DOM, with a host that makes no box", async () => {
    const element = await mountReadout();
    element.className = elementHost;

    const region = screen.getByRole("region", { name: "Map scale" });
    expect(region.tagName).toBe("SECTION");
    expect(region).toBe(readout());
    expect(region.getAttribute("data-chrome")).toBe("map-readout");
    expect(region.parentElement).toBe(element);
    expect(element.shadowRoot).toBeNull();
    // The only styles are the two the element writes with CSSOM.
    expect([...element.querySelectorAll("[style]")]).toEqual([
      screen.getByTestId("scale-bar-track"),
    ]);
  });

  it("draws the scale bar as an image named with the spoken scale, its label isolated", async () => {
    await mountReadout();

    const bar = screen.getByRole("img", { name: "Scale: 200 metres" });
    expect(bar.getAttribute("data-chrome")).toBe("scale-bar");
    expect(bar.textContent).toBe("200 m");
    expect(screen.getByText("200 m").tagName).toBe("BDI");
    expect(screen.getByText("200 m").hasAttribute("dir")).toBe(false);
    expect(idle()).toBe("false");
  });

  it("holds only the words and figures as text, with no space from its template", async () => {
    await mountReadout();

    expect(readout().textContent).toBe(`200 m${POSITION}z 12.4, Zoom 12.4`);
    expect(screen.getByTestId("scale-bar-track").textContent).toBe("");
  });

  it("sizes the bar through CSS custom properties, and again when the scale changes", async () => {
    const element = await mountReadout();
    const track = () => screen.getByTestId("scale-bar-track");

    expect(track().style.getPropertyValue("--scale-ratio")).toBe("0.5");
    expect(track().style.getPropertyValue("--scale-max")).toBe(
      `${SCALE_BAR_MAX_WIDTH_PX}px`,
    );

    await set(element, {
      content: {
        ...CONTENT,
        scale: { label: "1 km", spokenLabel: "Scale: 1 kilometre", ratio: 0.8 },
      },
    });

    expect(track().style.getPropertyValue("--scale-ratio")).toBe("0.8");
  });

  it("draws no scale bar without a scale, and sizes one that arrives later", async () => {
    const element = await mountReadout({
      content: { ...CONTENT, scale: null },
    });
    expect(screen.queryByRole("img")).toBeNull();

    await set(element, { content: CONTENT });

    expect(idle()).toBe("false");
    expect(
      screen
        .getByTestId("scale-bar-track")
        .style.getPropertyValue("--scale-ratio"),
    ).toBe("0.5");
  });

  it("keeps the coordinates left to right, and reads and copies as one clean line", async () => {
    await mountReadout();
    const line = screen.getByText(POSITION).closest("p") as HTMLElement;
    const figure = screen.getByText(POSITION);

    expect(line.getAttribute("data-chrome")).toBe("cursor-coordinates");
    expect(figure.tagName).toBe("BDI");
    expect(figure.getAttribute("dir")).toBe("ltr");
    expect(figure.getAttribute("translate")).toBe("no");
    const drawn = screen.getByText("z 12.4");
    expect(drawn.tagName).toBe("BDI");
    expect(drawn.parentElement?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText(", Zoom 12.4").className).toBe(visuallyHidden);
    const spoken = line.cloneNode(true) as Element;
    for (const hidden of spoken.querySelectorAll('[aria-hidden="true"]')) {
      hidden.remove();
    }
    expect(spoken.textContent).toBe(`${POSITION}, Zoom 12.4`);
  });

  it("is not a live region, so a zoom change is not announced", async () => {
    await mountReadout();

    expect(
      screen.getByTestId("zoom-level").closest("[aria-live], [role=status]"),
    ).toBeNull();
  });

  it("leaves out the position, the zoom or the whole line as it is told", async () => {
    const element = await mountReadout({
      content: {
        ...CONTENT,
        coordinates: { position: POSITION, zoom: null },
      },
    });
    expect(screen.queryByTestId("zoom-level")).toBeNull();

    await set(element, {
      content: {
        ...CONTENT,
        coordinates: {
          position: null,
          zoom: { shown: "z 7", spoken: "Zoom 7" },
        },
      },
    });
    expect(screen.queryByText(POSITION)).toBeNull();
    expect(screen.getByTestId("zoom-level").closest("p")?.textContent).toBe(
      "z 7Zoom 7",
    );

    await set(element, { content: { ...CONTENT, coordinates: null } });
    expect(readout().querySelector("p")).toBeNull();
  });

  it.each([
    ["anything but the map", false, 1],
    ["the map", true, 0],
  ])(
    "reports the cursor as gone when the pointer leaves for %s",
    async (_name, toMap, calls) => {
      const onCursorLeave = vi.fn();
      await mountReadout({ onCursorLeave });
      const next = document.createElement("div");
      if (toMap) {
        next.setAttribute("data-map-host", "");
      }
      document.body.append(next);
      hosts.push(next);

      readout().dispatchEvent(
        new PointerEvent("pointerleave", { relatedTarget: next }),
      );

      expect(onCursorLeave).toHaveBeenCalledTimes(calls);
    },
  );
});

describe("the readout element's scale bar fading", () => {
  it("fades after the idle delay and comes back as it draws a new zoom", async () => {
    vi.useFakeTimers();
    const element = await mountReadout();
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS - 1);
    expect(idle()).toBe("false");
    vi.advanceTimersByTime(1);
    // Written as the timer fires, with no redraw to wait for.
    expect(idle()).toBe("true");

    await set(element, { zoom: 13 });

    expect(idle()).toBe("false");
  });

  it("never fades under reduced motion", async () => {
    vi.useFakeTimers();
    await mountReadout({ reducedMotion: true });

    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS * 3);

    expect(idle()).toBe("false");
  });

  it("never fades while the map has keyboard focus, and fades again after it", async () => {
    vi.useFakeTimers();
    const host = mapHost();
    await mountReadout({ hostElement: host });

    focusIn(host);
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS * 3);
    expect(idle()).toBe("false");

    host.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS);
    expect(idle()).toBe("true");
  });

  it("forgets a map's focus when that map goes, and watches the one that replaces it", async () => {
    vi.useFakeTimers();
    const first = mapHost();
    const element = await mountReadout({ hostElement: first });
    focusIn(first);

    const second = mapHost();
    await set(element, { hostElement: second });
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS);
    expect(idle()).toBe("true");

    focusIn(first);
    expect(idle()).toBe("true");
    focusIn(second);
    expect(idle()).toBe("false");
  });

  it("forgets a map's focus when the map goes and none replaces it", async () => {
    vi.useFakeTimers();
    const host = mapHost();
    const element = await mountReadout({ hostElement: host });
    focusIn(host);
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS);
    expect(idle()).toBe("false");

    await set(element, { hostElement: null });
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS);

    expect(idle()).toBe("true");
  });

  it("starts nothing when it left before its first draw", async () => {
    vi.useFakeTimers();
    const element = document.createElement(tags.readout) as ReadoutElement;
    element.content = CONTENT;
    document.body.append(element);

    element.remove();
    await element.updateComplete;

    expect(vi.getTimerCount()).toBe(0);
  });

  it("lets go of its timer and the map when it leaves the page, and takes both up when it returns", async () => {
    vi.useFakeTimers();
    const host = mapHost();
    const removed = vi.spyOn(host, "removeEventListener");
    const element = await mountReadout({ hostElement: host });

    element.remove();

    expect(vi.getTimerCount()).toBe(0);
    expect(removed).toHaveBeenCalledWith("focusin", expect.any(Function));

    document.body.append(element);
    await element.updateComplete;
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS);
    expect(idle()).toBe("true");
  });
});
