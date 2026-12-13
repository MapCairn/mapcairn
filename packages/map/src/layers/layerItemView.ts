// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  canSaveFeatures,
  type DefinitionText,
  dateTimeRange,
  describeChosenTime,
  describeTilesSlow,
  describeTilesUnavailable,
  describeTilesWrongFormat,
  describeZoomIn,
  describeZoomOut,
  type FormatterRegistry,
  formatLocale,
  formatMessage,
  formatTemplate,
  isControlEnabled,
  isFeedLayer,
  type LayerControlDefinition,
  type LayerDefinition,
  type LegendEntry,
  legendFor,
  loadsFeatures,
  type MessageCatalogue,
  resolveDateBound,
  resolveLayerTemplate,
  resolveText,
} from "@mapcairn/core";
import { answersTap } from "./answersTap";
import { type DateTimeContent, dateTimeContent } from "./dateTimeContent";
import { featureGlyphSpec, type GlyphSpec } from "./glyphSpec";
import type { LayerStatus } from "./layerStatus";
import type { DataLayerState } from "./layerTypes";
import {
  type SaveFeaturesContent,
  saveFeaturesContent,
} from "./saveFeaturesContent";

/** How many rows the list shows before "Show all". */
export const LIST_PAGE = 50;

/** The largest radius a marker in a list row is drawn at. */
const ROW_MARKER_MAX_RADIUS = 8;

/** The most a slider's value is rounded to: three places for a range. */
const RANGE_PRECISION = 1000;

/** The same for an opacity: two places. */
const OPACITY_PRECISION = 100;

/** The least an opacity can be, so a layer never vanishes. */
const OPACITY_MIN = 0.1;

/** The opacity slider's step. */
const OPACITY_STEP = 0.05;

/** What a layer's status line says, and how it is drawn. */
export type StatusView =
  /** Plain words: loading, the update time, a zoom limit or an empty result. */
  | { readonly kind: "plain"; readonly text: string }
  /** Still waiting for imagery, beside an hourglass. */
  | { readonly kind: "waiting"; readonly text: string }
  /** Something is wrong with the imagery, beside a warning icon, with no way to retry. */
  | { readonly kind: "problem"; readonly text: string }
  /** A failed load, beside a warning icon, with a Try again button. */
  | {
      readonly kind: "error";
      readonly text: string;
      readonly tryAgain: string;
    };

/** One choice of a segmented control. */
export interface ChoiceView {
  readonly value: string;
  readonly label: string;
}

/** What a slider shows and reports: its range, the readout and the text a move reports. */
export interface SliderView {
  readonly kind: "slider";
  readonly id: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly disabled: boolean;
  /** The readout for a value. */
  readonly format: (value: number) => string;
  /** The value a move to this one reports, rounded to the slider's precision. */
  readonly report: (value: number) => string;
}

/** One control of a layer, as its kind draws it. */
export type ControlView =
  | {
      readonly kind: "segmented";
      readonly id: string;
      readonly label: string;
      readonly options: readonly ChoiceView[];
      readonly value: string;
      readonly disabled: boolean;
    }
  | {
      readonly kind: "switch";
      readonly id: string;
      readonly label: string;
      readonly description: string | undefined;
      readonly checked: boolean;
      readonly disabled: boolean;
    }
  | {
      readonly kind: "date";
      readonly id: string;
      readonly label: string;
      readonly min: string;
      readonly max: string;
      readonly value: string;
      readonly disabled: boolean;
    }
  | {
      readonly kind: "datetime";
      readonly id: string;
      readonly disabled: boolean;
      readonly content: DateTimeContent;
    }
  | SliderView;

/** One row of the list of features. */
export interface FeatureRowView {
  /** The feature's id. */
  readonly key: string;
  readonly title: string;
  /** The line under the title, or null when the template says nothing. */
  readonly secondary: string | null;
  /** How the map draws the feature. */
  readonly glyph: GlyphSpec;
}

/** The list of the features a feed layer has loaded. */
export interface FeatureListView {
  /** The disclosure's summary: how many are on the map. */
  readonly summary: string;
  /** The sort control's accessible name. */
  readonly sortLabel: string;
  /** The sort choices, or null when there is only one and no control is drawn. */
  readonly sorts: readonly ChoiceView[] | null;
  /** The chosen sort. */
  readonly sortId: string;
  /** The rows on show: a page, or all of them. */
  readonly rows: readonly FeatureRowView[];
  /** The words of "Show all N", or null when every row shows. */
  readonly more: string | null;
  /** The words a screen reader adds to each row: "show on map". */
  readonly showOnMap: string;
}

