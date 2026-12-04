// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLiveAnnouncer } from "./liveAnnouncer";
import { createLiveRegions } from "./liveRegions";

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

function setup() {
  vi.useFakeTimers();
  const live = createLiveAnnouncer();
  const parent = document.body.appendChild(document.createElement("div"));
  const regions = createLiveRegions(live, parent);
  return { live, parent, regions };
}

describe("the live regions of an announcer", () => {
  it("draws a polite status region and an assertive alert region at the end of the parent", () => {
    const { parent, regions } = setup();

    expect([...parent.children]).toEqual([regions.polite, regions.assertive]);
    expect(regions.polite.getAttribute("role")).toBe("status");
    expect(regions.polite.getAttribute("aria-live")).toBe("polite");
    expect(regions.assertive.getAttribute("role")).toBe("alert");
    expect(regions.assertive.getAttribute("aria-live")).toBe("assertive");
    expect(regions.polite.getAttribute("aria-atomic")).toBe("true");
    expect(regions.polite.dataset.testid).toBe("live-region-polite");
    expect(regions.assertive.dataset.testid).toBe("live-region-assertive");
  });

  it("shows what the announcer says in the region of its priority", () => {
    const { live, regions } = setup();

    live.announce("Zoom 8", { priority: "polite" });
    vi.runAllTimers();
    live.announce("Failed", { priority: "assertive" });
    vi.runAllTimers();

    expect(regions.polite.textContent).toBe("Zoom 8");
    expect(regions.assertive.textContent).toBe("Failed");
  });

  it("writes only the region whose text changed, so the other is not read again", () => {
    const { live, regions } = setup();
    live.announce("Zoom 8", { priority: "polite" });
    vi.runAllTimers();
    const text = regions.polite.firstChild;

    live.announce("Failed", { priority: "assertive" });
    vi.runAllTimers();

    expect(regions.polite.firstChild).toBe(text);
  });

  it("takes the regions out and stops following the announcer when it is destroyed", () => {
    const { live, parent, regions } = setup();

    regions.destroy();
    live.announce("Late", { priority: "polite" });
    vi.runAllTimers();

    expect(parent.childElementCount).toBe(0);
    expect(regions.polite.textContent).toBe("");
  });
});
