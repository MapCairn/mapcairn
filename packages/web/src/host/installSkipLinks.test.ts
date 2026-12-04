// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installSkipLinks } from "./installSkipLinks";

let remove: () => void;

beforeEach(() => {
  document.body.innerHTML = `
    <a id="skip" href="#target" data-skip-link>Skip</a>
    <a id="plain" href="#target">Plain</a>
    <a id="orphan" href="#missing" data-skip-link>Skip nowhere</a>
    <main id="target" tabindex="-1"><button id="inner">x</button></main>`;
  remove = installSkipLinks(document);
});

afterEach(() => {
  remove();
  document.body.innerHTML = "";
});

/** Clicks an element and says whether the click was left alone (its default not prevented). */
function click(selector: string): boolean {
  const element = document.querySelector<HTMLElement>(selector);
  return (
    element?.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    ) ?? true
  );
}

describe("installSkipLinks", () => {
  it("moves focus to the target and keeps the browser from jumping", () => {
    const left = click("#skip");

    expect(left).toBe(false);
    expect(document.activeElement?.id).toBe("target");
  });

  it("leaves a link with no target on the page to the browser", () => {
    expect(click("#orphan")).toBe(true);
    expect(document.activeElement).toBe(document.body);
  });

  it("leaves an ordinary link alone", () => {
    expect(click("#plain")).toBe(true);
    expect(document.activeElement).toBe(document.body);
  });

  it("leaves a click inside the page alone, and one a listener has already handled", () => {
    expect(click("#inner")).toBe(true);
    const link = document.querySelector("#skip");
    link?.addEventListener("click", (event) => event.preventDefault(), {
      once: true,
    });
    click("#skip");
    expect(document.activeElement).toBe(document.body);
  });

  it("does nothing once removed", () => {
    remove();

    expect(click("#skip")).toBe(true);
  });
});
