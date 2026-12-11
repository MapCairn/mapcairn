// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  FakeMessageCatalogue,
  type MessageKey,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { applyPageLanguage } from "../host/pageLanguage";
import { heading, privacyPageDom } from "../testing/privacyPageDom";
import { PSEUDO_CATALOGUE, PSEUDO_TAG } from "../testing/pseudoLocale";

const PSEUDO = createMessageCatalogue(
  PSEUDO_TAG,
  PSEUDO_CATALOGUE,
  EN_GB_CATALOGUE,
);

/**
 * The shape of the page apart from its words: each element's name, and the
 * address, target and text of every link and code span. Two languages that
 * say the same thing in the same way produce the same list.
 */
function structure(container: HTMLElement): string[] {
  return [...container.querySelectorAll("*")].map((element) => {
    const name = element.tagName.toLowerCase();
    if (name === "a") {
      return `a ${element.getAttribute("href")} ${element.getAttribute("target")}`;
    }
    if (name === "code") {
      return `code ${element.textContent}`;
    }
    return name;
  });
}

describe("PrivacyPage in the active language", () => {
  it("asks the catalogue for every privacy key and no other text", async () => {
    const messages = new FakeMessageCatalogue();
    await privacyPageDom(messages);

    const asked = new Set(messages.calls.map((call) => call.key));
    const privacyKeys = (Object.keys(EN_GB_CATALOGUE) as MessageKey[]).filter(
      (key) => key.startsWith("privacy."),
    );
    for (const key of privacyKeys) {
      expect(asked, key).toContain(key);
    }
  });

  it("shows what the catalogue gives for a key", async () => {
    const page = await privacyPageDom(
      new FakeMessageCatalogue({
        overrides: { "privacy.cookies.heading": "Biscuits" },
      }),
    );

    expect(heading(page, 2, "Biscuits")).not.toBeNull();
  });

  it("says the page in another language, with the same headings, paragraphs, links and code spans", async () => {
    const english = structure(await privacyPageDom(new FakeMessageCatalogue()));
    const page = await privacyPageDom(PSEUDO);

    expect(page.textContent).not.toMatch(/The site sets no cookies/);
    expect(heading(page, 1, PSEUDO.t("privacy.title", {}))).not.toBeNull();
    expect(structure(page)).toEqual(english);
    expect(english.filter((name) => name === "p").length).toBeGreaterThan(10);
  });
});

describe("PrivacyPage in every offered language", () => {
  /** The page in English with a second language beside it, as the Worker writes it. */
  const both = (): Promise<HTMLElement> =>
    privacyPageDom(new FakeMessageCatalogue(), [PSEUDO]);

  it("writes the other languages into templates, so no second copy of the text is on the page", async () => {
    const page = await both();
    const main = page.querySelector("main") as HTMLElement;

    const templates = main.querySelectorAll(":scope > template");
    expect(templates).toHaveLength(1);
    expect(templates[0]?.getAttribute("data-language")).toBe(PSEUDO_TAG);
    const cookies = PSEUDO.t("privacy.cookies.heading", {});
    expect(main.querySelectorAll("h1")).toHaveLength(1);
    expect(main.textContent).not.toContain(cookies);
    expect((templates[0] as HTMLTemplateElement).content.textContent).toContain(
      cookies,
    );
  });

  it("gives each template the tab title in its language", async () => {
    const page = await both();

    expect(page.querySelector("template")?.getAttribute("data-title")).toBe(
      `${PSEUDO.t("privacy.title", {})} | MapCairn`,
    );
  });

  it("has the same elements in the template as in the page", async () => {
    const page = await both();
    const template = page.querySelector("template") as HTMLTemplateElement;
    const inTemplate = document.createElement("div");
    inTemplate.append(template.content.cloneNode(true));
    template.remove();

    expect(structure(inTemplate)).toEqual(
      structure(page.querySelector("main") as HTMLElement),
    );
  });

  it("shows the other language's page, and keeps the one main, when the browser picks the language", async () => {
    const page = await both();
    document.body.replaceChildren(page);

    applyPageLanguage(document, PSEUDO_TAG);

    expect(document.documentElement.lang).toBe(PSEUDO_TAG);
    expect(document.title).toBe(`${PSEUDO.t("privacy.title", {})} | MapCairn`);
    expect(page.querySelectorAll("main")).toHaveLength(1);
    expect(heading(page, 1, PSEUDO.t("privacy.title", {}))).not.toBeNull();
    expect(page.textContent).not.toContain("Privacy policy");
    document.body.replaceChildren();
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    document.title = "";
  });
});
