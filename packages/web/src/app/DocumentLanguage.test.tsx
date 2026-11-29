// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createLanguageCatalogue, FakeMessageCatalogue } from "@mapcairn/core";
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  DocumentLanguage,
  type DocumentLanguageProps,
} from "./DocumentLanguage";

const LOAD = (tag: string) => new FakeMessageCatalogue({ language: tag });

const OFFERED = createLanguageCatalogue(
  [
    { tag: "en-GB", label: "English" },
    { tag: "af", label: "Afrikaans" },
    { tag: "ar", label: "Arabic" },
    { tag: "he", label: "Hebrew", direction: "ltr" },
  ],
  "en-GB",
  LOAD,
);

const BASE: DocumentLanguageProps = {
  language: "en-GB",
  languages: OFFERED,
  choice: null,
  browserLanguages: ["en-GB"],
  failed: null,
};

describe("DocumentLanguage", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
  });

  it("sets lang and dir to the language in use", () => {
    render(<DocumentLanguage {...BASE} />);
    expect(document.documentElement.lang).toBe("en-GB");
    expect(document.documentElement.dir).toBe("ltr");
  });

  it("follows the language when it changes, right to left where the language reads so", () => {
    const { rerender } = render(<DocumentLanguage {...BASE} />);
    rerender(<DocumentLanguage {...BASE} language="ar" choice="ar" />);
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("takes the direction the host gives a language over the one the language implies", () => {
    document.documentElement.dir = "rtl";
    render(<DocumentLanguage {...BASE} language="he" choice="he" />);
    expect(document.documentElement.lang).toBe("he");
    expect(document.documentElement.dir).toBe("ltr");
  });

  it("uses the language alone when the host offers none to choose between", () => {
    render(<DocumentLanguage {...BASE} languages={undefined} language="ar" />);
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("keeps the pre-paint language while the chosen one is still loading", () => {
    document.documentElement.lang = "ar";
    document.documentElement.dir = "rtl";
    render(<DocumentLanguage {...BASE} language="en-GB" choice="ar" />);
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("resolves the wanted language from the browser's when no choice is stored", () => {
    document.documentElement.lang = "af";
    render(
      <DocumentLanguage
        {...BASE}
        language="en-GB"
        browserLanguages={["af-ZA"]}
      />,
    );
    expect(document.documentElement.lang).toBe("af");
  });

  it("returns to the active language when the pre-paint language fails to load", () => {
    document.documentElement.lang = "ar";
    document.documentElement.dir = "rtl";
    render(
      <DocumentLanguage {...BASE} language="en-GB" choice="ar" failed="ar" />,
    );
    expect(document.documentElement.lang).toBe("en-GB");
    expect(document.documentElement.dir).toBe("ltr");
  });
});
