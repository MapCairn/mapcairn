// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A page with Afrikaans content in a template, as the server writes it. */
function writePage(): void {
  document.documentElement.lang = "en-GB";
  document.title = "Privacy policy";
  document.body.innerHTML = `<main>English<template data-language="af" data-title="Privaatheidsbeleid">Afrikaans</template></main>`;
}

beforeEach(() => {
  vi.resetModules();
  writePage();
  localStorage.clear();
});

afterEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
});

describe.each(["./privacy", "./error"])("the %s entry", (entry) => {
  it("shows the page in the language the device wants when it loads", async () => {
    localStorage.setItem("mapcairn:language", JSON.stringify("af"));

    await import(/* @vite-ignore */ entry);

    expect(document.documentElement.lang).toBe("af");
    expect(document.title).toBe("Privaatheidsbeleid");
    expect(document.querySelector("main")?.textContent).toBe("Afrikaans");
  });

  it("leaves the English page as written for an English device", async () => {
    await import(/* @vite-ignore */ entry);

    expect(document.documentElement.lang).toBe("en-GB");
    expect(document.querySelector("main")?.textContent).toContain("English");
  });
});
