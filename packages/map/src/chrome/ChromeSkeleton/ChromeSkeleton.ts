// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import {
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
  /** The Map options button's name. */
  readonly mapOptions: string;
  /** The Directions button's name, used only when the skeleton draws it. */
  readonly directions: string;
  /** The Draw shapes button's name, used only when the skeleton draws it. */
  readonly draw: string;
  /** The Locate me button's name. */
  readonly locate: string;
  /** The Settings button's name. */
  readonly settings: string;
  /**
   * The name the Measure button had. The skeleton draws no such button, so it
   * is ignored.
   *
   * @deprecated The map measures in Draw. The field is ignored, and is removed in a later release; delete it from the copy.
   */
  readonly measure?: string;
  /** The name of the group of zoom buttons. */
  readonly zoomControls: string;
  /** The Zoom in button's name. */
  readonly zoomIn: string;
  /** The Zoom out button's name. */
  readonly zoomOut: string;
}

/** The words of every control {@link chromeSkeletonHtml} draws, in the host's default language. */
export interface ChromeSkeletonCopy {
  /** The words of the search pill's placeholder. */
  readonly search: SearchPillSkeletonCopy;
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
    endStack: {
      controls: t("chrome.endStack.controls", {}),
      mapOptions: t("chrome.endStack.mapOptions", {}),
      directions: t("chrome.endStack.directions", {}),
      draw: t("chrome.endStack.draw", {}),
      locate: t("chrome.endStack.locate", {}),
      settings: t("chrome.endStack.settings", {}),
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
   * Draws the Directions button, which the live chrome shows when the host
   * offers directions, so the controls are in their final places on first paint.
   */
  readonly directions?: boolean;
  /** Draws the Draw shapes button, so the skeleton matches a host whose live chrome offers drawing. */
  readonly draw?: boolean;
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

/** The icon as the live controls draw it: decorative, at the system size, one path. */
function iconHtml({ viewBox, path }: IconDrawing): string {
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
      class: `${iconClass} ${iconSlot}`,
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

function searchPillHtml({ placeholder, searchLabel }: SearchPillSkeletonCopy) {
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

function endStackHtml(
  copy: EndStackSkeletonCopy,
  directions: boolean,
  draw: boolean,
): string {
  const controls = [
    buttonHtml({ label: copy.mapOptions, icon: STACK_ICON }),
    ...(directions
      ? [buttonHtml({ label: copy.directions, icon: PATH_ICON })]
      : []),
    ...(draw ? [buttonHtml({ label: copy.draw, icon: POLYGON_ICON })] : []),
    buttonHtml({ label: copy.locate, icon: GPS_FIX_ICON }),
    buttonHtml({ label: copy.settings, icon: GEAR_ICON }),
  ];
  const zoom = controlGroupHtml("zoom", copy.zoomControls, [
    buttonHtml({ label: copy.zoomIn, icon: PLUS_ICON }),
    buttonHtml({ label: copy.zoomOut, icon: MINUS_ICON }),
  ]);
  return element(
    "div",
    { class: endStack.skeletonStack, "data-skeleton": "end-stack" },
    controlGroupHtml("controls", copy.controls, controls) +
      element("div", { class: endStack.skeletonZoom }, zoom),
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

/**
 * The server-rendered stand-in for the chrome element, as a string of HTML: the
 * search pill, the map controls, the zoom group on a device with a fine
 * pointer and the credits button, each in the slot and grid the live chrome
 * uses, so the live chrome replaces it in the same boxes. A host writes the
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
export function chromeSkeletonHtml({
  copy,
  directions = false,
  draw = false,
}: ChromeSkeletonOptions): string {
  return element(
    "div",
    {
      class: styles.skeletonRoot,
      "data-testid": "chrome-skeleton",
      "aria-hidden": "true",
      inert: true,
    },
    element(
      "div",
      { class: styles.topStart, "data-skeleton-slot": "top-start" },
      searchPillHtml(copy.search),
    ) +
      element(
        "div",
        { class: styles.endStack, "data-skeleton-slot": "end-stack" },
        endStackHtml(copy.endStack, directions, draw),
      ) +
      element(
        "div",
        { class: styles.bottomEnd, "data-skeleton-slot": "bottom-end" },
        creditsHtml(copy.credits),
      ),
  );
}
