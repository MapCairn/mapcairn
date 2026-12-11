// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import type { MapTool } from "../../element/tools";
import {
  COMMAND_ICON,
  GEAR_ICON,
  GPS_FIX_ICON,
  INFO_ICON,
  MAGNIFYING_GLASS_ICON,
  MINUS_ICON,
  PATH_ICON,
  PLUS_ICON,
  POLYGON_ICON,
  STACK_ICON,
} from "../../lit/icons.generated";
import * as searchPill from "../../tools/SearchPill/SearchPill.css";
import { controlGroup } from "../../ui/ControlGroup/ControlGroup.css";
import { icon as iconClass } from "../../ui/Icon/Icon.css";
import { iconButton, iconSlot } from "../../ui/IconButton/IconButton.css";
import { surface } from "../../ui/Surface/Surface.css";
import * as attribution from "../Attribution/Attribution.css";
import * as endStack from "../EndStack/EndStack.css";
import * as styles from "../MapChrome/MapChrome.css";
import {
  BAR_TOOLS,
  commandsInBar,
  commandsInPill,
  hasBarTools,
} from "../ToolBar/barLayout";
import * as toolBar from "../ToolBar/ToolBar.css";

/** The words of the search pill's placeholder, in the host's default language. */
export interface SearchPillSkeletonCopy {
  /** The input's placeholder, as the live pill's. */
  readonly placeholder: string;
  /** The Search button's name. */
  readonly searchLabel: string;
}

/** The names of the end stack's controls, in the host's default language. */
export interface EndStackSkeletonCopy {
  /** The name of the group of controls. */
  readonly controls: string;
  /** The Locate me button's name. */
  readonly locate: string;
  /** The name of the group of zoom buttons. */
  readonly zoomControls: string;
  /** The Zoom in button's name. */
  readonly zoomIn: string;
  /** The Zoom out button's name. */
  readonly zoomOut: string;
}

/** The labels of the bar's buttons, in the host's default language. */
export interface BarSkeletonCopy {
  /** The Layers button's label. */
  readonly layers: string;
  /** The Directions button's label, used only when the skeleton draws it. */
  readonly directions: string;
  /** The Draw button's label, used only when the skeleton draws it. */
  readonly draw: string;
  /** The Settings button's label. */
  readonly settings: string;
  /**
   * The Commands button's label, used only when the skeleton draws it in the pill. A copy
   * written before the button existed has none, and then no button is drawn.
   */
  readonly commands?: string;
}

/** The words of every control {@link chromeSkeletonHtml} draws, in the host's default language. */
export interface ChromeSkeletonCopy {
  /** The words of the search pill's placeholder. */
  readonly search: SearchPillSkeletonCopy;
  /** The labels of the bar's buttons. */
  readonly bar: BarSkeletonCopy;
  /** The names of the end stack's controls. */
  readonly endStack: EndStackSkeletonCopy;
  /** The credits button's name. */
  readonly credits: string;
}

/**
 * The skeleton's words from `catalogue`, by the keys the live search pill,
 * end stack and credits button use, so the skeleton and the controls that
 * replace it say the same. A host calls it with its default-language
 * catalogue, on the server and in the browser alike, because the skeleton
 * needs nothing but these words.
 */
export function chromeSkeletonCopy({
  t,
}: MessageCatalogue): ChromeSkeletonCopy {
  return {
    search: {
      placeholder: t("tools.search.places", {}),
      searchLabel: t("tools.search.label", {}),
    },
    bar: {
      layers: t("chrome.bar.layers", {}),
      directions: t("chrome.bar.directions", {}),
      draw: t("chrome.bar.draw", {}),
      settings: t("chrome.bar.settings", {}),
      commands: t("chrome.bar.commands", {}),
    },
    endStack: {
      controls: t("chrome.endStack.controls", {}),
      locate: t("chrome.endStack.locate", {}),
      zoomControls: t("chrome.endStack.zoomControls", {}),
      zoomIn: t("chrome.endStack.zoomIn", {}),
      zoomOut: t("chrome.endStack.zoomOut", {}),
    },
    credits: t("chrome.attribution.label", {}),
  };
}

