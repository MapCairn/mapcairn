// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FocusTarget } from "@mapcairn/core";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { definePrivateElements } from "../../lit/elements";
import { mountLeaf } from "../../lit/mountLeaf";
import type { PrivateElementTags } from "../../lit/privateElements";
import type { FocusTargets } from "../focusTargets";
import { toolBarContent } from "./toolBarContent";
import { type ToolBarPartProps, toolBarPart } from "./toolBarPart";
import { registerToolBarTargets, TOOL_BAR_TARGETS } from "./toolBarTargets";

let tags: PrivateElementTags;

beforeAll(() => {
  tags = definePrivateElements();
});

const tool = () => ({ open: false, onToggle: vi.fn() });

function barProps(): ToolBarPartProps {
  return {
    content: toolBarContent(
      { language: "en-GB", t: (key: string) => key } as never,
      "Toolbar",
    ),
    layers: tool(),
    directions: tool(),
    draw: tool(),
    settings: tool(),
  };
}

function recordingTargets() {
  const registered = new Map<FocusTarget, HTMLElement | null>();
  const focus: FocusTargets = {
    register: (name, element) => {
      registered.set(name, element);
    },
    restore: vi.fn(),
    element: vi.fn(),
  };
  return { focus, registered };
}

describe("registerToolBarTargets", () => {
  it("registers each button, with Layers under map-options, once the bar has drawn them", () => {
    const { focus, registered } = recordingTargets();
    const leaf = mountLeaf(tags, toolBarPart, barProps());

    registerToolBarTargets(focus, leaf.element);

    expect([...registered.keys()]).toEqual([...TOOL_BAR_TARGETS]);
    for (const name of TOOL_BAR_TARGETS) {
      expect(registered.get(name)?.getAttribute("data-focus-target")).toBe(
        name,
      );
    }
  });

  it("finds nothing before the bar has been given what it shows and drawn it", () => {
    const { focus, registered } = recordingTargets();

    registerToolBarTargets(
      focus,
      document.createElement(tags.toolBar) as never,
    );

    expect([...registered.values()]).toEqual(TOOL_BAR_TARGETS.map(() => null));
  });

  it("releases a button whose tool has gone, and every button when there is no bar", () => {
    const { focus, registered } = recordingTargets();
    const leaf = mountLeaf(tags, toolBarPart, barProps());
    registerToolBarTargets(focus, leaf.element);

    leaf.update({ ...barProps(), draw: undefined });
    registerToolBarTargets(focus, leaf.element);
    expect(registered.get("draw")).toBeNull();
    expect(registered.get("settings")).toBeInstanceOf(HTMLElement);

    registerToolBarTargets(focus, null);
    expect([...registered.values()]).toEqual(TOOL_BAR_TARGETS.map(() => null));
  });
});
