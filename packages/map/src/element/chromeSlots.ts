// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  AttributionEntry,
  BasemapCatalogue,
  LatLng,
  MessageCatalogue,
  MessageKey,
  ReadingDirection,
  SearchProvider,
  SearchResult,
  SuggestionProvider,
  UnitSystem,
} from "@mapcairn/core";
import {
  type AttributionProps,
  type BottomCentreUse,
  type ChromeState,
  creditsContent,
  type EndStackProps,
  endStackContent,
  endStackHeightOf,
  type MapReadoutProps,
  readoutFor,
  type ToolBarProps,
  toolBarContent,
} from "../chrome";
import type { FocusTargets } from "../chrome/focusTargets";
import {
  commandsInBar,
  commandsInPill,
  hasBarTools,
} from "../chrome/ToolBar/barLayout";
import type { SheetGroup } from "../controller/surfaces";
import type { MapController, MapControllerState } from "../controller/types";
import type { MapContextValue } from "../host";
import { landmarkName } from "../host/landmarkName";
import type { DataLayers, MapKeyProps } from "../layers";
import { identifyStatusProps } from "../layers/identifyStatus";
import { mapKeyContent } from "../layers/mapKeyContent";
import { memoLast } from "../lit/memoLast";
import type { PaletteShortcut } from "../palette/paletteShortcut";
import type {
  DirectionsView,
  DrawView,
  LocateView,
  SearchPillProps,
} from "../tools";
import { drawToolbarContent } from "../tools/DrawToolbar/drawToolbarContent";
import { locateStatusProps } from "../tools/locate/locateStatus";
import { searchPillContent } from "../tools/SearchPill/searchPillContent";
import type { Announce } from "../ui";
import { bannerOf } from "./bannerChoice";
import { connectionRetry } from "./connectionRetry";
import type { HostText } from "./hostText";
import { routeCredits } from "./routeCredits";
import { showResult } from "./showResult";
import type { MapTool } from "./tools";

/** What the words of the chrome's parts are made from, kept while it is the same so a part does not draw again for a new object. */
export interface ChromeWords {
  readonly endStack: ReturnType<typeof endStackContent>;
  readonly bar: ReturnType<typeof toolBarContent>;
  readonly credits: ReturnType<typeof creditsContent>;
  readonly draw: ReturnType<typeof drawToolbarContent>;
  readonly search: ReturnType<typeof searchPillContent>;
  readonly key: ReturnType<typeof mapKeyContent>;
}

/** The memos for one map's {@link ChromeWords}. */
export interface ChromeWordsMemo {
  /** The words for these inputs, a new object only when one differs from the last call. */
  words(inputs: WordsInputs): ChromeWords;
}

/** What {@link ChromeWords} are made from. */
export interface WordsInputs {
  readonly messages: MessageCatalogue;
  /** The map's label, which names each landmark. */
  readonly label: string | undefined;
  readonly basemap: ReturnType<BasemapCatalogue["resolve"]>;
  /** The credits the map adapter declares for its engine. */
  readonly engineCredits: readonly AttributionEntry[];
  readonly credits: DataLayers["credits"];
  readonly creditsLink: HostText["creditsLink"];
  /** The layers that are on, top of the map first, which the map key lists in that order. */
  readonly layers: DataLayers["order"];
}

/** Makes the memos for one map's words, which the owner keeps for as long as the map lasts. */
export function createChromeWords(): ChromeWordsMemo {
  const endStack = memoLast<ChromeWords["endStack"]>();
  const bar = memoLast<ChromeWords["bar"]>();
  const credits = memoLast<ChromeWords["credits"]>();
  const draw = memoLast<ChromeWords["draw"]>();
  const search = memoLast<ChromeWords["search"]>();
  const key = memoLast<ChromeWords["key"]>();
  return {
    words: (inputs) => {
      const { messages, label } = inputs;
      return {
        endStack: endStack([messages, label], () =>
          endStackContent(
            messages,
            landmarkName(messages, "chrome.endStack.label", label),
          ),
        ),
        bar: bar([messages, label], () =>
          toolBarContent(
            messages,
            landmarkName(messages, "chrome.bar.label", label),
          ),
        ),
        credits: credits(
          [
            inputs.basemap,
            inputs.engineCredits,
            inputs.credits,
            inputs.creditsLink,
            messages,
            label,
          ],
          () =>
            creditsContent({
              basemap: inputs.basemap,
              engineCredits: inputs.engineCredits,
              layerCredits: inputs.credits,
              aboutLink: inputs.creditsLink,
              messages,
              regionName: landmarkName(
                messages,
                "chrome.attribution.label",
                label,
              ),
            }),
        ),
        draw: draw([messages, label], () =>
          drawToolbarContent(
            messages,
            landmarkName(messages, "tools.draw.region", label),
          ),
        ),
        search: search([messages, label], () =>
          searchPillContent(
            messages,
            landmarkName(messages, "tools.search.label", label),
          ),
        ),
        key: key([inputs.layers, messages], () =>
          mapKeyContent(inputs.layers, messages),
        ),
      };
    },
  };
}

