// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapCommandSource } from "@mapcairn/core";
import type { DataLayers } from "../../layers/dataLayers";
import { layerCommands } from "./layerCommands";
import {
  type MapStyleCommandInputs,
  mapStyleCommands,
} from "./mapStyleCommands";
import {
  mapShapeCommands,
  type SettingCommandInputs,
  themeCommands,
  unitCommands,
} from "./settingCommands";
import { type ShapeCommandInputs, shapeCommands } from "./shapeCommands";
import { type ToolCommandInputs, toolCommands } from "./toolCommands";

/** What the SDK's commands for one map are made from. */
export interface SdkCommandInputs
  extends ToolCommandInputs,
    SettingCommandInputs,
    Omit<ShapeCommandInputs, "controller">,
    Omit<MapStyleCommandInputs, "choose" | "chosenId"> {
  /** The data layers as they are now. Read each time the commands are. */
  readonly layers: () => DataLayers;
  /** Chooses a basemap, and says which one is chosen. */
  readonly controller: ToolCommandInputs["controller"] & {
    readonly chooseBasemap: MapStyleCommandInputs["choose"];
  };
}

/**
 * The commands the SDK offers for one map, as a palette source. Each exists
 * only when the control it mirrors is reachable: the tools' commands for the
 * tools the page named, the layers, basemaps and map shape with the Layers
 * tool, the drawn shapes with the Draw tool, and the theme and units with the
 * Settings tool. The list is built
 * each time the palette reads it, so what the layers and the settings say now
 * is what the rows show.
 */
export function createSdkCommandSource(
  inputs: SdkCommandInputs,
): MapCommandSource {
  const { tools, controller } = inputs;
  return () => [
    ...toolCommands(inputs),
    ...(tools.has("layers")
      ? [
          ...layerCommands(inputs.layers),
          ...mapStyleCommands({
            ...inputs,
            chosenId: () => controller.getState().chosenBasemapId,
            choose: controller.chooseBasemap,
          }),
          ...mapShapeCommands(inputs),
        ]
      : []),
    ...(tools.has("draw") ? shapeCommands(inputs) : []),
    ...(tools.has("settings")
      ? [...themeCommands(inputs), ...unitCommands(inputs)]
      : []),
  ];
}