/** A layer's key, with its name. */
export interface KeyView {
  /** The list's accessible name. */
  readonly label: string;
  readonly entries: readonly LegendEntry[];
}

/**
 * The one disclosure that holds a layer's controls, key, hint, list of
 * features and downloads, so a layer that is on shows its switch, status line
 * and disclaimer and little else until a person asks.
 */
export interface DisclosureView {
  /** The summary's words. */
  readonly summary: string;
  /** The summary's accessible name: its words first, then the layer it is for. */
  readonly label: string;
  /** Whether it is open: the person's choice, or always while it is locked. */
  readonly open: boolean;
  /** Whether it stays open: a failed load is never only inside a closed disclosure. */
  readonly locked: boolean;
}

/** What a layer shows while it is on. */
export interface LayerDetailsView {
  readonly status: StatusView | null;
  readonly controls: readonly ControlView[];
  /** The key, or null for a layer whose definition has none. */
  readonly key: KeyView | null;
  /** The line that says a tap on the map gives details, or null. */
  readonly hint: string | null;
  /** The hazard note, drawn beside the status line and never inside the disclosure, or null when the layer has none or an earlier layer of its group says it. */
  readonly disclaimer: string | null;
  /** The list of features, or null when the layer has none to list. */
  readonly list: FeatureListView | null;
  /** The save buttons' words, or null when the layer offers none. */
  readonly save: SaveFeaturesContent | null;
  /** The disclosure around everything but the status line and the disclaimer, or null when the layer has nothing to put in it. */
  readonly disclosure: DisclosureView | null;
}

/** What one layer in the Layers section draws, in the active language. */
export interface LayerItemView {
  /** The layer's id, which the test ids are made from. */
  readonly id: string;
  /** The switch's label. */
  readonly name: string;
  /** The switch's description. */
  readonly description: string;
  readonly enabled: boolean;
  /** What the layer shows while it is on; null while it is off. */
  readonly details: LayerDetailsView | null;
}

/** What {@link layerItemView} reads. */
export interface LayerItemViewInput {
  readonly layer: DataLayerState;
  readonly messages: MessageCatalogue;
  /** Whether the device says it is online. */
  readonly online: boolean;
  /** The formatters the layer's list templates may name. */
  readonly formatters: FormatterRegistry;
  /** The clock's time, which the date bounds and a row's relative times read. */
  readonly now: number;
  /** Whether the list shows every row and not a page. */
  readonly showAll: boolean;
  /** Whether the person has opened the layer's disclosure. */
  readonly expanded: boolean;
  /** Whether an earlier layer of its group already shows the same disclaimer, so this one leaves it out. */
  readonly repeatsDisclaimer?: boolean;
}

/** The time of day a layer last updated, written for `locale`. */
function timeOfDay(updatedAt: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(updatedAt);
}

/** A share between 0 and 1 as a whole percentage. */
function percent(value: number): string {
  return `${Math.round(value * OPACITY_PRECISION)}%`;
}

/**
 * The words for a failed load. A failure that happened offline says so only
 * while the device is still offline: once the connection is back, "you are
 * offline" would be untrue, so it reads as the plain network failure.
 */
function errorText(
  status: Extract<LayerStatus, { kind: "error" }>,
  online: boolean,
  { t }: MessageCatalogue,
): string {
  switch (status.error) {
    case "network":
      return status.offline === true && !online
        ? t("layers.status.loadFailedOffline", {})
        : t("layers.status.loadFailedNetwork", {});
    case "unauthorised":
      return t("layers.status.loadFailedUnauthorised", {});
    case "rate-limited":
      return t("layers.status.loadFailedRateLimited", {});
    case "server":
      return t("layers.status.loadFailedServer", {});
    default:
      // `invalid`, and a kind added in a later release, as the port says.
      return t("layers.status.loadFailedInvalid", {});
  }
}

/** The plain words of the status line for a layer that is on, or null when it says none. */
function plainText(
  status: LayerStatus,
  emptyText: string,
  messages: MessageCatalogue,
): string | null {
  const { t } = messages;
  const locale = formatLocale(messages);
  switch (status.kind) {
    case "loading":
      return t("layers.status.loading", {});
    case "ready":
      return messages.plural(
        status.capped ? "layers.status.updatedCapped" : "layers.status.updated",
        {
          time: timeOfDay(status.updatedAt, locale),
          count: status.count,
        },
      );
    case "zoom-in":
      return formatMessage(messages, describeZoomIn(status.level));
    case "zoom-out":
      return formatMessage(messages, describeZoomOut(status.level));
    case "empty":
      return t("layers.status.updatedEmpty", {
        time: timeOfDay(status.updatedAt, locale),
        text: emptyText,
      });
    default:
      return null;
  }
}