/** What the slots of one mounted map's chrome are made from. */
export interface ChromeSlotInputs {
  readonly controller: MapController;
  /** What the controller says: the surfaces, the tools in use and the banners. */
  readonly state: MapControllerState;
  readonly basemaps: BasemapCatalogue;
  readonly tools: ReadonlySet<MapTool>;
  /** Whether the page gave layers, for the map key. */
  readonly hasLayers: boolean;
  readonly map: MapContextValue;
  /** The words and links the page gave, resolved. */
  readonly text: HostText;
  readonly messages: MessageCatalogue;
  readonly announce: Announce;
  readonly reducedMotion: boolean;
  readonly finePointer: boolean;
  /** The zoom buttons setting: true always, false never, null follows the device. */
  readonly zoomButtons: boolean | null;
  readonly units: UnitSystem;
  /** What the routing provider says it credits, or undefined without a provider. */
  readonly routingCredits: unknown;
  readonly searchProvider: SearchProvider;
  /** Whether the device says it is online, which words a search that got no answer. */
  readonly online: boolean;
  readonly suggestionProvider: SuggestionProvider | undefined;
  readonly focus: FocusTargets;
  readonly layers: DataLayers;
  readonly draw: DrawView;
  readonly directions: DirectionsView;
  readonly locate: LocateView;
  /** Where the pointer is over the map, or null when it is not. */
  readonly cursor: LatLng | null;
  /** Says the pointer has left the map and the readout. */
  readonly onCursorLeave: () => void;
  readonly direction: ReadingDirection;
  /** The ids the parts name each other by: the sheet, the credits region and the key. */
  readonly ids: {
    readonly sheet: string;
    readonly credits: string;
    readonly key: string;
  };
  /** A tap's lookup is taking time. */
  readonly lookingUp: boolean;
  /** A locate request is taking time. */
  readonly findingLocation: boolean;
  /** Says the engine notice's button was pressed, for the page to act on. */
  readonly onNoticeAction: () => void;
  /** The palette's shortcut, which the Commands button names. */
  readonly shortcut: PaletteShortcut;
  /** Opens the command palette, for the Commands button. */
  readonly onOpenCommands: () => void;
  /** Zooms the map one step, and has it announced. */
  readonly zoomBy: (direction: "in" | "out") => void;
  readonly words: ChromeWords;
}

export type { BottomCentreUse };

/**
 * What each slot of one mounted map's chrome is given. A part whose values
 * depend on what the chrome measured is a function of the session's state, so
 * whoever draws the chrome gives it the state it is drawing.
 */
export interface ChromeSlots {
  /** The map key, or undefined when the page gave no layers. */
  readonly mapKey: ((state: ChromeState) => MapKeyProps) | undefined;
  readonly topStart: SearchPillProps | undefined;
  /** The bar of tool buttons, or undefined when the map names none of its tools. */
  readonly bar: ToolBarProps | undefined;
  readonly endStack: (state: ChromeState) => EndStackProps;
  readonly bottomStart: (state: ChromeState) => MapReadoutProps;
  readonly bottomEnd: AttributionProps;
  /** What the bottom centre draws, in order, or null when it draws nothing. */
  readonly bottomCentre: readonly BottomCentreUse[] | null;
}

/** The sheet's title, by what it holds. */
const SHEET_TITLES = {
  "map-options": "app.sheetTitle.layers",
  settings: "app.sheetTitle.settings",
  shapes: "tools.draw.shapesAndExport",
  directions: "app.sheetTitle.directions",
} as const satisfies Readonly<Record<SheetGroup, MessageKey>>;

