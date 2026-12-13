// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../elementTestUtils";
import { definePrivateElements } from "../lit/elements";
import type { LayerOrderElement } from "./LayerOrderElement";
import type { LayerOrderView, OrderRow } from "./layerOrderView";

const tags = definePrivateElements();

function row(id: string, name: string, first: boolean, last: boolean) {
  return {
    id,
    name,
    up: { label: `Move ${name} up`, disabled: first },
    down: { label: `Move ${name} down`, disabled: last },
  } satisfies OrderRow;
}

const ROWS = [
  row("a", "Alpha", true, false),
  row("b", "Beta", false, false),
  row("c", "Gamma", false, true),
];
const VIEW: LayerOrderView = { title: "Order on the map", rows: ROWS };
const SWAPPED: LayerOrderView = {
  title: "Order on the map",
  rows: [
    row("b", "Beta", true, false),
    row("a", "Alpha", false, false),
    row("c", "Gamma", false, true),
  ],
};

async function mountOrder(view: LayerOrderView | null = VIEW) {
  const element = document.createElement(tags.layerOrder) as LayerOrderElement;
  const move = vi.fn();
  element.view = view;
  element.level = 3;
  element.move = move;
  await mountElement(element);
  return { element, move };
}

const button = (name: string) => screen.getByRole("button", { name });

afterEach(() => {
  vi.restoreAllMocks();
  unmountElements();
});

describe("the private layer order element", () => {
  it("draws nothing without a view, and draws in the light DOM", async () => {
    const { element } = await mountOrder(null);
    expect(element.shadowRoot).toBeNull();
    expect(element.querySelector("*")).toBeNull();
  });

  it("is a heading at the level it is given and a list of the layers, top first, each with its two buttons", async () => {
    await mountOrder();

    expect(
      screen.getByRole("heading", { name: "Order on the map", level: 3 }),
    ).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      "Alpha",
      "Beta",
      "Gamma",
    ]);
    expect(
      within(items[1] as HTMLElement)
        .getAllByRole("button")
        .map((each) => each.getAttribute("aria-label")),
    ).toEqual(["Move Beta up", "Move Beta down"]);
  });

  it("calls move with the layer's id and the way, for each press", async () => {
    const { move } = await mountOrder();

    button("Move Beta up").click();
    button("Move Gamma up").click();
    button("Move Alpha down").click();

    expect(move.mock.calls).toEqual([
      ["b", "up"],
      ["c", "up"],
      ["a", "down"],
    ]);
  });

  it("leaves a button at an end focusable with aria-disabled, and a press does nothing", async () => {
    const { move } = await mountOrder();
    const top = button("Move Alpha up");
    const bottom = button("Move Gamma down");

    expect(top).toHaveAttribute("aria-disabled", "true");
    expect(bottom).toHaveAttribute("aria-disabled", "true");
    expect(top).not.toBeDisabled();
    top.focus();
    top.click();
    bottom.click();

    expect(top).toHaveFocus();
    expect(move).not.toHaveBeenCalled();
  });

  it("keeps the focus on the button that was pressed when its row moves, though the browser blurs a node that moves", async () => {
    const { element } = await mountOrder();
    const insert = Node.prototype.insertBefore;
    vi.spyOn(Node.prototype, "insertBefore").mockImplementation(function (
      this: Node,
      node: Node,
      before: Node | null,
    ) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && node.contains(active)) {
        active.blur();
      }
      return insert.call(this, node, before) as never;
    } as never);
    const pressed = button("Move Alpha down");
    pressed.focus();

    element.view = SWAPPED;
    await element.updateComplete;

    expect(button("Move Alpha down")).toBe(pressed);
    expect(pressed).toHaveFocus();
  });

  it("leaves the focus where a person moved it", async () => {
    const { element } = await mountOrder();
    button("Move Beta up").focus();
    const elsewhere = document.createElement("button");
    document.body.append(elsewhere);
    elsewhere.focus();

    element.view = SWAPPED;
    await element.updateComplete;

    expect(elsewhere).toHaveFocus();
    elsewhere.remove();
  });

  it("lets the focus go when the layer it was on is no longer listed", async () => {
    const { element } = await mountOrder();
    button("Move Beta up").focus();

    element.view = {
      title: "Order on the map",
      rows: [ROWS[0], ROWS[2]] as OrderRow[],
    };
    await element.updateComplete;

    expect(document.activeElement).toBe(document.body);
  });
});
