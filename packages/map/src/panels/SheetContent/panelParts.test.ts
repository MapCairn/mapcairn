// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
  createFakeServices,
  FakeClipboard,
  FakeMapAdapter,
  FakeSearchProvider,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { basemapPart } from "../BasemapPicker/basemapPart";
import { exportPart } from "../ExportSection/exportPart";
import { helpPart } from "../HelpSection/helpPart";
import { pinPart } from "../PinSection/pinPart";
import {
  type SettingsPartServices,
  settingsPart,
} from "../SettingsSection/settingsPart";

describe("the parts of the sheet", () => {
  it("hand the basemap picker what it is told and what the services give, with the map shape", () => {
    const onChange = vi.fn();
    const clearUnavailable = vi.fn();
    const unavailable = new Set(["a"]);
    const setProjection = vi.fn();

    expect(
      basemapPart(
        { value: "b", onChange },
        {
          catalogue: BUILT_IN_BASEMAP_CATALOGUE,
          unavailable,
          clearUnavailable,
          projection: "globe",
          setProjection,
        },
      ),
    ).toStrictEqual({
      catalogue: BUILT_IN_BASEMAP_CATALOGUE,
      value: "b",
      unavailable,
      onChange,
      clearUnavailable,
      projection: "globe",
      setProjection,
    });
  });

  it("hand the Pin section its pin, its drop, the way to its card and the services", () => {
    const dropPin = vi.fn();
    const showPin = vi.fn();
    const services = {
      search: new FakeSearchProvider(),
      clipboard: new FakeClipboard(),
      canCopy: false,
      canLookUp: true,
    };

    const pin = {
      position: { lat: 1, lng: 2 },
      onClear: vi.fn(),
      lookupNote: "Lookup note",
    };

    expect(pinPart({ pin, dropPin, showPin }, services)).toStrictEqual({
      pin,
      dropPin,
      showPin,
      ...services,
    });
  });

  it("hand the Save image section the map with the credits and the drawing", () => {
    const drawing = { colour: "#123456", halo: "#ffffff", marks: [] };
    const map = new FakeMapAdapter();

    expect(exportPart({ credits: "Credits", drawing }, { map })).toStrictEqual({
      map,
      credits: "Credits",
      drawing,
    });
  });

  it("give Help the defaults of a full map and the device's pointer", () => {
    const startTour = vi.fn();
    const about = {
      heading: "About",
      text: "About text",
      link: { href: "https://example.org", label: "Example" },
    };

    expect(
      helpPart({ startTour, about }, { finePointer: false }),
    ).toStrictEqual({
      finePointer: false,
      startTour,
      about,
      hasSearch: true,
      shortcuts: {},
    });
    expect(
      helpPart({ startTour, about, hasSearch: false }, { finePointer: true })
        .hasSearch,
    ).toBe(false);
  });

  it("give Settings the privacy page unless the host names another, or none", () => {
    const fake = createFakeServices();
    const services: SettingsPartServices = {
      theme: "system",
      setTheme: vi.fn(),
      settings: fake.settings.get(),
      update: vi.fn(),
      persistent: true,
      finePointer: true,
      offered: [],
      automatic: "en-GB",
      direction: "ltr",
    };

    expect(settingsPart({ privacyNote: null }, services).privacyHref).toBe(
      "/privacy",
    );
    expect(
      settingsPart({ privacyHref: "", privacyNote: "Note" }, services),
    ).toMatchObject({ privacyHref: "", privacyNote: "Note", persistent: true });
  });
});
