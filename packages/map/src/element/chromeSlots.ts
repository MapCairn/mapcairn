// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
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
  type ChromeState,
  creditsContent,
  type EndStackProps,
  endStackContent,
  endStackHeightOf,
  type MapReadoutProps,
  readoutFor,
} from "../chrome";
import type { FocusTargets } from "../chrome/focusTargets";
import type { SheetGroup } from "../controller/surfaces";
import type { MapController, MapControllerState } from "../controller/types";
import type { MapContextValue } from "../host";
import { landmarkName } from "../host/useLandmarkName";
import type { DataLayers, MapKeyProps } from "../layers";
import { identifyStatusProps } from "../layers/identifyStatus";
import { mapKeyContent } from "../layers/mapKeyContent";
import { memoLast } from "../lit/memoLast";
import type {
  DrawToolbarProps,
  MeasureToolbarProps,
  SearchPillProps,
  TourCardProps,
  UseDirections,
  UseDraw,
  UseLocate,
  UseMeasure,
} from "../tools";
import { drawToolbarContent } from "../tools/DrawToolbar/drawToolbarContent";
import { measureToolbarContent } from "../tools/MeasureToolbar/measureToolbarContent";
import { searchPillContent } from "../tools/SearchPill/searchPillContent";
import type { Announce, StatusMessageProps } from "../ui";
import { type Banner, bannerOf } from "./bannerChoice";
import { connectionRetry } from "./connectionRetry";
import type { HostText } from "./hostText";
import type { TourParts } from "./mountedTour";
import { routeCredits } from "./routeCredits";
import { showResult } from "./showResult";
import type { MapTool } from "./tools";

/** What the words of the chrome's parts are made from, kept while it is the same so a part does not draw again for a new object. */
export interface ChromeWords {
  readonly endStack: ReturnType<typeof endStackContent>;
  readonly credits: ReturnType<typeof creditsContent>;
  readonly measure: ReturnType<typeof measureToolbarContent>;
  readonly draw: ReturnType<typeof drawToolbarContent>;
  readonly search: ReturnType<typeof searchPillContent>;
  readonly key: ReturnType<typeof mapKeyContent>;
}

/** The memos for one map's {@link ChromeWords}. */
export interface ChromeWordsMemo {
  /** The words for these inputs, a new object only when one differs from the last call. */
  words(inputs: WordsInputs): ChromeWords;
  /** The chrome's size as the map key reads it, the same object until the chrome changes size. */
  viewport(width: number, height: number): KeyViewport;
}

/** The size of the chrome the map key reads once, as it starts. */
type KeyViewport = MapKeyProps["viewport"];

/** What {@link ChromeWords} are made from. */
export interface WordsInputs {
  readonly messages: MessageCatalogue;
  /** The map's label, which names each landmark. */
  readonly label: string | undefined;
  readonly basemap: ReturnType<BasemapCatalogue["resolve"]>;
  readonly credits: DataLayers["credits"];
  readonly creditsLink: HostText["creditsLink"];
  readonly layers: DataLayers["layers"];
}

