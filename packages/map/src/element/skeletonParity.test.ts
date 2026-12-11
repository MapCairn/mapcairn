// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FakeMessageCatalogue,
  type LocationProvider,
  type RoutingProvider,
  type SearchProvider,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chromeSkeletonCopy, chromeSkeletonHtml } from "../chrome";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import type { MapTool } from "./tools";

/**
 * The skeleton a server draws and the chrome that replaces it must show the
 * same buttons for the same `tools` list, or the controls move when the map
 * mounts.
 */
afterEach(destroyMounted);

const COPY = chromeSkeletonCopy(new FakeMessageCatalogue());

const PROVIDERS = {
  search: {
    search: vi.fn(() => Promise.resolve([])),
    reverse: vi.fn(() => Promise.resolve(null)),
  } as unknown as SearchProvider,
  routing: { route: vi.fn() } as unknown as RoutingProvider,
  location: {
    locate: vi.fn(),
    watch: vi.fn(() => () => {}),
  } as unknown as LocationProvider,
};

/** The names of the buttons inside a part, in order: the `aria-label`, or the label shown. */
function namesIn(part: Element | null): string[] {
  return [...(part?.querySelectorAll("button") ?? [])].map(
    (found) =>
      found.getAttribute("aria-label") ?? found.textContent?.trim() ?? "",
  );
}

/** What a skeleton shows of the tools: the pill, the bar and the end stack's controls. */
function skeletonButtons(tools: readonly MapTool[]) {
  const host = document.createElement("div");
  host.innerHTML = chromeSkeletonHtml({ copy: COPY, tools });
  const part = (name: string) =>
    host.querySelector(`[data-skeleton="${name}"]`);
  return {
    pill: namesIn(part("search")),
    bar: namesIn(part("bar")),
    controls: namesIn(part("controls")),
  };
}

/** What the mounted map shows of the same tools, once its chrome has drawn. */
async function mountedButtons(tools: readonly MapTool[]) {
  const element = container();
  await drawn(mountOn(element, harness(), { tools, services: PROVIDERS }));
  await vi.waitFor(() =>
    expect(element.querySelector('[data-testid="map-chrome"]')).not.toBeNull(),
  );
  return {
    pill: namesIn(element.querySelector('[role="search"]')),
    bar: namesIn(element.querySelector('[data-testid="tool-bar"]')),
    controls: namesIn(
      element.querySelector('[data-chrome="end-stack-controls"]'),
    ),
  };
}

const LISTS: readonly (readonly MapTool[])[] = [
  [],
  ["search"],
  ["layers", "settings"],
  ["draw"],
  ["settings", "directions", "layers", "draw"],
  ["locate", "search", "layers", "settings"],
  ["search", "commands"],
  ["search", "commands", "draw"],
  ["commands"],
  ["commands", "settings"],
  ["search", "layers", "directions", "draw", "locate", "settings", "commands"],
];

describe("the skeleton and the mounted chrome", () => {
  it.each(LISTS)("list the same buttons for %j", async (...tools) => {
    const skeleton = skeletonButtons(tools);
    const mounted = await mountedButtons(tools);
    expect(mounted).toEqual(skeleton);
  });
});
