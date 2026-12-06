// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageKey, PaletteCommand } from "@mapcairn/core";
import type { DataLayers } from "../../layers/dataLayers";
import { LAYERS_GROUP } from "./sdkGroups";

/** The prefix of a layer command's id, which ends with the layer's own id. */
const LAYER_COMMAND_PREFIX = "mapcairn.layer.";

/**
 * The reason a layer cannot be switched from the palette: its load failed, so
 * the Layers panel's own retry is the way on.
 */
function layerReason(
  status: DataLayers["layers"][number]["status"],
): MessageKey | undefined {
  return status.kind === "error" ? "palette.unavailable.layer" : undefined;
}

/**
 * One command for each data layer, named by the layer's own name from its
 * definition. Running it turns the layer on, or off through the session's own off path, and
 * says so with the announcement of that path; `detail` says which it is now. `layers` is read
 * each time the palette reads its commands, so a layer that loads later
 * appears, and again as the command runs.
 */
export function layerCommands(
  layers: () => DataLayers,
): readonly PaletteCommand[] {
  return layers().layers.map(({ definition, enabled, status }) => ({
    id: `${LAYER_COMMAND_PREFIX}${definition.id}`,
    title: definition.name,
    group: LAYERS_GROUP,
    detail: enabled ? "palette.layer.on" : "palette.layer.off",
    run: () => {
      const now = layers();
      const current = now.layers.find(
        (layer) => layer.definition.id === definition.id,
      );
      if (current?.enabled) {
        now.turnOff([definition.id]);
        return;
      }
      now.setEnabled(definition.id, true);
    },
    unavailableReason: () => layerReason(status),
  }));
}