/**
 * The status line of a layer that is on: its words and how they are drawn, or
 * null when it says nothing (the layer is on and waiting for its first draw).
 */
function statusView(
  layer: DataLayerState,
  online: boolean,
  messages: MessageCatalogue,
): StatusView | null {
  const { definition, status } = layer;
  const emptyText = loadsFeatures(definition)
    ? resolveText(messages, definition.emptyText)
    : "";
  const text = plainText(status, emptyText, messages);
  if (text) {
    return { kind: "plain", text };
  }
  switch (status.kind) {
    case "tiles-slow":
      return {
        kind: "waiting",
        text: formatMessage(messages, describeTilesSlow()),
      };
    case "tiles-unavailable":
      return {
        kind: "problem",
        text: formatMessage(
          messages,
          describeTilesUnavailable(
            describeChosenTime(definition, layer.controls),
          ),
        ),
      };
    case "tiles-format":
      return {
        kind: "problem",
        text: formatMessage(messages, describeTilesWrongFormat()),
      };
    case "error":
      return {
        kind: "error",
        text: errorText(status, online, messages),
        tryAgain: messages.t("app.tryAgain", {}),
      };
    default:
      return null;
  }
}

/** A slider for a `range` control: its unit follows the value, and a move reports three places. */
function rangeSlider(
  control: Extract<LayerControlDefinition, { kind: "range" }>,
  value: string,
  disabled: boolean,
  messages: MessageCatalogue,
): SliderView {
  const unit =
    control.unit === undefined
      ? ""
      : resolveLayerTemplate(control.unit, messages);
  return {
    kind: "slider",
    id: control.id,
    label: resolveText(messages, control.label),
    min: control.min,
    max: control.max,
    step: control.step,
    value: Number(value),
    disabled,
    format: (next) => `${next}${unit}`,
    report: (next) =>
      String(Math.round(next * RANGE_PRECISION) / RANGE_PRECISION),
  };
}

/** The slider of an `opacity` control: a percentage, never below a tenth. */
function opacitySlider(
  control: Extract<LayerControlDefinition, { kind: "opacity" }>,
  value: string,
  disabled: boolean,
  messages: MessageCatalogue,
): SliderView {
  return {
    kind: "slider",
    id: control.id,
    label: resolveText(messages, control.label),
    min: OPACITY_MIN,
    max: 1,
    step: OPACITY_STEP,
    value: Number(value),
    disabled,
    format: percent,
    report: (next) =>
      String(Math.round(next * OPACITY_PRECISION) / OPACITY_PRECISION),
  };
}

/** One control of a layer, drawn from its definition. */
function controlView(
  layer: DataLayerState,
  control: LayerControlDefinition,
  messages: MessageCatalogue,
  now: number,
): ControlView {
  const value = layer.controls[control.id] ?? "";
  const disabled = !isControlEnabled(control, layer.controls);
  const resolve = (text: DefinitionText) => resolveText(messages, text);
  switch (control.kind) {
    case "segmented":
      return {
        kind: "segmented",
        id: control.id,
        label: resolve(control.label),
        options: control.options.map((option) => ({
          value: option.value,
          label: resolve(option.label),
        })),
        value,
        disabled,
      };
    case "switch":
      return {
        kind: "switch",
        id: control.id,
        label: resolve(control.label),
        description:
          control.description === undefined
            ? undefined
            : resolve(control.description),
        checked: value === "true",
        disabled,
      };
    case "date":
      return {
        kind: "date",
        id: control.id,
        label: resolve(control.label),
        min: resolveDateBound(control.min, now),
        max: resolveDateBound(control.max, now),
        value,
        disabled,
      };
    case "datetime":
      return {
        kind: "datetime",
        id: control.id,
        disabled,
        content: dateTimeContent(messages, control, value, now),
      };
    case "range":
      return rangeSlider(control, value, disabled, messages);
    case "opacity":
      return opacitySlider(control, value, disabled, messages);
  }
}

/**
 * The loaded features as a list, the keyboard and screen-reader route to the
 * same cards a tap on the map opens. A page of rows shows until `showAll`.
 * Null for a layer that is not a feed or has nothing loaded.
 */
