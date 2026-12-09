// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FocusTarget } from "@mapcairn/core";
import { html, nothing, type PropertyDeclarations } from "lit";
import { drawIcon, type IconDrawing } from "../../lit/drawIcon";
import {
  COMMAND_ICON,
  GEAR_ICON,
  PATH_ICON,
  POLYGON_ICON,
  STACK_ICON,
} from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { icon as iconClass } from "../../ui/Icon/Icon.css";
import { surface } from "../../ui/Surface/Surface.css";
import { moreCue } from "../moreCue.css";
import { refreshScrollEdges, watchScrollEdges } from "../scrollEdges";
import * as styles from "./ToolBar.css";
import type { ToolBarContent } from "./toolBarContent";
import type { ToolBarCommands, ToolBarTool } from "./toolBarProps";

/** The test id of the scroller, which finds it after a draw. */
const SCROLLER_TEST_ID = "tool-bar-scroll";

/** The tools of the bar, in the order they are drawn. */
const TOOLS = [
  {
    key: "layers",
    icon: STACK_ICON,
    focusTarget: "layers",
    // A button that opens a panel says whether it is open; one that turns a tool on says whether it is on.
    says: "expanded",
  },
  {
    key: "directions",
    icon: PATH_ICON,
    focusTarget: "directions",
    says: "expanded",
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
 * offers, Layers, Directions, Draw, Settings and Commands, each an icon above a visible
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
    commands: { attribute: false },
  };

  /** Every word of the bar, or null before the parent has handed it over. */
  declare content: ToolBarContent | null;
  /** The Layers button, or undefined when it is not offered. */
  declare layers: ToolBarTool | undefined;
  declare directions: ToolBarTool | undefined;
  declare draw: ToolBarTool | undefined;
  declare settings: ToolBarTool | undefined;
  /** The Commands button, or undefined when it is not offered. */
  declare commands: ToolBarCommands | undefined;

  /** The scroller whose edges are being watched, once it has drawn. */
  #watched: HTMLElement | null = null;
  #unwatch: (() => void) | undefined = undefined;

  constructor() {
    super();
    this.content = null;
    this.layers = undefined;
    this.directions = undefined;
    this.draw = undefined;
    this.settings = undefined;
    this.commands = undefined;
  }

  /**
   * The button focus returns to when the surface it opens closes, or null while
   * it is not drawn. It is the same node for as long as it is offered.
   */
  focusTargetButton(target: FocusTarget): HTMLElement | null {
    return this.querySelector<HTMLElement>(`[data-focus-target="${target}"]`);
  }

  protected override render(): unknown {
    const { content, commands } = this;
    const offered = TOOLS.filter(({ key }) => this[key] !== undefined);
    if (content === null || (offered.length === 0 && commands === undefined)) {
      return nothing;
    }
    // A space between two tags is text of the page, so tags meet.
    return html`<section
      aria-label=${content.landmarkName}
      data-testid="tool-bar"
      class=${`${surface({ variant: "floating", radius: "control" })} ${styles.bar}`}
    ><div class=${styles.barScroller} data-testid=${SCROLLER_TEST_ID}>${offered.map((tool) => this.#button(tool, content))}${commands === undefined ? nothing : this.#commandsButton(commands, content)}</div><span class=${moreCue} data-testid="tool-bar-more" aria-hidden="true"></span></section>`;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) {
      // The scroller is still drawn, but nothing watches it now.
      this.requestUpdate();
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#stopWatching();
  }

  /** Keeps `data-scroll-more` current on the scroller, which only scrolls once the cap is reached. */
  protected override updated(): void {
    const scroller = this.querySelector<HTMLElement>(
      `[data-testid="${SCROLLER_TEST_ID}"]`,
    );
    if (scroller === null) {
      this.#stopWatching();
      return;
    }
    if (scroller !== this.#watched) {
      this.#stopWatching();
      this.#watched = scroller;
      this.#unwatch = watchScrollEdges(scroller);
    }
    refreshScrollEdges(scroller);
  }

  #stopWatching(): void {
    this.#unwatch?.();
    this.#unwatch = undefined;
    this.#watched = null;
  }

  /**
   * The button that opens the command palette. It takes focus before it opens
   * the dialog, because Safari and Firefox on macOS do not focus a button that
   * is clicked, and the palette gives focus back to the control it was opened
   * from.
   */
  #commandsButton(commands: ToolBarCommands, content: ToolBarContent): unknown {
    return html`<button
      type="button"
      class=${commands.inPill ? `${styles.barButton} ${styles.commandsLeftOutWhenWide}` : styles.barButton}
      aria-haspopup="dialog"
      aria-keyshortcuts=${commands.keyShortcuts}
      @click=${(event: Event) => {
        (event.currentTarget as HTMLElement).focus();
        commands.onOpen();
      }}
    >${drawIcon(COMMAND_ICON, iconClass)}<span class=${styles.barLabel}>${content.commands}</span></button>`;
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
    >${drawIcon(tool.icon, iconClass)}<span class=${styles.barLabel}>${content[tool.key]}</span></button>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineToolBar(): string {
  tag ??= defineUnderFreeName("tool-bar", ToolBarElement);
  return tag;
}