/** Options for {@link chromeSkeletonHtml}. */
export interface ChromeSkeletonOptions {
  /** The words of every control, from {@link chromeSkeletonCopy}. */
  readonly copy: ChromeSkeletonCopy;
  /**
   * The tools the live map will have, as the list a host gives the element
   * (`MapCairnOptions.tools`): give the same list, and the skeleton draws
   * the search pill for `"search"`, the bar's buttons for `"layers"`,
   * `"directions"`, `"draw"` and `"settings"` in the bar's own order whatever
   * the order of the list, Locate me for `"locate"` and the Commands button
   * for `"commands"`, each where the live chrome draws it, so the controls do
   * not move when the map mounts. Zoom, the credits and the scale are always
   * drawn. It draws no tool when left out, as the element does. The skeleton
   * cannot know which providers the host will supply: give the list the
   * element is given, and a tool the element drops for a missing provider is
   * drawn here too.
   */
  readonly tools?: readonly MapTool[];
  /**
   * Draws the Directions button.
   *
   * @deprecated Name `"directions"` in {@link ChromeSkeletonOptions.tools}.
   *   Ignored when `tools` is given. Read only for a skeleton made with one of
   *   the three deprecated options and no `tools`, which draws what it drew
   *   before the list: the search pill, Layers, Settings and Locate me, and
   *   each of the three that is true.
   */
  readonly directions?: boolean;
  /**
   * Draws the Draw button.
   *
   * @deprecated Name `"draw"` in {@link ChromeSkeletonOptions.tools}. See
   *   {@link ChromeSkeletonOptions.directions}.
   */
  readonly draw?: boolean;
  /**
   * Draws the Commands button in the search pill and, for a chrome too narrow
   * for the pill's, in the bar.
   *
   * @deprecated Name `"commands"` in {@link ChromeSkeletonOptions.tools}. See
   *   {@link ChromeSkeletonOptions.directions}.
   */
  readonly commands?: boolean;
}

/** What a skeleton drew whatever its options, before it took a list of tools. */
const LEGACY_TOOLS: readonly MapTool[] = [
  "search",
  "layers",
  "settings",
  "locate",
];

/**
 * The tools to draw: the list when there is one, the tools the deprecated
 * options named (with the ones the skeleton always drew) when one of them is
 * set, and none otherwise, as the element has.
 */
function toolsOf({
  tools,
  directions,
  draw,
  commands,
}: ChromeSkeletonOptions): ReadonlySet<MapTool> {
  if (tools !== undefined) {
    return new Set(tools);
  }
  const flags = [
    ["directions", directions],
    ["draw", draw],
    ["commands", commands],
  ] as const;
  if (flags.every(([, flag]) => flag === undefined)) {
    return new Set();
  }
  const flagged = flags.flatMap(([tool, flag]) =>
    flag === true ? [tool] : [],
  );
  return new Set([...LEGACY_TOOLS, ...flagged]);
}

/** The drawing of an icon, as `icons.generated.ts` holds it. */
interface IconDrawing {
  readonly viewBox: string;
  readonly path: string;
}

/** An attribute's value: text, `true` for a boolean attribute, or `undefined` to leave it out. */
type AttributeValue = string | true | undefined;

const ESCAPES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
} as const;

/**
 * Text or an attribute value made safe to write between tags or inside quotes.
 * A value that is not text (a key the catalogue lacks can give `undefined`) is
 * written as text too, and `undefined` and `null` as nothing, so a missing word
 * never stops a page from rendering.
 */
function escapeHtml(text: unknown): string {
  const written = text === undefined || text === null ? "" : String(text);
  return written.replace(
    /[&<>"']/g,
    (character) => ESCAPES[character as keyof typeof ESCAPES],
  );
}

function attributesOf(attributes: Record<string, AttributeValue>): string {
  return Object.entries(attributes)
    .flatMap(([name, value]) => {
      if (value === undefined) {
        return [];
      }
      return value === true
        ? [` ${name}`]
        : [` ${name}="${escapeHtml(value)}"`];
    })
    .join("");
}

/** An element whose attribute values are escaped and whose content is markup already built here. */
function element(
  name: string,
  attributes: Record<string, AttributeValue>,
  content = "",
): string {
  return `<${name}${attributesOf(attributes)}>${content}</${name}>`;
}

/** The icon as the live controls draw it: decorative, at the system size, one path, in the grid cell of an icon button unless it is given its own class. */
function iconHtml(
  { viewBox, path }: IconDrawing,
  className = `${iconClass} ${iconSlot}`,
): string {
  return element(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      width: "1em",
      height: "1em",
      fill: "currentColor",
      viewBox,
      focusable: "false",
      "aria-hidden": "true",
      class: className,
    },
    element("path", { d: path }),
  );
}

