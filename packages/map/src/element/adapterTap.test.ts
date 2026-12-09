// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  DEFAULT_FAKE_VIEW,
  FAKE_RASTER_BASEMAP,
  FakeMapAdapter,
  FakeMapHost,
  type MapMountOptions,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { createAdapterTap } from "./adapterTap";

const OPTIONS: MapMountOptions = {
  view: DEFAULT_FAKE_VIEW,
  basemap: FAKE_RASTER_BASEMAP,
  reducedMotion: false,
};

describe("the adapter tap", () => {
  it("tells a listener about each adapter once it has mounted, and not before", async () => {
    const tap = createAdapterTap(DEFAULT_FAKE_VIEW);
    const heard = vi.fn();
    tap.onMounted(heard);
    const first = new FakeMapAdapter();
    const wrapped = tap.wrap(() => first)();
    expect(heard).not.toHaveBeenCalled();
    await wrapped.mount(new FakeMapHost(), OPTIONS);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalledWith(first);
    expect(tap.mountedAdapter()).toBe(first);

    const second = new FakeMapAdapter();
    await tap
      .wrap(() => second)()
      .mount(new FakeMapHost(), OPTIONS);
    expect(heard).toHaveBeenCalledTimes(2);
    expect(heard).toHaveBeenLastCalledWith(second);
  });

  it("tells a listener nothing for a mount that failed", async () => {
    const tap = createAdapterTap(DEFAULT_FAKE_VIEW);
    const heard = vi.fn();
    tap.onMounted(heard);
    const failing = new FakeMapAdapter({ failMount: "load-failed" });
    await expect(
      tap
        .wrap(() => failing)()
        .mount(new FakeMapHost(), OPTIONS),
    ).rejects.toBeDefined();
    expect(heard).not.toHaveBeenCalled();
  });

  it("stops telling a listener once it has been removed", async () => {
    const tap = createAdapterTap(DEFAULT_FAKE_VIEW);
    const heard = vi.fn();
    const stop = tap.onMounted(heard);
    stop();
    await tap
      .wrap(() => new FakeMapAdapter())()
      .mount(new FakeMapHost(), OPTIONS);
    expect(heard).not.toHaveBeenCalled();
  });
});