/**
 * The title of the sheet, named for the map when it has a label. The Shapes
 * sheet takes the name of the draw tool's button that opens it, so the title
 * and the section's heading are not one name twice.
 */
export function sheetTitleOf(
  group: SheetGroup,
  messages: MessageCatalogue,
  label: string | undefined,
): string {
  const title = messages.t(SHEET_TITLES[group], {});
  return label ? `${title} (${label})` : title;
}

/** Whether anything is to be shown in the bottom centre: a banner, a toolbar or a line about a wait. */
function showsBottomCentre({
  state: { banner, drawing },
  lookingUp,
  findingLocation,
}: ChromeSlotInputs): boolean {
  return banner !== null || drawing || lookingUp || findingLocation;
}

/** What the bottom centre draws, from what is in use. */
function bottomCentreOf(
  inputs: ChromeSlotInputs,
): readonly BottomCentreUse[] | null {
  const {
    controller,
    state,
    map,
    messages,
    locate,
    layers,
    lookingUp,
    words,
    direction,
  } = inputs;
  if (!showsBottomCentre(inputs)) {
    return null;
  }
  const { t } = messages;
  const retryEverything = connectionRetry({
    tileError: map.tileError,
    layers: layers.layers,
    retryTiles: map.retry,
    retryLayer: layers.retry,
    done: controller.dismissConnectionNotice,
  });
  const banner = bannerOf({
    controller,
    banners: state.banners,
    banner: state.banner,
    basemapFailure: state.basemapFailure,
    locate,
    messages,
    onRetryTiles: map.retry,
    onRetryEverything: retryEverything,
    engineNotice: inputs.text.engineNotice,
    onNoticeAction: inputs.onNoticeAction,
    focusFallback: map.focusMap,
  });
  const uses: BottomCentreUse[] = [];
  if (banner) {
    uses.push({ kind: "banner", banner });
  }
  if (lookingUp) {
    uses.push({
      kind: "identify",
      props: identifyStatusProps({
        message: t("layers.identify.lookingUp", {}),
        dismissLabel: t("ui.dismiss", {}),
        focusFallback: map.focusMap,
        onCancel: layers.cancelIdentify,
      }),
    });
  }
  if (inputs.findingLocation) {
    uses.push({
      kind: "locating",
      props: locateStatusProps({
        message: locate.message,
        dismissLabel: t("ui.dismiss", {}),
        focusFallback: map.focusMap,
        onCancel: locate.cancel,
      }),
    });
  }
  if (state.drawing) {
    uses.push({
      kind: "draw",
      props: {
        focus: inputs.focus,
        content: words.draw,
        messages,
        direction,
        draw: inputs.draw,
        onDone: controller.finishDraw,
        onOpenShapes: controller.openShapes,
      },
    });
  }
  return uses;
}

/** The credits a map shows: the layers', and the routing provider's while a route is drawn. */
export function creditsOf(inputs: {
  readonly directions: DirectionsView;
  readonly routingCredits: unknown;
  readonly messages: MessageCatalogue;
  readonly layers: DataLayers;
}): DataLayers["credits"] {
  return inputs.directions.result
    ? routeCredits(
        inputs.routingCredits,
        inputs.messages,
        inputs.layers.credits,
      )
    : inputs.layers.credits;
}

/** The slots that read the view and the pointer, which a pan, a zoom or a pointer move changes while nothing else does. */
export type ViewSlots = Pick<
  ChromeSlots,
  "endStack" | "bottomStart" | "bottomEnd"
>;

/**
 * The end stack, the readout and the credits, from what the owner read. A pan
 * or a zoom changes only the view, and a pointer move only the cursor, so the
 * chrome asks for these three again without building the rest.
 */
