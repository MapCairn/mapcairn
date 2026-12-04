// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  DEFAULT_FAKE_VIEW,
  FakeMapAdapter,
  FakeMessageCatalogue,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { createReadoutPartProps } from "./readoutPartProps";
import type { MapReadoutProps } from "./readoutProps";

const inputs: MapReadoutProps = {
  messages: new FakeMessageCatalogue(),
  landmarkName: "Scale",
  adapter: null,
  view: DEFAULT_FAKE_VIEW,
  hostElement: null,
  reducedMotion: false,
  units: "metric",
  latlng: null,
  showZoom: false,
};

describe("a readout's part props", () => {
  it("hands over the view, the host and the preference as they are", () => {
    const onCursorLeave = () => {};

    const props = createReadoutPartProps()({ ...inputs, onCursorLeave });

    expect(props.view).toBe(inputs.view);
    expect(props.hostElement).toBeNull();
    expect(props.reducedMotion).toBe(false);
    expect(props.onCursorLeave).toBe(onCursorLeave);
  });

  it("has no scale without an adapter, and no zoom unless asked", () => {
    const { content } = createReadoutPartProps()(inputs);

    expect(content.scale).toBeNull();
    expect(content.coordinates).toBeNull();
  });

  it("has a scale from the adapter and the zoom when asked", () => {
    const { content } = createReadoutPartProps()({
      ...inputs,
      adapter: new FakeMapAdapter(),
      showZoom: true,
    });

    expect(content.scale).not.toBeNull();
    expect(content.coordinates?.zoom).not.toBeNull();
  });

  it("keeps the same content while nothing it says changed, so the readout does not draw again", () => {
    const partProps = createReadoutPartProps();

    const first = partProps(inputs).content;
    const second = partProps({ ...inputs }).content;

    expect(second).toBe(first);
    expect(partProps({ ...inputs, units: "imperial" }).content).not.toBe(first);
  });
});
