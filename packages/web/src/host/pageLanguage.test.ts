// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it } from "vitest";
import { applyPageLanguage } from "./pageLanguage";

/** A page as the server sends it: English in the main element and Afrikaans in a template beside it. */
function renderPage(): HTMLElement {
  document.title = "Privacy policy | MapCairn";
  document.documentElement.lang = "en-GB";
  document.documentElement.dir = "ltr";
  document.body.innerHTML = `<main data-testid="page"><h1>Privacy policy</h1><p>English text</p><template data-language="af" data-title="Privaatheidsbeleid | MapCairn"><h1>Privaatheidsbeleid</h1><p>Afrikaanse teks</p><a href="/x">skakel</a></template></main>`;
  return document.querySelector("main") as HTMLElement;
}

afterEach(() => {
  document.body.replaceChildren();
  document.title = "";
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
});

describe("applyPageLanguage", () => {
  it("sets the document's language and direction", () => {
    renderPage();
    applyPageLanguage(document, "af");
    expect(document.documentElement.lang).toBe("af");
    expect(document.documentElement.dir).toBe("ltr");
  });

  it("puts the language's content where the English was, as the template's own elements", () => {
    const main = renderPage();
    applyPageLanguage(document, "af");
    expect([...main.children].map((child) => child.tagName)).toEqual([
      "H1",
      "P",
      "A",
      "TEMPLATE",
    ]);
    expect(main.querySelector("h1")?.textContent).toBe("Privaatheidsbeleid");
    expect(main.textContent).not.toContain("English text");
  });

  it("keeps the templates, so a second call changes nothing more", () => {
    const main = renderPage();
    applyPageLanguage(document, "af");
    const once = main.innerHTML;
    applyPageLanguage(document, "af");
    expect(main.innerHTML).toBe(once);
  });

  it("sets the tab title the template gives", () => {
    renderPage();
    applyPageLanguage(document, "af");
    expect(document.title).toBe("Privaatheidsbeleid | MapCairn");
  });

  it("leaves the title alone when the template names none", () => {
    renderPage();
    document.querySelector("template")?.removeAttribute("data-title");
    applyPageLanguage(document, "af");
    expect(document.title).toBe("Privacy policy | MapCairn");
  });

  it("leaves the page as the server wrote it for the language it is already in", () => {
    const main = renderPage();
    const before = main.innerHTML;
    applyPageLanguage(document, "en-GB");
    expect(main.innerHTML).toBe(before);
    expect(document.documentElement.lang).toBe("en-GB");
    expect(document.title).toBe("Privacy policy | MapCairn");
  });

  it("does not parse markup from the template as text: the elements are cloned, never written as HTML", () => {
    const main = renderPage();
    const template = main.querySelector("template") as HTMLTemplateElement;
    const link = template.content.querySelector("a") as HTMLAnchorElement;
    applyPageLanguage(document, "af");
    expect(main.querySelector("a")).not.toBe(link);
    expect(main.querySelector("a")?.getAttribute("href")).toBe("/x");
  });

  it("leaves a tag with no template to the language's attributes alone, even one that looks like a selector", () => {
    const main = renderPage();
    const before = main.innerHTML;
    applyPageLanguage(document, 'af"] , main [x="');
    expect(main.innerHTML).toBe(before);
  });

  it("sets a right-to-left direction for a language read that way", () => {
    renderPage();
    applyPageLanguage(document, "ar");
    expect(document.documentElement.dir).toBe("rtl");
  });
});
