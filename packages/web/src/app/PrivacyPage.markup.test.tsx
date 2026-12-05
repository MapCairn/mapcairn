// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { privacyPageDom } from "../testing/privacyPageDom";

/** The rendered markup with the build's class names removed, so only text, elements and attributes remain. */
function markup(container: HTMLElement): string {
  return container.innerHTML
    .replace(/ class="[^"]*"/g, "")
    .replace(/></g, ">\n<");
}

describe("PrivacyPage English markup", () => {
  it("renders the same text, headings, lists and links as before the text moved into the catalogue and the page moved to the Worker", async () => {
    await expect(markup(await privacyPageDom())).toMatchFileSnapshot(
      "./PrivacyPage.english.snap.html",
    );
  });
});
