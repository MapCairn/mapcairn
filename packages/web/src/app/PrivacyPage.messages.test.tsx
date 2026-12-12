// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createMessageCatalogue, EN_GB_CATALOGUE } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { applyPageLanguage } from "../host/pageLanguage";
import { HOST_MESSAGES } from "../i18n/hostMessages";
import { heading, privacyPageDom } from "../testing/privacyPageDom";
import { PSEUDO_CATALOGUE, PSEUDO_TAG } from "../testing/pseudoLocale";
import { LAST_UPDATED } from "./PrivacyPage";

const PSEUDO = createMessageCatalogue(
  PSEUDO_TAG,
  PSEUDO_CATALOGUE,
  EN_GB_CATALOGUE,
);

/** The `privacy.*` keys that name a section, with the heading each shows. */
const SECTION_HEADINGS = Object.entries(HOST_MESSAGES).filter(([key]) =>
  /^privacy\.[a-z]+\.heading$/.test(key),
);

describe("PrivacyPage words", () => {
  it("shows the host's own heading for every section", async () => {
    const page = await privacyPageDom();

    expect(SECTION_HEADINGS.length).toBeGreaterThan(5);
    for (const [key, text] of SECTION_HEADINGS) {
      expect(heading(page, 2, text), key).not.toBeNull();
    }
  });

  it("writes the title and the date from the host's messages", async () => {
    const page = await privacyPageDom();

    expect(heading(page, 1, HOST_MESSAGES["privacy.title"])).not.toBeNull();
    expect(page.textContent).toContain(`Last updated: ${LAST_UPDATED}`);
  });
});

describe("PrivacyPage beside another language", () => {
  const both = (): Promise<HTMLElement> => privacyPageDom(undefined, [PSEUDO]);

  it("writes the other language into a template with the host's English title", async () => {
    const page = await both();
    const main = page.querySelector("main") as HTMLElement;

    const templates = main.querySelectorAll(":scope > template");
    expect(templates).toHaveLength(1);
    expect(templates[0]?.getAttribute("data-language")).toBe(PSEUDO_TAG);
    expect(templates[0]?.getAttribute("data-title")).toBe(
      `${HOST_MESSAGES["privacy.title"]} | MapCairn`,
    );
    expect(main.querySelectorAll("h1")).toHaveLength(1);
  });

  it("keeps the one main when the browser picks the language", async () => {
    const page = await both();
    document.body.replaceChildren(page);

    applyPageLanguage(document, PSEUDO_TAG);

    expect(document.documentElement.lang).toBe(PSEUDO_TAG);
    expect(page.querySelectorAll("main")).toHaveLength(1);
    document.body.replaceChildren();
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    document.title = "";
  });
});
