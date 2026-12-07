// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { nothing, render } from "lit";
import { html as staticHtml } from "lit/static-html.js";
import { describe, expect, it } from "vitest";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import type { HeadingLevel } from "./headingLevel";
import {
  headingTag,
  sectionTemplate,
  subheadingTemplate,
} from "./sectionTemplate";

const LEVELS: readonly HeadingLevel[] = [2, 3, 4, 5, 6];

function draw(template: Parameters<typeof render>[0]): HTMLElement {
  const host = document.createElement("div");
  render(template, host);
  return host;
}

describe("headingTag", () => {
  it.each(LEVELS)("is the h%i tag, bound in a static template", (level) => {
    const tag = headingTag(level);
    const host = draw(staticHtml`<${tag}>Title</${tag}>`);

    expect(host.firstElementChild?.localName).toBe(`h${level}`);
  });

  it.each(LEVELS)(
    "is the tag sectionTemplate and subheadingTemplate draw at level %i",
    (level) => {
      const section = draw(
        sectionTemplate({
          headingId: "h",
          level,
          title: "T",
          testId: "t",
          content: subheadingTemplate(level, "Sub"),
        }),
      );

      expect(section.querySelector("[id='h']")?.localName).toBe(`h${level}`);
      expect(section.querySelectorAll(`h${level}`)).toHaveLength(2);
    },
  );
});

describe("sectionTemplate", () => {
  function pin(level: HeadingLevel = 3) {
    return draw(
      sectionTemplate({
        headingId: "pin-heading",
        level,
        title: "Pin",
        testId: "pin",
        content: subheadingTemplate(6, "Body"),
      }),
    );
  }

  it("draws a section named by its heading, with its content inside and the test id on it", () => {
    const section = pin().querySelector("section") as HTMLElement;
    const heading = section.querySelector("h3") as HTMLElement;

    expect(section.getAttribute("aria-labelledby")).toBe(heading.id);
    expect(heading.textContent).toBe("Pin");
    expect(section.textContent).toContain("Body");
    expect(section.dataset.testid).toBe("pin");
  });

  it("makes the heading focusable from script but not from the keyboard", () => {
    expect(pin().querySelector("h3")?.getAttribute("tabindex")).toBe("-1");
  });
});

describe("sectionTemplate with the heading hidden", () => {
  const heading = (hideHeading?: boolean) =>
    draw(
      sectionTemplate({
        headingId: "h",
        level: 2,
        title: "Settings",
        testId: "t",
        content: nothing,
        hideHeading,
      }),
    ).querySelector("h2") as HTMLElement;

  it("keeps the heading for a screen reader and the section's name, but draws it hidden", () => {
    const hidden = heading(true);
    const shown = heading();

    expect(hidden.textContent).toBe("Settings");
    expect(hidden.className).toContain(visuallyHidden);
    expect(shown.className).not.toContain(visuallyHidden);
  });

  it("stays focusable from script", () => {
    expect(heading(true).getAttribute("tabindex")).toBe("-1");
  });
});

describe("sectionTemplate while busy", () => {
  const region = (busy?: boolean) =>
    draw(
      sectionTemplate({
        headingId: "h",
        level: 3,
        title: "T",
        testId: "t",
        content: nothing,
        busy,
      }),
    ).firstElementChild;

  it("marks the section busy", () => {
    expect(region(true)?.getAttribute("aria-busy")).toBe("true");
  });

  it.each([false, undefined])(
    "has no aria-busy when busy is %s, not a false one",
    (busy) => {
      expect(region(busy)?.hasAttribute("aria-busy")).toBe(false);
    },
  );
});
