// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { AFRIKAANS } from "../languages/af";

describe("the Afrikaans words of the command palette", () => {
  it("opens each surface with one pattern, in lower case after the verb", () => {
    expect([
      AFRIKAANS.messages["palette.open.layers"],
      AFRIKAANS.messages["palette.open.directions"],
      AFRIKAANS.messages["palette.open.settings"],
    ]).toEqual(["Maak lae oop", "Maak aanwysings oop", "Maak instellings oop"]);
  });

  it("names the Draw and Locate me commands", () => {
    expect(AFRIKAANS.messages["palette.open.draw"]).toBe("Begin teken");
    expect(AFRIKAANS.messages["chrome.endStack.locate"]).toBe("Vind my");
  });

  it("says that no command matches and that places can be searched", () => {
    expect(AFRIKAANS.messages["palette.onlySearch"]).toBe(
      "Geen opdragte pas nie. Jy kan na plekke soek.",
    );
  });

  it("gives the reason Turn off all layers does nothing", () => {
    expect(AFRIKAANS.messages["layers.turnOff.none"]).toBe(
      "Geen lae is aan nie.",
    );
  });
});
