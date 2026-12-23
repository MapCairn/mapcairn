// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/** The pin card of a mounted map: the coordinates, and what its services allow. */
import {
  type FakeClipboard,
  type FakeSearchProvider,
  formatLatLng,
  type Services,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  remember,
  testDefaults,
} from "./elementTestHarness";
import { mountMapCairnWith } from "./mount";

afterEach(destroyMounted);

/** The title of the sheet or side panel. */
const TITLE = '[data-testid="map-options-sheet"] h2';

function find(element: HTMLElement, selector: string): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(selector);
    expect(found, selector).not.toBeNull();
    return found as HTMLElement;
  });
}

/** A map with a pin dropped, over services that stand in for the named ports. */
async function withPin(
  standIns: readonly (keyof Services)[] = [],
  change: (built: Services) => Services = (built) => built,
) {
  const tools = harness();
  const kept: { services?: Services } = {};
  const defaults = {
    ...testDefaults({
      ...tools.dependencies,
      decorateServices: (built) => {
        kept.services = built;
        return change(built);
      },
    }),
    standIns: () => new Set(standIns),
  };
  const element = container();
  const handle = remember(
    mountMapCairnWith(element, { tools: ["layers"] }, defaults),
  );
  await drawn(handle);
  (await button(element, "Layers")).click();
  (await find(element, '[data-testid="drop-pin-button"]')).click();
  await find(element, '[data-testid="pin-card"]');
  const services = kept.services as Services;
  return {
    element,
    handle,
    clipboard: services.clipboard as FakeClipboard,
    search: services.search as FakeSearchProvider,
    center: tools.adapters[0]?.getView().center,
  };
}

describe("the pin card of a mounted map", () => {
  it("shows the coordinates of the pin under the panel's one title", async () => {
    const { element, center } = await withPin();
    const heading = await find(element, TITLE);
    expect(heading.textContent).toBe("Dropped pin");
    expect(element.querySelector("h3")?.closest("[hidden]")).not.toBeNull();
    expect(
      (await find(element, '[data-testid="pin-coordinates"]')).textContent,
    ).toContain(formatLatLng(center as NonNullable<typeof center>));
  });

  it("takes the focus on its heading when the pin is dropped, so the person hears what was dropped", async () => {
    const { element } = await withPin();
    const heading = await find(element, TITLE);
    await vi.waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it("copies the coordinates to the clipboard it was given", async () => {
    const { element, clipboard, center } = await withPin();
    (await find(element, '[data-testid="pin-copy"]')).click();
    await vi.waitFor(() =>
      expect(clipboard.written).toEqual([
        formatLatLng(center as NonNullable<typeof center>),
      ]),
    );
    expect(
      (await find(element, '[data-testid="pin-copy-feedback"]')).textContent,
    ).toContain("Copied");
  });

  it("offers no address lookup when the services have no search provider", async () => {
    const { element } = await withPin(
      [],
      ({ search: _search, ...rest }) => rest,
    );
    await find(element, '[data-testid="pin-coordinates"]');
    expect(element.querySelector('[data-testid="pin-lookup"]')).toBeNull();
  });

  it("looks the address up with the search provider it was given, only when asked", async () => {
    const { element, search } = await withPin();
    expect(search.reverseCalls).toHaveLength(0);
    search.setReverseResult({
      id: "a",
      label: "1 Main Street",
      center: { lat: 0, lng: 0 },
    });
    (await find(element, '[data-testid="pin-lookup"]')).click();
    expect(
      (await find(element, '[data-testid="pin-address"]')).textContent,
    ).toContain("1 Main Street");
    expect(search.reverseCalls).toHaveLength(1);
  });

  it("offers no Copy when the clipboard only stands in, and no lookup when the search does", async () => {
    const { element } = await withPin(["clipboard", "search"]);
    expect(element.querySelector('[data-testid="pin-copy"]')).toBeNull();
    expect(element.querySelector('[data-testid="pin-lookup"]')).toBeNull();
    expect(element.querySelector('[data-testid="pin-lookup-note"]')).toBeNull();
    expect(
      element.querySelector('[data-testid="pin-coordinates"]'),
    ).not.toBeNull();
    expect(element.querySelector('[data-testid="pin-clear"]')).not.toBeNull();
  });

  it("clears the pin, and the card goes with it", async () => {
    const { element } = await withPin();
    (await find(element, '[data-testid="pin-clear"]')).click();
    await vi.waitFor(() => {
      expect(element.querySelector('[data-testid="pin-card"]')).toBeNull();
      expect(element.querySelector('[data-testid="pin-marker"]')).toBeNull();
    });
  });
});