export function viewSlots(inputs: ChromeSlotInputs): ViewSlots {
  const { tools, map, messages, reducedMotion, finePointer, words, ids } =
    inputs;
  return {
    endStack: (chrome) => ({
      availableHeight: endStackHeightOf(chrome),
      focus: inputs.focus,
      content: words.endStack,
      zoomButtons: inputs.zoomButtons,
      finePointer,
      bearing: map.view.bearing,
      onResetBearing: () => map.adapter?.resetBearing(),
      locating: inputs.locate.state === "locating",
      onLocate: tools.has("locate") ? inputs.locate.locate : undefined,
      canZoomIn: map.canZoomIn,
      canZoomOut: map.canZoomOut,
      onZoomIn: () => inputs.zoomBy("in"),
      onZoomOut: () => inputs.zoomBy("out"),
    }),
    bottomStart: (chrome) => {
      const readout = readoutFor(chrome.layout, finePointer, inputs.cursor);
      return {
        messages,
        landmarkName: landmarkName(messages, "chrome.readout.label", map.label),
        adapter: map.adapter,
        view: map.view,
        hostElement: map.hostElement,
        reducedMotion,
        units: inputs.units,
        latlng: readout.latlng,
        showZoom: readout.showZoom,
        onCursorLeave: inputs.onCursorLeave,
      };
    },
    bottomEnd: {
      content: words.credits,
      regionId: ids.credits,
      started: map.adapter !== null,
      view: map.view,
      reducedMotion,
      onUserZoom: map.onUserZoom,
      onCursorLeave: inputs.onCursorLeave,
    },
  };
}

/**
 * The Commands button's shortcut and opener. The search pill draws the button
 * when the map has search. The bar draws it too, for a chrome too narrow for
 * the pill to keep its placeholder beside it, whenever the bar has other
 * tools to draw (a bar of only Commands would be empty at the other widths),
 * and draws it alone when the map has no search.
 */
function commandsOf(inputs: ChromeSlotInputs) {
  return {
    keyShortcuts: inputs.shortcut.keyShortcuts,
    onOpen: inputs.onOpenCommands,
  };
}

/**
 * The bar of tool buttons: the tools the map names that open a panel or turn a
 * tool on, in the bar's order. Undefined when it names none of them, so the
 * chrome draws no bar.
 */
function barOf(inputs: ChromeSlotInputs): ToolBarProps | undefined {
  const { controller, state, tools, words, ids } = inputs;
  const layers = tools.has("layers")
    ? {
        open: state.mapOptionsOpen,
        controls: ids.sheet,
        onToggle: controller.toggleMapOptions,
      }
    : undefined;
  const directions = tools.has("directions")
    ? {
        open: state.directionsOpen,
        controls: ids.sheet,
        onToggle: controller.toggleDirections,
      }
    : undefined;
  const draw = tools.has("draw")
    ? { open: state.drawing, onToggle: controller.toggleDraw }
    : undefined;
  const settings = tools.has("settings")
    ? {
        open: state.settingsOpen,
        controls: ids.sheet,
        onToggle: controller.toggleSettings,
      }
    : undefined;
  const commands = commandsInBar(tools)
    ? { ...commandsOf(inputs), inPill: tools.has("search") }
    : undefined;
  if (!layers && !directions && !draw && !settings && !commands) {
    return undefined;
  }
  return {
    focus: inputs.focus,
    content: words.bar,
    layers,
    directions,
    draw,
    settings,
    commands,
  };
}

/**
 * What each slot of one mounted map's chrome is given, from what the owner
 * read. It is a plain function: it reads only what it is given, and no DOM.
 */
export function chromeSlots(inputs: ChromeSlotInputs): ChromeSlots {
  const { controller, tools, map, messages, announce, words, ids } = inputs;
  const showPick = (result: SearchResult) => {
    if (tools.has("layers")) {
      controller.markPlace(result.centre);
    }
    if (map.adapter) {
      showResult(map.adapter, result);
    }
  };
  return {
    mapKey: inputs.hasLayers
      ? (chrome) => ({
          content: words.key,
          idPrefix: ids.key,
          viewport: { width: chrome.width, height: chrome.height },
        })
      : undefined,
    topStart: tools.has("search")
      ? {
          content: words.search,
          messages,
          announce,
          searchProvider: inputs.searchProvider,
          online: inputs.online,
          suggestionProvider: inputs.suggestionProvider,
          focus: inputs.focus,
          onSelect: showPick,
          onClear: tools.has("layers")
            ? (result) => controller.clearPlace(result.centre)
            : undefined,
          request: inputs.state.searchRequest,
          onRequestTaken: controller.searchTaken,
          onFocus: controller.searchFocused,
          onBlur: controller.searchBlurred,
          commands: commandsInPill(tools)
            ? { ...commandsOf(inputs), fallsBackToBar: hasBarTools(tools) }
            : undefined,
        }
      : undefined,
    bar: barOf(inputs),
    ...viewSlots(inputs),
    bottomCentre: bottomCentreOf(inputs),
  };
}
