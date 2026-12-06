// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FocusTarget } from "@mapcairn/core";
import { html, nothing, type PropertyDeclarations } from "lit";
import { drawIcon, type IconDrawing } from "../../lit/drawIcon";
import {
  GEAR_ICON,
  PATH_ICON,
  POLYGON_ICON,
  STACK_ICON,
} from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { icon as iconClass } from "../../ui/Icon/Icon.css";
import { surface } from "../../ui/Surface/Surface.css";
import * as styles from "./ToolBar.css";
import type { ToolBarContent } from "./toolBarContent";
import type { ToolBarTool } from "./toolBarProps";

/** The tools of the bar, in the order they are drawn. */
const TOOLS = [
  {
    key: "layers",
    icon: STACK_ICON,
    focusTarget: "map-options",
    // A button that opens a panel says whether it is open; one that turns a tool on says whether it is on.
    says: "expanded",
  },
  {
    key: "directions",
    icon: PATH_ICON,
    focusTarget: "directions",
    says: "pressed",
  },
  { key: "draw", icon: POLYGON_ICON, focusTarget: "draw", says: "pressed" },
  {
    key: "settings",
    icon: GEAR_ICON,
    focusTarget: "settings",
    says: "expanded",
  },
] as const satisfies readonly {
  readonly key: keyof ToolBarContent & string;
  readonly icon: IconDrawing;
  readonly focusTarget: FocusTarget;
  readonly says: "expanded" | "pressed";
}[];

/**
 * The bar, drawn as a private element: a landmark holding the buttons the host
 * offers, Layers, Directions, Draw and Settings, each an icon above a visible
 * label that is its name, on one floating surface. It draws nothing while no
 * button is offered.
 *
 * It holds no copy, reads no map and decides nothing: its parent hands it the
 * words (`toolBarContent`) and, for each button the host offers, whether its
 * surface is open and what pressing it does.
 */
export class ToolBarElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    layers: { attribute: false },
    directions: { attribute: false },
    draw: { attribute: false },
    settings: { attribute: false },
  };

  /** Every word of the bar, or null before the parent has handed it over. */
  declare content: ToolBarContent | null;
  /** The Layers button, or undefined when it is not offered. */
  declare layers: ToolBarTool | undefined;
  declare directions: ToolBarTool | undefined;
  declare draw: ToolBarTool | undefined;
  declare settings: ToolBarTool | undefined;

  constructor() {
    super();
    this.content = null;
    this.layers = undefined;
    this.directions = undefined;
    this.draw = undefined;
    this.settings = undefined;
  }

  /**
   * The button focus returns to when the surface it opens closes, or null while
   * it is not drawn. It is the same node for as long as it is offered.
   */
  focusTargetButton(target: FocusTarget): HTMLElement | null {
    return this.querySelector<HTMLElement>(`[data-focus-target="${target}"]`);
  }

  protected override render(): unknown {
    const { content } = this;
    const offered = TOOLS.filter(({ key }) => this[key] !== undefined);
    if (content === null || offered.length === 0) {
      return nothing;
    }
    // A space between two tags is text of the page, so tags meet.
    return html`<section
      aria-label=${content.landmarkName}
      data-testid="tool-bar"
      class=${`${surface({ variant: "floating", radius: "control" })} ${styles.bar}`}
    >${offered.map((tool) => this.#button(tool, content))}</section>`;
  }

  #button(tool: (typeof TOOLS)[number], content: ToolBarContent): unknown {
    const state = this[tool.key];
    if (state === undefined) {
      return nothing;
    }
    const expanded = tool.says === "expanded";
    return html`<button
      type="button"
      class=${styles.barButton}
      aria-expanded=${expanded ? String(state.open) : nothing}
      aria-pressed=${expanded ? nothing : String(state.open)}
      aria-controls=${state.controls ?? nothing}
      data-focus-target=${tool.focusTarget}
      @click=${() => state.onToggle()}
    >${drawIcon(tool.icon, iconClass)}<span class=${styles.barLabel}>${content[tool.key]}</span><span class=${state.open ? styles.openMark : styles.shutMark} aria-hidden="true"></span></button>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineToolBar(): string {
  tag ??= defineUnderFreeName("tool-bar", ToolBarElement);
  return tag;
}
