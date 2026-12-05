// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import {
  setAttributeIfChanged,
  setClassNameIfChanged,
  setTextIfChanged,
} from "./writeIfChanged";

describe("setAttributeIfChanged", () => {
  it("writes a value the element does not hold", () => {
    const element = document.createElement("div");
    setAttributeIfChanged(element, "data-state", "on");
    expect(element.getAttribute("data-state")).toBe("on");
  });

  it("leaves an attribute that already holds the value alone", () => {
    const element = document.createElement("div");
    element.setAttribute("data-state", "on");
    const write = vi.spyOn(element, "setAttribute");
    setAttributeIfChanged(element, "data-state", "on");
    expect(write).not.toHaveBeenCalled();
  });

  it("replaces a different value", () => {
    const element = document.createElement("div");
    element.setAttribute("data-state", "on");
    setAttributeIfChanged(element, "data-state", "off");
    expect(element.getAttribute("data-state")).toBe("off");
  });
});

describe("setClassNameIfChanged", () => {
  it("sets the class and does not write the same class again", () => {
    const element = document.createElement("div");
    setClassNameIfChanged(element, "a b");
    expect(element.className).toBe("a b");
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((list) => records.push(...list));
    observer.observe(element, { attributes: true });
    setClassNameIfChanged(element, "a b");
    expect(observer.takeRecords()).toEqual([]);
    setClassNameIfChanged(element, "a");
    expect(element.className).toBe("a");
    expect(observer.takeRecords()).toHaveLength(1);
  });
});

describe("setTextIfChanged", () => {
  it("does not replace the text node of an element that already reads the text", () => {
    const element = document.createElement("p");
    setTextIfChanged(element, "Use the arrow keys");
    const text = element.firstChild;
    setTextIfChanged(element, "Use the arrow keys");
    expect(element.firstChild).toBe(text);
    setTextIfChanged(element, "Use the plus key");
    expect(element.textContent).toBe("Use the plus key");
  });
});
