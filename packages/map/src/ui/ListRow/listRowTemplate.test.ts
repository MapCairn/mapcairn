// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { check, listRow, row, secondary } from "./ListRow.css";
import { listRowTemplate } from "./listRowTemplate";

const lists: HTMLUListElement[] = [];

/** Draws rows into a `ul` on the page, as the element that uses them does. */
function drawList(...rows: ReturnType<typeof listRowTemplate>[]) {
  const list = document.createElement("ul");
  document.body.append(list);
  lists.push(list);
  render(html`${rows}`, list);
  return list;
}

describe("listRowTemplate", () => {
  afterEach(() => {
    for (const list of lists.splice(0)) {
      list.remove();
    }
  });

  it("is a list item holding one full-width button, so the whole row is the target", () => {
    const list = drawList(
      listRowTemplate({ label: "Positron", onClick: vi.fn() }),
    );

    const item = list.firstElementChild as HTMLElement;
    expect(item.localName).toBe("li");
    expect(item.className).toBe(listRow);
    expect(item.children).toHaveLength(1);
    const button = item.firstElementChild as HTMLButtonElement;
    expect(button.localName).toBe("button");
    expect(button.type).toBe("button");
    expect(button.className).toBe(row({ selected: false }));
    expect(button.textContent).toBe("Positron");
  });

  it("holds no white space around the label and the measures, so the row reads as them alone", () => {
    const list = drawList(
      listRowTemplate({
        label: "Polygon 1",
        secondary: "18.1 ha",
        onClick: vi.fn(),
      }),
    );

    expect(list.firstElementChild?.textContent).toBe("Polygon 118.1 ha");
  });

  it("puts the secondary line under the label, and none when there is no text", () => {
    const list = drawList(
      listRowTemplate({
        label: "Liberty",
        secondary: "Vector",
        onClick: vi.fn(),
      }),
      listRowTemplate({ label: "Plain", secondary: "", onClick: vi.fn() }),
    );

    const [first, second] = Array.from(list.children);
    expect(first?.querySelector(`.${secondary}`)?.textContent).toBe("Vector");
    expect(second?.querySelector(`.${secondary}`)).toBeNull();
  });

  it("calls onClick for each press", () => {
    const onClick = vi.fn();
    const list = drawList(listRowTemplate({ label: "One", onClick }));

    list.querySelector("button")?.click();
    list.querySelector("button")?.click();

    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("marks the current choice with aria-current and a check, and does not otherwise", () => {
    const list = drawList(
      listRowTemplate({ label: "Dark", selected: true, onClick: vi.fn() }),
      listRowTemplate({ label: "Light", onClick: vi.fn() }),
    );

    const [current, other] = Array.from(list.querySelectorAll("button"));
    expect(current?.getAttribute("aria-current")).toBe("true");
    expect(current?.className).toBe(row({ selected: true }));
    expect(current?.querySelector(`svg.${check}`)).not.toBeNull();
    expect(other?.hasAttribute("aria-current")).toBe(false);
    expect(other?.querySelector("svg")).toBeNull();
  });

  it("carries the test id on the list item", () => {
    const list = drawList(
      listRowTemplate({ label: "A", testId: "shapes-row", onClick: vi.fn() }),
      listRowTemplate({ label: "B", onClick: vi.fn() }),
    );

    const [first, second] = Array.from(list.children);
    expect(first?.getAttribute("data-testid")).toBe("shapes-row");
    expect(second?.hasAttribute("data-testid")).toBe(false);
  });
});
