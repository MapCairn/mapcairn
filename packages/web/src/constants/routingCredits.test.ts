// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  resolveText,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { PSEUDO_CATALOGUE } from "../testing/pseudoLocale";
import { ROUTING_CREDITS } from "./routingCredits";

const FIX_THE_MAP = "https://www.openstreetmap.org/fixthemap";
const english = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);

describe("ROUTING_CREDITS", () => {
  it("names OpenStreetMap and the service, and links to Fix the map", () => {
    expect(
      ROUTING_CREDITS.map((credit) => resolveText(english, credit.text)),
    ).toEqual([
      "© OpenStreetMap contributors",
      "Routing by Valhalla, run by FOSSGIS",
      "Fix the map",
    ]);
    expect(ROUTING_CREDITS.at(-1)?.url).toBe(FIX_THE_MAP);
  });

  it("takes the Fix the map text from the catalogue, so another language can change it", () => {
    expect(EN_GB_CATALOGUE["host.credits.fixTheMap"]).toBe("Fix the map");
    expect(PSEUDO_CATALOGUE["host.credits.fixTheMap"]).not.toBe(
      EN_GB_CATALOGUE["host.credits.fixTheMap"],
    );
    expect(ROUTING_CREDITS.at(-1)?.text).toBe("host.credits.fixTheMap");
  });
});