/** Makes the memos for one map's words, which the owner keeps for as long as the map lasts. */
export function createChromeWords(): ChromeWordsMemo {
  const endStack = memoLast<ChromeWords["endStack"]>();
  const credits = memoLast<ChromeWords["credits"]>();
  const measure = memoLast<ChromeWords["measure"]>();
  const draw = memoLast<ChromeWords["draw"]>();
  const search = memoLast<ChromeWords["search"]>();
  const key = memoLast<ChromeWords["key"]>();
  const viewport = memoLast<KeyViewport>();
  return {
    viewport: (width, height) =>
      viewport([width, height], () => ({ width, height })),
    words: (inputs) => {
      const { messages, label } = inputs;
      return {
        endStack: endStack([messages, label], () =>
          endStackContent(
            messages,
            landmarkName(messages, "chrome.endStack.label", label),
          ),
        ),
        credits: credits(
          [inputs.basemap, inputs.credits, inputs.creditsLink, messages, label],
          () =>
            creditsContent({
              basemap: inputs.basemap,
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
        measure: measure([messages, label], () =>
          measureToolbarContent(
            messages,
            landmarkName(messages, "tools.measure.region", label),
          ),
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
  readonly suggestionProvider: SuggestionProvider | undefined;
  readonly focus: FocusTargets;
  readonly layers: DataLayers;
  readonly measure: UseMeasure;
  readonly draw: UseDraw;
  readonly directions: UseDirections;
  readonly locate: UseLocate;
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
  readonly tour: TourParts;
  /** Says the engine notice's button was pressed, for the page to act on. */
  readonly onNoticeAction: () => void;
  /** Zooms the map one step, and has it announced. */
  readonly zoomBy: (direction: "in" | "out") => void;
  readonly words: ChromeWords;
  /** The chrome's size for the map key, from {@link ChromeWordsMemo.viewport}. */
  readonly viewport: ChromeWordsMemo["viewport"];
}

/** One thing drawn in the bottom centre. */
export type BottomCentreUse =
  | { readonly kind: "banner"; readonly banner: Banner }
  | { readonly kind: "measure"; readonly props: MeasureToolbarProps }
  | {
      readonly kind: "identify";
      readonly props: StatusMessageProps;
    }
  | { readonly kind: "draw"; readonly props: DrawToolbarProps };

/**
 * What each slot of one mounted map's chrome is given. A part whose values
 * depend on what the chrome measured is a function of the session's state, so
 * whoever draws the chrome gives it the state it is drawing.
 */
export interface ChromeSlots {
  /** The tour card, given whether its slot is hidden, or null when there is none. */
  readonly tour: ((state: ChromeState) => TourCardProps) | null;
  /** The map key, or undefined when the page gave no layers. */
  readonly mapKey: ((state: ChromeState) => MapKeyProps) | undefined;
  readonly topStart: SearchPillProps | undefined;
  readonly endStack: (state: ChromeState) => EndStackProps;
  readonly bottomStart: (state: ChromeState) => MapReadoutProps;
  readonly bottomEnd: AttributionProps;
  /** What the bottom centre draws, in order, or null when it draws nothing. */
  readonly bottomCentre: readonly BottomCentreUse[] | null;
}

/** The sheet's title, by what it holds. */
const SHEET_TITLES = {
  "map-options": "app.sheetTitle.mapOptions",
  settings: "app.sheetTitle.settings",
  directions: "app.sheetTitle.directions",
} as const satisfies Readonly<Record<SheetGroup, MessageKey>>;

/**
 * The title of the sheet, named for the map when it has a label. Without the
 * Map options tool the Map options group is the draw tool's Shapes section
 * alone, which takes the name of the button that opens it, so the title and
 * the section's heading are not one name twice.
 */
export function sheetTitleOf(
  group: SheetGroup,
  hasMapOptions: boolean,
  messages: MessageCatalogue,
  label: string | undefined,
): string {
  const key =
    group === "map-options" && !hasMapOptions
      ? ("tools.draw.shapesAndExport" as const)
      : SHEET_TITLES[group];
  const title = messages.t(key, {});
  return label ? `${title} (${label})` : title;
}

/** Whether anything is to be shown in the bottom centre: a banner, a toolbar or the lookup's status. */
function showsBottomCentre(
  { banner, measuring, drawing }: MapControllerState,
  lookingUp: boolean,
): boolean {
  return banner !== null || measuring || drawing || lookingUp;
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
  if (!showsBottomCentre(state, lookingUp)) {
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
  if (state.measuring) {
    uses.push({
      kind: "measure",
      props: {
        content: words.measure,
        direction,
        measure: inputs.measure,
        onAddPointAtCentre: controller.addPointAtCentre,
        onDone: controller.finishMeasure,
      },
    });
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
  readonly directions: UseDirections;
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

/**
 * What each slot of one mounted map's chrome is given, from what the owner
 * read. It is a plain function: it reads no hook, no context and no DOM.
 */
export function chromeSlots(inputs: ChromeSlotInputs): ChromeSlots {
  const {
    controller,
    state,
    tools,
    map,
    messages,
    announce,
    reducedMotion,
    finePointer,
    words,
    tour,
    ids,
  } = inputs;
  const hasMapOptions = tools.has("map-options");
  const { measuring, drawing } = state;
  const { card } = tour;
  const showPick = (result: SearchResult) => {
    if (map.adapter) {
      showResult(map.adapter, result);
    }
  };
  return {
    tour: card ? (chrome) => ({ ...card, hidden: chrome.tourHidden }) : null,
    mapKey: inputs.hasLayers
      ? (chrome) => ({
          content: words.key,
          idPrefix: ids.key,
          viewport: inputs.viewport(chrome.width, chrome.height),
        })
      : undefined,
    topStart: tools.has("search")
      ? {
          content: words.search,
          messages,
          announce,
          searchProvider: inputs.searchProvider,
          suggestionProvider: inputs.suggestionProvider,
          focus: inputs.focus,
          onSelect: showPick,
          onFocus: controller.searchFocused,
          onBlur: controller.searchBlurred,
        }
      : undefined,
    endStack: (chrome) => ({
      availableHeight: endStackHeightOf(chrome),
      focus: inputs.focus,
      content: words.endStack,
      zoomButtons: inputs.zoomButtons,
      finePointer,
      bearing: map.view.bearing,
      onResetBearing: () => map.adapter?.resetBearing(),
      mapOptionsOpen: state.mapOptionsOpen,
      mapOptionsControls: ids.sheet,
      onMapOptions: hasMapOptions ? controller.toggleMapOptions : undefined,
      settingsOpen: state.settingsOpen,
      settingsControls: ids.sheet,
      onSettings: tools.has("settings") ? controller.toggleSettings : undefined,
      measuring,
      onMeasure: tools.has("measure") ? controller.toggleMeasure : undefined,
      directions: tools.has("directions")
        ? {
            active: state.directionsOpen,
            controls: ids.sheet,
            onToggle: controller.toggleDirections,
          }
        : undefined,
      drawing,
      onDraw: tools.has("draw") ? controller.toggleDraw : undefined,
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
      introHeld: tour.holdsCredits,
    },
    bottomCentre: bottomCentreOf(inputs),
  };
}
