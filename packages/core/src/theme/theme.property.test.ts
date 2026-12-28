// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { PROPERTY_PARAMETERS } from "../propertyTesting/propertyParameters";
import { parseThemeChoice } from "./theme";

const THEME_CHOICES = ["system", "light", "dark"];

describe("parseThemeChoice", () => {
  it("returns a theme choice for any stored value", async () => {
    await fc.assert(
      fc.property(fc.anything(), (stored) => {
        expect(THEME_CHOICES).toContain(parseThemeChoice(stored));
      }),
      PROPERTY_PARAMETERS,
    );
  });
});
