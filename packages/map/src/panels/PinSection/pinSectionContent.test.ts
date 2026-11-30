// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  EN_GB_CATALOGUE,
  FakeMessageCatalogue,
  type LatLng,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import type { PinCardSnapshot } from "../../tools/PinCard/pinCardSession";
import { pinCardView, pinSectionContent } from "./pinSectionContent";

const POSITION: LatLng = { lat: -26.2041, lng: 28.0473 };

describe("pinSectionContent", () => {
  it("looks up every word by key, in the language of the catalogue", () => {
    const messages = new FakeMessageCatalogue({
      language: "af",
      overrides: {
        "panels.pin.title": "Speld",
        "panels.pin.drop": "Los speld",
        "panels.pin.note": "n Speld is op die kaart.",
        "tools.pin.heading": "Gelaatde speld",
        "tools.pin.lookUp": "Soek adres",
        "tools.tryAgain": "Probeer weer",
        "tools.pin.lookingUp": "Soek tans",
        "tools.pin.lookupFailed": "Kon nie soek nie",
        "tools.pin.lookupNote": "Stuur die posisie.",
        "tools.pin.noAddress": "Geen adres.",
        "tools.pin.copy": "Kopieer",
        "tools.pin.copied": "Gekopieer",
        "tools.pin.copyFailed": "Kon nie kopieer nie",
        "tools.pin.clear": "Vee speld uit",
      },
    });

    expect(pinSectionContent(messages)).toEqual({
      title: "Speld",
      drop: "Los speld",
      note: "n Speld is op die kaart.",
      card: {
        heading: "Gelaatde speld",
        lookUp: "Soek adres",
        tryAgain: "Probeer weer",
        lookingUp: "Soek tans",
        lookupFailed: "Kon nie soek nie",
        lookupNote: "Stuur die posisie.",
        noAddress: "Geen adres.",
        copy: "Kopieer",
        copied: "Gekopieer",
        copyFailed: "Kon nie kopieer nie",
        clear: "Vee speld uit",
      },
    });
    expect(messages.calls.map((call) => call.key).sort()).toEqual(
      [
        "panels.pin.title",
        "panels.pin.drop",
        "panels.pin.note",
        "tools.pin.heading",
        "tools.pin.lookUp",
        "tools.tryAgain",
        "tools.pin.lookingUp",
        "tools.pin.lookupFailed",
        "tools.pin.lookupNote",
        "tools.pin.noAddress",
        "tools.pin.copy",
        "tools.pin.copied",
        "tools.pin.copyFailed",
        "tools.pin.clear",
      ].sort(),
    );
  });

  it("says the catalogue's note about the lookup, which names no provider, when the host gives none", () => {
    const { card } = pinSectionContent(new FakeMessageCatalogue());
    expect(card.lookupNote).toBe(EN_GB_CATALOGUE["tools.pin.lookupNote"]);
  });

  it("says the host's note instead, and keeps an empty one empty", () => {
    const messages = new FakeMessageCatalogue();
    expect(
      pinSectionContent(messages, "Sends it to Example.").card.lookupNote,
    ).toBe("Sends it to Example.");
    expect(pinSectionContent(messages, "").card.lookupNote).toBe("");
  });
});

describe("pinCardView", () => {
  const snapshot: PinCardSnapshot = {
    position: POSITION,
    address: { status: "found", text: "Here" },
    copy: "copied",
  };
  const ports = { canCopy: true, canLookUp: true };

  it("writes the coordinates as the card shows and copies them", () => {
    expect(pinCardView(snapshot, POSITION, ports).coordinates).toBe(
      "-26.20410, 28.04730",
    );
  });

  it("carries the answers for the pin they were made for", () => {
    expect(pinCardView(snapshot, { ...POSITION }, ports)).toEqual({
      coordinates: "-26.20410, 28.04730",
      address: { status: "found", text: "Here" },
      copy: "copied",
      canCopy: true,
      canLookUp: true,
    });
  });

  it("shows nothing looked up and nothing copied for another pin", () => {
    const view = pinCardView(snapshot, { lat: -33.9, lng: 18.4 }, ports);
    expect(view.address).toEqual({ status: "idle" });
    expect(view.copy).toBe("idle");
    expect(view.coordinates).toBe("-33.90000, 18.40000");
  });

  it("offers only what the ports can do", () => {
    const view = pinCardView(snapshot, POSITION, {
      canCopy: false,
      canLookUp: false,
    });
    expect(view.canCopy).toBe(false);
    expect(view.canLookUp).toBe(false);
  });
});
