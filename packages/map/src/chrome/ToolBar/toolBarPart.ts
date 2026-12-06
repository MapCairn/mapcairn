// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LeafPart } from "../../lit/leafPart";
import { elementHost } from "./ToolBar.css";
import type { ToolBarProps } from "./toolBarProps";

/** What {@link toolBarPart} sets its element from: the bar's props, less the focus targets, which only the chrome reads. */
export type ToolBarPartProps = Omit<ToolBarProps, "focus">;

/**
 * The bar's slot content: a landmark of labelled buttons, Layers, Directions,
 * Draw, Settings and Commands, each drawn only when the host passes it, and no landmark
 * when it passes none.
 *
 * @remarks The bar is drawn by a private element (`ToolBarElement`); this part
 *   hands it its words and its tools. The buttons register as focus targets
 *   (the chrome calls `registerToolBarTargets` after each set), so closing a
 *   surface returns focus to the button that opened it.
 */
export const toolBarPart: LeafPart<"toolBar", ToolBarPartProps> = {
  element: "toolBar",
  className: elementHost,
  configure(bar, props) {
    bar.content = props.content;
    bar.layers = props.layers;
    bar.directions = props.directions;
    bar.draw = props.draw;
    bar.settings = props.settings;
    bar.commands = props.commands;
  },
};