function listView(input: LayerItemViewInput): FeatureListView | null {
  const { layer, messages, formatters, now, showAll } = input;
  const { definition, sorted } = layer;
  if (!isFeedLayer(definition) || sorted.length === 0) {
    return null;
  }
  const context = { now, catalogue: messages };
  const fallback = resolveText(messages, definition.name);
  const rows = (showAll ? sorted : sorted.slice(0, LIST_PAGE)).map(
    (feature): FeatureRowView => ({
      key: feature.id,
      title:
        formatTemplate(
          definition.card.title,
          feature.fields,
          formatters,
          context,
        ) ?? fallback,
      secondary:
        formatTemplate(
          definition.list.secondary,
          feature.fields,
          formatters,
          context,
        ) || null,
      glyph: featureGlyphSpec(definition, feature.fields, messages, {
        maxRadius: ROW_MARKER_MAX_RADIUS,
      }),
    }),
  );
  const count = sorted.length;
  return {
    summary: messages.plural("layers.list.summary", { count }),
    sortLabel: messages.t("layers.list.sortBy", {}),
    sorts:
      definition.list.sorts.length > 1
        ? definition.list.sorts.map((sort) => ({
            value: sort.id,
            label: resolveText(messages, sort.label),
          }))
        : null,
    sortId: layer.sortId,
    rows,
    more:
      rows.length < count
        ? messages.plural("layers.list.showAll", { count })
        : null,
    showOnMap: messages.t("layers.list.showOnMap", {}),
  };
}

/** The disclosure of a layer's details, or null when they hold nothing beyond the status line. */
function disclosureView(
  details: Omit<LayerDetailsView, "disclosure">,
  name: string,
  { messages, expanded }: LayerItemViewInput,
): DisclosureView | null {
  const holdsSomething =
    details.controls.length > 0 ||
    details.key !== null ||
    details.hint !== null ||
    details.list !== null ||
    details.save !== null;
  if (!holdsSomething) {
    return null;
  }
  const locked = details.status?.kind === "error";
  return {
    summary: messages.t("layers.details.summary", {}),
    label: messages.t("layers.details.label", { name }),
    open: locked || expanded,
    locked,
  };
}

/** What a layer that is on shows. */
function detailsView(input: LayerItemViewInput): LayerDetailsView {
  const { layer, messages, online, now } = input;
  const { definition } = layer;
  const name = resolveText(messages, definition.name);
  const { entries } = legendFor(definition, messages);
  const details = {
    status: statusView(layer, online, messages),
    controls: definition.controls.map((control) =>
      controlView(layer, control, messages, now),
    ),
    key:
      entries.length === 0
        ? null
        : { label: messages.t("layers.keyFor", { name }), entries },
    hint: answersTap(layer) ? messages.t("layers.identify.hint", {}) : null,
    disclaimer:
      definition.disclaimer && !input.repeatsDisclaimer
        ? resolveText(messages, definition.disclaimer)
        : null,
    list: listView(input),
    save:
      canSaveFeatures(definition) && layer.features.length > 0
        ? saveFeaturesContent(messages, name)
        : null,
  };
  return { ...details, disclosure: disclosureView(details, name, input) };
}

/**
 * What a clock decides about a layer's view: the days a date control offers
 * and the first and newest slots of a date and time control. It is the same
 * text for every `now` inside them, so a part that rebuilds the view only when
 * it changes does not draw again as the clock ticks.
 */
export function clockKey(definition: LayerDefinition, now: number): string {
  return definition.controls
    .map((control) => {
      if (control.kind === "date") {
        return `${resolveDateBound(control.min, now)} ${resolveDateBound(control.max, now)}`;
      }
      if (control.kind === "datetime") {
        const { min, max } = dateTimeRange(control, now);
        return `${min} ${max}`;
      }
      return "";
    })
    .join(";");
}

/**
 * Everything one layer in the Layers section says, looked up in the catalogue
 * by key: the switch's words, and while the layer is on, its status line, its
 * controls, key, hint, disclaimer, list of features and save buttons, and the
 * disclosure that holds all but the status and the disclaimer. The element that draws it holds no
 * copy and calls no catalogue.
 */
export function layerItemView(input: LayerItemViewInput): LayerItemView {
  const { layer, messages } = input;
  const { definition, enabled } = layer;
  return {
    id: definition.id,
    name: resolveText(messages, definition.name),
    description: resolveText(messages, definition.description),
    enabled,
    details: enabled ? detailsView(input) : null,
  };
}
