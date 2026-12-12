// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { DefinitionText, HostText } from "@mapcairn/core";
import { hostMessage } from "../src/i18n/hostMessages";
import earthAtNight from "../src/layers/definitions/earth-at-night";
import { expect, test } from "./fixtures";
import { filledPattern } from "./support/language";
import { mockLayerProviders } from "./support/layers";

/*
 * A host-keyed definition read in a language with no entry for it. The
 * reference site's Earth at night layer writes its name and description as
 * `{ key, text }`; a language without an entry in `definitionTexts` shows the
 * source text, so the spec follows a copy edit and fails if the definition
 * goes back to a shipped key.
 */

/** The `{ key, text }` a definition field holds, or a failure when it holds a plain string or a shipped key. */
function hostTextOf(field: DefinitionText): HostText {
  if (typeof field === "string") {
    throw new Error(`Expected host text, found the string "${field}".`);
  }
  return field;
}

const NAME = hostTextOf(earthAtNight.name);
const DESCRIPTION = hostTextOf(earthAtNight.description as DefinitionText);

test.describe("a host key with no entry in the language", () => {
  test.use({ reducedMotion: "reduce", language: "ar" });

  test("shows its source text, and the switch and announcement use it", async ({
    page,
    mapPage,
    messages,
  }) => {
    await mockLayerProviders(page);
    await mapPage.goto();
    await mapPage.openMapOptions();
    const item = page.getByTestId(`layer-${earthAtNight.id}`);
    await expect(item).toContainText(NAME.text);
    await expect(item).toContainText(DESCRIPTION.text);
    const toggle = item.getByRole("switch", { name: NAME.text });
    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(toggle).toBeChecked();
    const opacity = hostMessage("layer.control.opacity");
    await mapPage.openLayerDetails(earthAtNight.id);
    await expect(item.getByRole("slider", { name: opacity })).toBeVisible();
    // A right-to-left sentence isolates the name, so match around the marks.
    const spoken = filledPattern(messages["announce.layerOn"], {
      name: NAME.text,
    });
    await expect
      .poll(async () => (await mapPage.announcements()).join("\n"))
      .toMatch(spoken);
  });
});