interface ButtonOptions {
  readonly label: string;
  readonly icon: IconDrawing;
  readonly compact?: boolean;
  readonly disabled?: boolean;
  readonly className?: string;
}

/** An icon button as the live one renders it, out of the tab order. */
function buttonHtml({
  label,
  icon,
  compact = false,
  disabled = false,
  className,
}: ButtonOptions): string {
  const recipe = iconButton({
    size: compact ? "compact" : "control",
    pressed: false,
  });
  return element(
    "button",
    {
      tabindex: "-1",
      type: "button",
      class: className === undefined ? recipe : `${recipe} ${className}`,
      "aria-label": label,
      "aria-disabled": disabled ? "true" : undefined,
    },
    iconHtml(icon),
  );
}

function searchPillHtml(
  { placeholder, searchLabel }: SearchPillSkeletonCopy,
  commandsLabel: string | undefined,
  commandsFallBackToBar: boolean,
) {
  const input = `<input${attributesOf({
    class: searchPill.input,
    type: "text",
    readonly: true,
    tabindex: "-1",
    placeholder,
  })}>`;
  const pill = element(
    "div",
    {
      class: `${surface({ variant: "floating", radius: "pill" })} ${searchPill.pill}`,
    },
    input +
      (commandsLabel === undefined
        ? ""
        : buttonHtml({
            label: commandsLabel,
            icon: COMMAND_ICON,
            compact: true,
            disabled: true,
            className: commandsFallBackToBar
              ? searchPill.commandsLeftOutWhenNarrow
              : undefined,
          })) +
      buttonHtml({
        label: searchLabel,
        icon: MAGNIFYING_GLASS_ICON,
        compact: true,
        disabled: true,
      }),
  );
  return element(
    "div",
    { class: searchPill.root, "data-skeleton": "search" },
    pill,
  );
}

function controlGroupHtml(
  name: string,
  label: string,
  buttons: readonly string[],
): string {
  return element(
    "div",
    {
      "data-skeleton": name,
      role: "group",
      "aria-label": label,
      class: `${surface({ variant: "floating", radius: "control" })} ${controlGroup} ${endStack.group}`,
    },
    buttons.join(""),
  );
}

/** A labelled button of the bar as the live one renders it: the icon above its visible label, out of the tab order. */
function barButtonHtml(
  label: string,
  icon: IconDrawing,
  extraClass?: string,
): string {
  return element(
    "button",
    {
      tabindex: "-1",
      type: "button",
      class:
        extraClass === undefined
          ? toolBar.barButton
          : `${toolBar.barButton} ${extraClass}`,
    },
    iconHtml(icon, iconClass) +
      element("span", { class: toolBar.barLabel }, escapeHtml(label)),
  );
}

/** The icon of each tool the bar draws, and the copy field that names it. */
const BAR_BUTTONS = {
  layers: { icon: STACK_ICON, label: "layers" },
  directions: { icon: PATH_ICON, label: "directions" },
  draw: { icon: POLYGON_ICON, label: "draw" },
  settings: { icon: GEAR_ICON, label: "settings" },
} as const satisfies Record<
  (typeof BAR_TOOLS)[number],
  { icon: IconDrawing; label: keyof BarSkeletonCopy }
>;

