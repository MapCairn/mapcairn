// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
  FakeClipboard,
  FakeSearchProvider,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { basemapPart } from "../BasemapPicker/basemapPart";
import { exportPart } from "../ExportSection/exportPart";
import { helpPart } from "../HelpSection/helpPart";
import { pinPart } from "../PinSection/pinPart";
import { settingsPart } from "../SettingsSection/settingsPart";

describe("the parts of the sheet", () => {
  it("hand the basemap picker what it is told and what the services give", () => {
    const onChange = vi.fn();
    const clearUnavailable = vi.fn();
    const unavailable = new Set(["a"]);

    expect(
      basemapPart(
        { value: "b", onChange },
        {
          catalogue: BUILT_IN_BASEMAP_CATALOGUE,
          unavailable,
          clearUnavailable,
        },
      ),
    ).toEqual({
      catalogue: BUILT_IN_BASEMAP_CATALOGUE,
      value: "b",
      unavailable,
      onChange,
      clearUnavailable,
    });
  });

  it("hand the Pin section its pin, its drop and the services", () => {
    const dropPin = vi.fn();
    const services = {
      search: new FakeSearchProvider(),
      clipboard: new FakeClipboard(),
      canCopy: false,
      canLookUp: true,
    };

    expect(pinPart({ pin: undefined, dropPin }, services)).toEqual({
      pin: undefined,
      dropPin,
      ...services,
    });
  });

  it("hand the Save image section the map with the credits and the drawing", () => {
    expect(
      exportPart({ credits: "Credits", drawing: undefined }, { map: null }),
    ).toEqual({ map: null, credits: "Credits", drawing: undefined });
  });

  it("give Help the defaults of a full map and the device's pointer", () => {
    const startTour = vi.fn();

    expect(
      helpPart({ startTour, about: undefined }, { finePointer: false }),
    ).toEqual({
      finePointer: false,
      startTour,
      about: undefined,
      hasSearch: true,
      shortcuts: {},
    });
    expect(
      helpPart(
        { startTour, about: undefined, hasSearch: false },
        { finePointer: true },
      ).hasSearch,
    ).toBe(false);
  });

  it("give Settings the privacy page unless the host names another, or none", () => {
    const services = {
      theme: "system",
      setTheme: vi.fn(),
      settings: {},
      update: vi.fn(),
      persistent: true,
      finePointer: true,
      offered: [],
      languageLoad: undefined,
      direction: "ltr",
    } as unknown as Parameters<typeof settingsPart>[1];

    expect(settingsPart({ privacyNote: null }, services).privacyHref).toBe(
      "/privacy",
    );
    expect(
      settingsPart({ privacyHref: "", privacyNote: "Note" }, services),
    ).toMatchObject({ privacyHref: "", privacyNote: "Note", persistent: true });
  });
});
