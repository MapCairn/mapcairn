// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  MessageCatalogue,
  MessageKey,
  PaletteCommand,
} from "@mapcairn/core";
import type { MapController } from "../../controller/types";
import type { MapTool } from "../../element/tools";
import type { LocateSession } from "../../tools/locate/locateSession";
import type { Announce } from "../../ui/LiveRegion";
import { TOOLS_GROUP } from "./sdkGroups";

/** What the tools' commands read and call. */
export interface ToolCommandInputs {
  /** The tools the page named. A command exists only for a tool it names. */
  readonly tools: ReadonlySet<MapTool>;
  /** Says which surface is open and opens one. */
  readonly controller: Pick<
    MapController,
    | "getState"
    | "toggleMapOptions"
    | "toggleDirections"
    | "toggleSettings"
    | "openDraw"
  >;
  /** The person's location, which Locate me asks for. */
  readonly locate: Pick<LocateSession, "locate" | "getSnapshot">;
  /** Says that a surface is already open, as a command that finds it so. */
  readonly announce: Announce;
  /** The catalogue in use, for the section's name in that announcement. */
  readonly messages: () => MessageCatalogue;
}

/** A command that opens the surface of one tool. */
interface Opener {
  readonly tool: MapTool;
  readonly id: string;
  readonly title: MessageKey;
  /** The name of the section the surface shows, as the toolbar button names it. */
  readonly section: MessageKey;
  /** Opens the surface. Run only when it is not already open. */
  readonly open: (controller: ToolCommandInputs["controller"]) => void;
  /** Whether the surface is open now. */
  readonly isOpen: (state: ReturnType<MapController["getState"]>) => boolean;
}

const OPENERS: readonly Opener[] = [
  {
    tool: "layers",
    id: "mapcairn.tool.layers",
    title: "palette.open.layers",
    section: "chrome.bar.layers",
    open: (controller) => controller.toggleMapOptions(),
    isOpen: (state) => state.mapOptionsOpen,
  },
  {
    tool: "directions",
    id: "mapcairn.tool.directions",
    title: "palette.open.directions",
    section: "chrome.bar.directions",
    open: (controller) => controller.toggleDirections(),
    isOpen: (state) => state.directionsOpen,
  },
  {
    tool: "draw",
    id: "mapcairn.tool.draw",
    title: "palette.open.draw",
    section: "chrome.bar.draw",
    open: (controller) => controller.openDraw(),
    isOpen: (state) => state.drawing,
  },
  {
    tool: "settings",
    id: "mapcairn.tool.settings",
    title: "palette.open.settings",
    section: "chrome.bar.settings",
    open: (controller) => controller.toggleSettings(),
    isOpen: (state) => state.settingsOpen,
  },
];

const LOCATE_COMMAND_ID = "mapcairn.tool.locate";

/**
 * Locate me can not run again once the device has refused or has no position
 * to give. A timeout is left to try again.
 */
function locateUnavailable(
  locate: ToolCommandInputs["locate"],
): MessageKey | undefined {
  const { error } = locate.getSnapshot();
  return error === "denied" || error === "unavailable"
    ? "palette.unavailable.location"
    : undefined;
}

/**
 * The commands that open a tool's surface and Locate me, each only for a tool
 * the page named. A command that opens a surface leaves one that is already
 * open as it is: the controller's own actions toggle, and the palette can be
 * opened over a surface.
 */
export function toolCommands({
  tools,
  controller,
  locate,
  announce,
  messages,
}: ToolCommandInputs): readonly PaletteCommand[] {
  const openers = OPENERS.filter(({ tool }) => tools.has(tool)).map(
    ({ id, title, section, open, isOpen }): PaletteCommand => ({
      id,
      title,
      group: TOOLS_GROUP,
      run: () => {
        if (isOpen(controller.getState())) {
          const catalogue = messages();
          announce(
            catalogue.t("palette.alreadyOpen", {
              section: catalogue.t(section, {}),
            }),
          );
          return;
        }
        open(controller);
      },
    }),
  );
  if (!tools.has("locate")) {
    return openers;
  }
  return [
    ...openers,
    {
      id: LOCATE_COMMAND_ID,
      title: "chrome.endStack.locate",
      group: TOOLS_GROUP,
      run: locate.locate,
      unavailableReason: () => locateUnavailable(locate),
    },
  ];
}
