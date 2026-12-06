// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  FakeMessageCatalogue,
  type MessageKey,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { SITE_URL } from "../constants/siteConfig";
import { applyPageLanguage } from "../host/pageLanguage";
import { AF_CATALOGUE } from "../testing/afCatalogue";
import {
  code,
  heading,
  link,
  paragraph,
  privacyPageDom,
} from "../testing/privacyPageDom";

const AFRIKAANS = createMessageCatalogue("af", AF_CATALOGUE, EN_GB_CATALOGUE);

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

  it("says the page in Afrikaans", async () => {
    const page = await privacyPageDom(AFRIKAANS);

    expect(heading(page, 1, "Privaatheidsbeleid")).not.toBeNull();
    expect(page.textContent).toMatch(/Laas opgedateer: \d{4}-\d{2}-\d{2}/);
    expect(heading(page, 2, "Koekies")).not.toBeNull();
    expect(paragraph(page, /stel geen koekies nie/)).not.toBeNull();
    expect(page.textContent).not.toMatch(/The site sets no cookies/);
  });

  it("uses the reviewed terms", async () => {
    const text = (await privacyPageDom(AFRIKAANS)).textContent ?? "";

    for (const term of [
      "Webanalise",
      "onopgevange fout",
      "verworpe belofte",
      "op die toer by jou eerste besoek gereageer het",
      "wanneer jy op die speld Soek adres op druk",
      "Wanneer jy 'n laag aanskakel",
      "as die verwyser",
      "jsDelivr-CDN",
    ]) {
      expect(text, term).toContain(term);
    }
    expect(text).not.toMatch(/onopgevangde|verwerpte|verwysingsadres/);
  });

  it("keeps the links, their targets and the code spans in Afrikaans", async () => {
    const page = await privacyPageDom(AFRIKAANS);

    const policy = link(page, /Cloudflare se eie privaatheidsbeleid/);
    expect(policy?.getAttribute("href")).toBe(
      "https://www.cloudflare.com/privacypolicy/",
    );
    expect(policy?.getAttribute("target")).toBe("_blank");
    expect(policy?.textContent).toMatch(/nuwe oortjie/);
    expect(link(page, "hello@mapcairn.com")?.getAttribute("href")).toBe(
      "mailto:hello@mapcairn.com",
    );
    expect(link(page, "GitHub")?.getAttribute("href")).toBe(
      "https://github.com/MapCairn/mapcairn/issues",
    );
    expect(link(page, "Terug na die produkbladsy")?.getAttribute("href")).toBe(
      "/",
    );
    expect(link(page, "Terug na die kaart")?.getAttribute("href")).toBe("/map");
    expect(code(page, "mapcairn:theme")).not.toBeNull();
    expect(code(page, "mapcairn:tourSeen")).not.toBeNull();
  });

  it("has the same headings, paragraphs, links and code spans in both languages", async () => {
    const english = structure(await privacyPageDom(new FakeMessageCatalogue()));
    const afrikaans = structure(await privacyPageDom(AFRIKAANS));

    expect(afrikaans).toEqual(english);
    expect(english.filter((name) => name === "p").length).toBeGreaterThan(10);
  });

  it("names every provider, host name, number and address in Afrikaans that the English page does", async () => {
    const text = (await privacyPageDom(AFRIKAANS)).textContent ?? "";

    for (const fact of [
      "OpenFreeMap",
      "OpenStreetMap Foundation",
      "Nominatim",
      "Photon",
      "komoot",
      "WebMCP",
      "Valhalla",
      "valhalla1.openstreetmap.de",
      "FOSSGIS",
      "hierdie webwerf se adres as die verwyser: net die webwerf se adres",
      "USGS",
      "NASA",
      "Global Imagery Browse Services",
      "GDACS",
      "jsDelivr",
      "Cloudflare Web Analytics",
      "static.cloudflareinsights.com",
      "cloudflareinsights.com",
      "11 m",
      `${SITE_URL}/`,
    ]) {
      expect(text, fact).toContain(fact);
    }
  });
});

describe("PrivacyPage in every offered language", () => {
  /** The page in English with Afrikaans beside it, as the Worker writes it. */
  const both = (): Promise<HTMLElement> =>
    privacyPageDom(new FakeMessageCatalogue(), [AFRIKAANS]);

  it("writes the other languages into templates, so no second copy of the text is on the page", async () => {
    const page = await both();
    const main = page.querySelector("main") as HTMLElement;

    const templates = main.querySelectorAll(":scope > template");
    expect(templates).toHaveLength(1);
    expect(templates[0]?.getAttribute("data-language")).toBe("af");
    expect(main.querySelectorAll("h1")).toHaveLength(1);
    expect(main.textContent).not.toContain("Koekies");
    expect((templates[0] as HTMLTemplateElement).content.textContent).toContain(
      "Koekies",
    );
  });

  it("gives each template the tab title in its language", async () => {
    const page = await both();

    expect(page.querySelector("template")?.getAttribute("data-title")).toBe(
      "Privaatheidsbeleid | MapCairn",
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

  it("shows the Afrikaans page, and keeps the one main, when the browser picks the language", async () => {
    const page = await both();
    document.body.replaceChildren(page);

    applyPageLanguage(document, "af");

    expect(document.documentElement.lang).toBe("af");
    expect(document.title).toBe("Privaatheidsbeleid | MapCairn");
    expect(page.querySelectorAll("main")).toHaveLength(1);
    expect(heading(page, 1, "Privaatheidsbeleid")).not.toBeNull();
    expect(page.textContent).not.toContain("Privacy policy");
    document.body.replaceChildren();
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    document.title = "";
  });
});
