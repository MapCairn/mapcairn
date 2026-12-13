// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FakeMessageCatalogue,
  type LayerDefinition,
  SAMPLE_FEED_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { MAX_IDENTIFY_LAYERS } from "./identifyRun";
import { layersSectionContent } from "./layersSectionContent";
import type { DataLayerState, TurnedOff } from "./layerTypes";

function state(
  id: string,
  group: LayerDefinition["group"],
  enabled = false,
  definition: LayerDefinition = SAMPLE_FEED_LAYER,
): DataLayerState {
  return {
    definition: { ...definition, id, group } as LayerDefinition,
    enabled,
    controls: {},
    status: { kind: enabled ? "on" : "off" },
    features: [],
    sortId: "",
    sorted: [],
  } as DataLayerState;
}

const messages = new FakeMessageCatalogue();

function content(
  layers: readonly DataLayerState[],
  more: {
    turnedOff?: TurnedOff | null;
    intro?: string;
    loading?: boolean;
  } = {},
) {
  return layersSectionContent({
    layers,
    turnedOff: more.turnedOff ?? null,
    loading: more.loading ?? false,
    intro: more.intro,
    messages,
  });
}

describe("layersSectionContent", () => {
  it("writes the catalogue's intro by default, and no title of its own: the sheet's is the panel's", () => {
    expect(content([])).not.toHaveProperty("title");
    expect(content([])).toMatchObject({
      intro: "Layers load from public providers only when turned on.",
    });
  });

  it("takes the host's intro, and has none for an empty one", () => {
    expect(content([], { intro: "Ours." }).intro).toBe("Ours.");
    expect(content([], { intro: "" }).intro).toBeNull();
  });

  it("is busy while the catalogue loads", () => {
    expect(content([], { loading: true }).busy).toBe(true);
    expect(content([]).busy).toBe(false);
  });

  it("groups layers by the words of their heading, in the order they first appear, keyed on the first layer", () => {
    const { groups } = content([
      state("a", { key: "host.group", text: "Hazards" }),
      state("b", "Water"),
      state("c", "Hazards"),
    ]);
    expect(
      groups.map(({ key, heading, items }) => [
        key,
        heading,
        items.map((layer) => layer.definition.id),
      ]),
    ).toEqual([
      ["a", "Hazards", ["a", "c"]],
      ["b", "Water", ["b"]],
    ]);
  });

  it("lists the layers that are on, for all of them and for each group", () => {
    const { enabledIds, groups } = content([
      state("a", "One", true),
      state("b", "Two"),
      state("c", "Two", true),
    ]);
    expect(enabledIds).toEqual(["a", "c"]);
    expect(groups.map((group) => group.enabledIds)).toEqual([["a"], ["c"]]);
  });

  it("gives the Undo to the first group that holds a layer of the batch", () => {
    const layers = [state("a", "One"), state("b", "Two"), state("c", "Three")];
    const holds = (turnedOff: TurnedOff | null) =>
      content(layers, { turnedOff }).groups.map((group) => group.holdsUndo);
    expect(holds({ count: 2, ids: ["c", "b"], group: "gone" })).toEqual([
      false,
      true,
      false,
    ]);
    expect(holds({ count: 1, ids: ["a"], group: null })).toEqual([
      false,
      false,
      false,
    ]);
    expect(holds(null)).toEqual([false, false, false]);
  });

  it("names the cap only when more layers that answer a tap are on than one tap asks", () => {
    const identify = (index: number, enabled = true) =>
      state(`i${index}`, "One", enabled, SAMPLE_IDENTIFY_LAYER);
    const upTo = Array.from({ length: MAX_IDENTIFY_LAYERS }, (_, index) =>
      identify(index),
    );
    expect(content(upTo).identifyCap).toBeNull();
    expect(
      content([
        ...upTo,
        identify(8, false),
        state("tiles", "One", true, SAMPLE_TILE_LAYER),
      ]).identifyCap,
    ).toBeNull();
    expect(content([...upTo, identify(9)]).identifyCap).toBe(
      `Only the first ${MAX_IDENTIFY_LAYERS} layers are asked on one tap.`,
    );
  });

  describe("a disclaimer that several layers of a group share", () => {
    const withNote = (id: string, group: string, note: string, on = true) => {
      const layer = state(id, group, on);
      return {
        ...layer,
        definition: { ...layer.definition, disclaimer: note },
      } as DataLayerState;
    };

    it("is shown by the first layer of the group that is on and left out of the later ones", () => {
      const { groups } = content([
        withNote("a", "Hazards", "Same note."),
        withNote("b", "Hazards", "Same note."),
        withNote("c", "Hazards", "Another note."),
        withNote("d", "Water", "Same note."),
      ]);
      expect(groups.map((group) => group.repeatedDisclaimerIds)).toEqual([
        ["b"],
        [],
      ]);
    });

    it("moves to the next layer that is on when the first is turned off", () => {
      const { groups } = content([
        withNote("a", "Hazards", "Same note.", false),
        withNote("b", "Hazards", "Same note."),
        withNote("c", "Hazards", "Same note."),
      ]);
      expect(groups[0]?.repeatedDisclaimerIds).toEqual(["c"]);
    });

    it("leaves a layer with no note out of it", () => {
      const { groups } = content([
        state("a", "Hazards", true),
        state("b", "Hazards", true),
      ]);
      expect(groups[0]?.repeatedDisclaimerIds).toEqual([]);
    });
  });
});
