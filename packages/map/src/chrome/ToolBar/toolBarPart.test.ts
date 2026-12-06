// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { screen } from "@testing-library/dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { definePrivateElements } from "../../lit/elements";
import { mountLeaf } from "../../lit/mountLeaf";
import type { PrivateElementTags } from "../../lit/privateElements";
import { elementHost } from "./ToolBar.css";
import { toolBarContent } from "./toolBarContent";
import { type ToolBarPartProps, toolBarPart } from "./toolBarPart";

let tags: PrivateElementTags;

beforeAll(() => {
  tags = definePrivateElements();
});

afterEach(() => {
  document.body.replaceChildren();
});

const words = toolBarContent(
  { language: "en-GB", t: (key: string) => key.split(".").pop() } as never,
  "Toolbar",
);

function props(more: Partial<ToolBarPartProps> = {}): ToolBarPartProps {
  return {
    content: words,
    layers: { open: false, onToggle: vi.fn() },
    settings: { open: false, onToggle: vi.fn() },
    ...more,
  };
}

describe("toolBarPart", () => {
  it("gives its element the host class and draws the tools the host offers, under the words it is given", () => {
    const leaf = mountLeaf(tags, toolBarPart, props());
    document.body.append(leaf.element);

    expect(leaf.element.className).toBe(elementHost);
    expect(
      screen.getAllByRole("button").map((button) => button.textContent?.trim()),
    ).toEqual(["layers", "settings"]);
  });

  it("follows a tool that joins or leaves, and draws no landmark when none is offered", () => {
    const leaf = mountLeaf(tags, toolBarPart, props());
    document.body.append(leaf.element);

    leaf.update(props({ draw: { open: true, onToggle: vi.fn() } }));
    expect(screen.getByRole("button", { name: "draw" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    leaf.update(
      props({ layers: undefined, settings: undefined, draw: undefined }),
    );
    expect(screen.queryByRole("region")).toBeNull();
  });
});
