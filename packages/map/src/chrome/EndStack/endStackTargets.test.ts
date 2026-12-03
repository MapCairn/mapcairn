// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  type FocusTarget,
} from "@mapcairn/core";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { definePrivateElements } from "../../lit/elements";
import { mountLeaf } from "../../lit/mountLeaf";
import type { PrivateElementTags } from "../../lit/privateElements";
import type { FocusTargets } from "../focusTargets";
import { endStackContent } from "./endStackContent";
import { type EndStackPartProps, endStackPart } from "./endStackPart";
import { END_STACK_TARGETS, registerEndStackTargets } from "./endStackTargets";

let tags: PrivateElementTags;

beforeAll(() => {
  tags = definePrivateElements();
});

const messages = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);

/** A stack that offers every button that opens a surface. */
function stackProps(): EndStackPartProps {
  return {
    content: endStackContent(messages, "Map tools"),
    zoomButtons: null,
    finePointer: true,
    availableHeight: Number.POSITIVE_INFINITY,
    bearing: 0,
    onResetBearing: vi.fn(),
    onMapOptions: vi.fn(),
    onSettings: vi.fn(),
    onMeasure: vi.fn(),
    directions: { active: false, controls: "sheet", onToggle: vi.fn() },
    onDraw: vi.fn(),
    onLocate: vi.fn(),
    canZoomIn: true,
    canZoomOut: true,
    onZoomIn: vi.fn(),
    onZoomOut: vi.fn(),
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

describe("registerEndStackTargets", () => {
  it("registers each button that opens a surface, once the stack has drawn them", () => {
    const { focus, registered } = recordingTargets();
    const leaf = mountLeaf(tags, endStackPart, stackProps());

    registerEndStackTargets(focus, leaf.element);

    expect([...registered.keys()]).toEqual([...END_STACK_TARGETS]);
    for (const name of END_STACK_TARGETS) {
      const button = registered.get(name);
      expect(button).toBeInstanceOf(HTMLElement);
      expect(button?.getAttribute("data-focus-target")).toBe(name);
    }
  });

  it("finds nothing before the stack has been given what it shows and drawn it", () => {
    const { focus, registered } = recordingTargets();
    const element = document.createElement(tags.endStack);

    registerEndStackTargets(focus, element as never);

    expect([...registered.values()]).toEqual(END_STACK_TARGETS.map(() => null));
  });

  it("releases a button whose tool has gone", () => {
    const { focus, registered } = recordingTargets();
    const leaf = mountLeaf(tags, endStackPart, stackProps());
    registerEndStackTargets(focus, leaf.element);

    leaf.update({ ...stackProps(), onDraw: undefined });
    registerEndStackTargets(focus, leaf.element);

    expect(registered.get("draw")).toBeNull();
    expect(registered.get("measure")).toBeInstanceOf(HTMLElement);
  });

  it("releases every button when there is no stack", () => {
    const { focus, registered } = recordingTargets();

    registerEndStackTargets(focus, null);

    expect([...registered.values()]).toEqual(END_STACK_TARGETS.map(() => null));
  });
});
