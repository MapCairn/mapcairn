// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, render } from "lit";
import { describe, expect, it } from "vitest";
import { isolateTemplate } from "./isolateTemplate";

describe("isolateTemplate", () => {
  it("wraps text in a bdi that takes its direction from its first strong letter", () => {
    const host = document.createElement("p");
    render(html`${isolateTemplate("Zürich")}`, host);

    const isolate = host.firstElementChild as HTMLElement;
    expect(isolate.localName).toBe("bdi");
    expect(isolate.textContent).toBe("Zürich");
    expect(isolate.attributes).toHaveLength(0);
  });

  it("writes the text as text, never as markup", () => {
    const host = document.createElement("p");
    render(html`${isolateTemplate("<b>bold</b>")}`, host);

    expect(host.querySelector("b")).toBeNull();
    expect(host.textContent).toBe("<b>bold</b>");
  });

  it("forces left to right for ASCII figures such as coordinates, and keeps them out of machine translation", () => {
    const host = document.createElement("p");
    render(
      html`${isolateTemplate("-26.20410, 28.04730", { figure: true })}`,
      host,
    );

    const isolate = host.firstElementChild as HTMLElement;
    expect(isolate.localName).toBe("bdi");
    expect(isolate.getAttribute("dir")).toBe("ltr");
    expect(isolate.getAttribute("translate")).toBe("no");
    expect(isolate.textContent).toBe("-26.20410, 28.04730");
  });

  it("leaves the direction to the letters when it is not a figure", () => {
    const host = document.createElement("p");
    render(html`${isolateTemplate("Pretoria", { figure: false })}`, host);

    expect(host.firstElementChild?.getAttribute("dir")).toBeNull();
    expect(host.firstElementChild?.getAttribute("translate")).toBeNull();
  });
});
