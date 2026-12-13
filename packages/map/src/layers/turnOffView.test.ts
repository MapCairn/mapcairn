// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import * as styles from "./Layers.css";
import type { TurnedOff } from "./layerTypes";
import { turnOffAllView, turnOffGroupView } from "./turnOffView";

const messages = new FakeMessageCatalogue({
  overrides: {
    "layers.turnOff.all": "K-all",
    "layers.turnOff.count": "K-count {count}",
    "layers.turnOff.none": "K-none",
    "layers.turnOff.group": "K-group {count} {group}",
    "layers.turnOff.groupShort": "K-short {count}",
    "layers.turnOff.doneAll": "K-done-all {count}",
    "layers.turnOff.doneGroup": "K-done-group {count} {group}",
    "layers.turnOff.undo": "K-undo",
    "layers.turnOff.undoAll": "K-undo-all {count}",
    "layers.turnOff.undoGroup": "K-undo-group {count} {group}",
  },
});

const ALL_OFF: TurnedOff = { count: 3, ids: ["a", "b", "c"], group: null };
const GROUP_OFF: TurnedOff = { count: 2, ids: ["a", "b"], group: "samples" };

describe("turnOffAllView", () => {
  it("is the secondary button with how many are on, in the row of the section", () => {
    expect(turnOffAllView({ messages, turnedOff: null, count: 4 })).toEqual({
      rowClass: styles.turnOffRow,
      button: {
        variant: "secondary",
        label: "K-all",
        detail: "K-count 4",
        className: null,
        disabled: false,
      },
      undo: null,
    });
  });

  it("is disabled, and still there, when no layer is on", () => {
    const { button } = turnOffAllView({ messages, turnedOff: null, count: 0 });

    expect(button).toMatchObject({
      disabled: true,
      detail: "K-count 0",
      reason: "K-none",
    });
  });

  it("offers Undo for a batch that covered every layer, in the counts of the batch", () => {
    const { undo } = turnOffAllView({
      messages,
      turnedOff: ALL_OFF,
      count: 0,
    });

    expect(undo).toEqual({
      text: "K-done-all 3",
      label: "K-undo-all 3",
      word: "K-undo",
    });
  });

  it("does not offer Undo for a batch that a group's action made", () => {
    expect(
      turnOffAllView({ messages, turnedOff: GROUP_OFF, count: 1 }).undo,
    ).toBeNull();
  });

  it("keeps the button while Undo shows, and counts the layers that are on now", () => {
    const view = turnOffAllView({ messages, turnedOff: ALL_OFF, count: 1 });

    expect(view.button).toMatchObject({ disabled: false, detail: "K-count 1" });
    expect(view.undo).not.toBeNull();
  });
});

describe("turnOffGroupView", () => {
  const input = {
    messages,
    turnedOff: null,
    holdsUndo: false,
    heading: "Samples",
    count: 2,
  };

  it("is the quiet button for the group, which says the count and is named with the heading, laid out without a box", () => {
    expect(turnOffGroupView(input)).toEqual({
      rowClass: styles.groupActions,
      button: {
        variant: "quiet",
        label: "K-short 2",
        ariaLabel: "K-group 2 Samples",
        detail: null,
        className: styles.groupTurnOff,
        disabled: false,
      },
      undo: null,
    });
  });

  it("is nothing when the group has no layer on and holds no Undo", () => {
    expect(turnOffGroupView({ ...input, count: 0 })).toBeNull();
    expect(
      turnOffGroupView({ ...input, count: 0, turnedOff: GROUP_OFF }),
    ).toBeNull();
  });

  it("offers Undo, named for the group and the batch, when the offer is this group's", () => {
    const view = turnOffGroupView({
      ...input,
      turnedOff: GROUP_OFF,
      holdsUndo: true,
    });

    expect(view?.undo).toEqual({
      text: "K-done-group 2 Samples",
      label: "K-undo-group 2 Samples",
      word: "K-undo",
    });
    expect(view?.button).not.toBeNull();
  });

  it("does not offer another group's Undo", () => {
    expect(
      turnOffGroupView({ ...input, turnedOff: GROUP_OFF, holdsUndo: false })
        ?.undo,
    ).toBeNull();
  });

  it("does not offer Undo when none is on offer, even for the group that holds it", () => {
    expect(
      turnOffGroupView({ ...input, turnedOff: null, holdsUndo: true })?.undo,
    ).toBeNull();
  });

  it("keeps only Undo, with no button, once the group has nothing on", () => {
    const view = turnOffGroupView({
      ...input,
      count: 0,
      turnedOff: GROUP_OFF,
      holdsUndo: true,
    });

    expect(view?.button).toBeNull();
    expect(view?.undo).not.toBeNull();
  });

  it("says the group's name as the person reads it", () => {
    expect(
      turnOffGroupView({ ...input, heading: "Imagery" })?.button?.ariaLabel,
    ).toBe("K-group 2 Imagery");
  });
});