/** The bar for the tools, or an empty string when it draws no button, as the live chrome draws no bar. */
function barHtml(copy: BarSkeletonCopy, tools: ReadonlySet<MapTool>): string {
  const buttons = BAR_TOOLS.filter((tool) => tools.has(tool)).map((tool) =>
    barButtonHtml(
      copy[BAR_BUTTONS[tool].label] as string,
      BAR_BUTTONS[tool].icon,
    ),
  );
  if (commandsInBar(tools) && copy.commands !== undefined) {
    buttons.push(
      barButtonHtml(
        copy.commands,
        COMMAND_ICON,
        tools.has("search") ? toolBar.commandsLeftOutWhenWide : undefined,
      ),
    );
  }
  if (buttons.length === 0) {
    return "";
  }
  return element(
    "div",
    {
      "data-skeleton": "bar",
      class: `${surface({ variant: "floating", radius: "control" })} ${toolBar.bar}`,
    },
    element("div", { class: toolBar.barScroller }, buttons.join("")),
  );
}

function endStackHtml(copy: EndStackSkeletonCopy, locate: boolean): string {
  const zoom = controlGroupHtml("zoom", copy.zoomControls, [
    buttonHtml({ label: copy.zoomIn, icon: PLUS_ICON }),
    buttonHtml({ label: copy.zoomOut, icon: MINUS_ICON }),
  ]);
  return element(
    "div",
    { class: endStack.skeletonStack, "data-skeleton": "end-stack" },
    (locate
      ? controlGroupHtml("controls", copy.controls, [
          buttonHtml({ label: copy.locate, icon: GPS_FIX_ICON }),
        ])
      : "") + element("div", { class: endStack.skeletonZoom }, zoom),
  );
}

function creditsHtml(label: string): string {
  return element(
    "div",
    { class: attribution.root, "data-skeleton": "credits" },
    buttonHtml({
      label,
      icon: INFO_ICON,
      compact: true,
      className: attribution.onMapIcon,
    }),
  );
}

/** A slot of the chrome, or nothing when it holds nothing, as the live chrome draws no wrapper for an empty slot. */
function slotHtml(name: string, className: string, content: string): string {
  return content === ""
    ? ""
    : element("div", { class: className, "data-skeleton-slot": name }, content);
}

/**
 * The server-rendered stand-in for the chrome element, as a string of HTML: the
 * search pill, the bar, the map controls, the zoom group on a device with a
 * fine pointer and the credits button, those of them that the `tools` list
 * names, each in the slot and grid the live chrome uses, so the live chrome replaces it in the same boxes. A host writes the
 * string into its page over the map's background colour, as the first paint
 * before the map mounts (inside a wrapper that takes no box of its own,
 * `display: contents`, when the host sets it as HTML).
 *
 * @remarks It is a pure function of its options: no browser global,
 *   no provider, no custom element, so a server renders it. Every word is
 *   escaped (`&`, `<`, `>`, `"` and `'`) whatever the catalogue holds, and the
 *   class names, icon paths and attribute names come from this package, so the
 *   string holds no markup but its own. It is decorative: `aria-hidden` and
 *   `inert`, so nobody can focus a control that does nothing yet. It reuses
 *   the chrome's grid, padding and slot classes, and the real controls' own
 *   classes. The layout (bottom sheet or side panel) follows a media query
 *   built from the constants `chooseLayout` uses, because the server cannot
 *   measure the container. It writes no `style` attribute (production CSP is
 *   `style-src 'self'`) and no script, and is the same in light and dark
 *   themes because it uses only theme tokens. Its styles are in the package's
 *   `styles.css`.
 */
export function chromeSkeletonHtml(options: ChromeSkeletonOptions): string {
  const { copy } = options;
  const tools = toolsOf(options);
  const bar = barHtml(copy.bar, tools);
  return element(
    "div",
    {
      class: styles.skeletonRoot,
      "data-bar": bar === "" ? "false" : "true",
      "data-testid": "chrome-skeleton",
      "aria-hidden": "true",
      inert: true,
    },
    slotHtml(
      "top-start",
      styles.topStart,
      tools.has("search")
        ? searchPillHtml(
            copy.search,
            commandsInPill(tools) ? copy.bar.commands : undefined,
            hasBarTools(tools),
          )
        : "",
    ) +
      slotHtml("bar", styles.skeletonBar, bar) +
      slotHtml(
        "end-stack",
        styles.endStack,
        endStackHtml(copy.endStack, tools.has("locate")),
      ) +
      slotHtml("bottom-end", styles.bottomEnd, creditsHtml(copy.credits)),
  );
}
