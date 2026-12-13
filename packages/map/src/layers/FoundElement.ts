// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  type FeatureRef,
  type FormatterRegistry,
  featureRefKey,
  hasCard,
  isFeedLayer,
  type MessageCatalogue,
} from "@mapcairn/core";
import { nothing, type PropertyDeclarations } from "lit";
import { ComposedElements } from "../lit/composedElements";
import { memoLast } from "../lit/memoLast";
import { defineUnderFreeName, PrivateElement } from "../lit/PrivateElement";
import { elementHost } from "../panels/Section/Section.css";
import type { Announce } from "../ui/LiveRegion/announcer";
import type { DataLayers } from "./dataLayers";
import {
  defineFeatureCard,
  type FeatureCardElement,
} from "./FeatureCardElement";
import {
  defineFeatureChoices,
  type FeatureChoicesElement,
} from "./FeatureChoicesElement";
import { type FeatureCardView, featureCardView } from "./featureCardView";
import {
  type FeatureChoicesView,
  featureChoicesView,
} from "./featureChoicesView";
import type { FeatureSelectionState } from "./featureSelectionState";
import { showFeature } from "./layerActions";
import type { SelectedFeature } from "./layerTypes";
import { featurePosition } from "./mapFeatures";
import {
  type RevealGeometry,
  type RevealMap,
  revealPoint,
  tappedCard,
} from "./reveal";

/** The two states of the card's Select toggle, shared so the card is not drawn again for an unchanged one. */
const NOT_SELECTED = { selected: false } as const;
const SELECTED = { selected: true } as const;

/**
 * What the layers found, drawn as a private element in place of the panel's
 * content: the open feature's card, or the list of what a tap found. The sheet
 * names it with its own title, which `labelledBy` points at, so neither draws a
 * heading or a close button. It holds no copy; it looks nothing up on the page.
 */
export class FoundElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    layers: { attribute: false },
    messages: { attribute: false },
    formatters: { attribute: false },
    geometry: { attribute: false },
    labelledBy: { attribute: false },
    selection: { attribute: false },
  };

  /** The layers state, or null before the parent has handed it over. */
  declare layers: DataLayers | null;
  /** The active catalogue, or null before the parent has handed it over. */
  declare messages: MessageCatalogue | null;
  /** The formatters card templates may name. */
  declare formatters: FormatterRegistry;
  /** Where the chrome covers the map, and the page's reading direction. */
  declare geometry: RevealGeometry;
  /** The id of the title that names the card or the list. */
  declare labelledBy: string;
  /** The selected set, or null when the host gave no store: the card then has no Select toggle. */
  declare selection: FeatureSelectionState | null;

  /** The map "Show on map" and a tap move, or null where there is none. */
  map: RevealMap | null = null;
  /** Says what happened, through the page's one live region. */
  announce: Announce | undefined = undefined;
  /** Called after "Show on map" has centred the feature, so the host can make room for the map. */
  onShowOnMap: (() => void) | undefined = undefined;

  readonly #composed = new ComposedElements();
  readonly #cardView = memoLast<FeatureCardView>();
  readonly #listView = memoLast<FeatureChoicesView>();

  constructor() {
    super();
    this.layers = null;
    this.messages = null;
    this.formatters = createFormatterRegistry();
    this.geometry = {
      layout: "sheet",
      viewport: { width: 0, height: 0 },
      panelEdge: null,
    };
    this.labelledBy = "";
    this.selection = null;
  }

  /**
   * Answers a tap on the map that selected a feature or found several
   * (`layers.focusPending`): has `focus` put focus on what names them, and pans
   * so the sheet or side panel does not hide the point (one that shows stays
   * where it is). It is acted on once, and waits for the side panel to say
   * where it ends.
   */
  answerTap(focus: () => void): void {
    const { layers } = this;
    if (layers === null || tappedCard(layers, this.geometry) === null) {
      return;
    }
    layers.consumeFocus();
    focus();
    const position = layers.selected
      ? featurePosition(layers.selected.feature)
      : null;
    if (this.map && position) {
      revealPoint(this.map, position, this.geometry);
    }
  }

  /** Resolves when this and everything it composes have drawn. */
  protected override async getUpdateComplete(): Promise<boolean> {
    const done = await super.getUpdateComplete();
    await this.#composed.settled();
    return done;
  }

  protected override render(): unknown {
    this.#composed.begin();
    const drawn = this.#draw();
    this.#composed.end();
    return drawn;
  }

  #draw(): unknown {
    const { layers, messages } = this;
    if (layers === null || messages === null) {
      return nothing;
    }
    if (layers.selected) {
      return this.#card(layers, messages, layers.selected);
    }
    return layers.choices
      ? this.#list(layers, messages, layers.choices)
      : nothing;
  }

  #card(
    layers: DataLayers,
    messages: MessageCatalogue,
    { layer, feature }: SelectedFeature,
  ): unknown {
    const { definition } = layer;
    if (!hasCard(definition)) {
      return nothing;
    }
    const detail =
      layers.detail?.layerId === definition.id &&
      layers.detail.featureId === feature.id
        ? layers.detail
        : null;
    const { formatters } = this;
    const { now } = layers;
    const card = this.#composed.take<FeatureCardElement>(
      "card",
      defineFeatureCard,
    );
    const view = this.#cardView(
      [definition, feature, formatters, messages, now, detail],
      () =>
        featureCardView({
          definition,
          feature,
          formatters,
          messages,
          now,
          detail,
        }) as FeatureCardView,
    );
    card.className = elementHost;
    card.labelledBy = this.labelledBy;
    card.view = view;
    card.showOnMap = () => this.#show(layers, messages, definition.id, feature);
    const ref = { layerId: definition.id, featureId: feature.id };
    card.selection = this.#selectionOf(isFeedLayer(definition), ref);
    card.toggleSelection = () => this.selection?.toggle(ref);
    card.toggleDetail = () =>
      view.detail?.shown
        ? layers.hideDetail()
        : layers.showDetail(definition.id, feature.id);
    return card;
  }

  /** What the card's Select toggle needs: null when the host keeps no selection, or the feature cannot be selected (a feature a tap found on a tile layer). */
  #selectionOf(
    selectable: boolean,
    ref: FeatureRef,
  ): typeof SELECTED | typeof NOT_SELECTED | null {
    const { selection } = this;
    if (selection === null || !selectable) {
      return null;
    }
    const key = featureRefKey(ref);
    return selection.entries.some((entry) => featureRefKey(entry.ref) === key)
      ? SELECTED
      : NOT_SELECTED;
  }

  #list(
    layers: DataLayers,
    messages: MessageCatalogue,
    choices: readonly SelectedFeature[],
  ): FeatureChoicesElement {
    const { formatters } = this;
    const { now } = layers;
    const list = this.#composed.take<FeatureChoicesElement>(
      "choices",
      defineFeatureChoices,
    );
    list.className = elementHost;
    list.labelledBy = this.labelledBy;
    list.view = this.#listView([choices, formatters, messages, now], () =>
      featureChoicesView({ choices, formatters, messages, now: now() }),
    );
    list.choose = (index) => {
      const chosen = choices[index];
      if (chosen) {
        layers.select(chosen.layer.definition.id, chosen.feature.id, {
          focus: true,
          keepChoices: true,
        });
      }
    };
    return list;
  }

  #show(
    layers: DataLayers,
    messages: MessageCatalogue,
    layerId: string,
    feature: SelectedFeature["feature"],
  ): void {
    showFeature(
      {
        layers,
        messages,
        map: this.map,
        geometry: this.geometry,
        formatters: this.formatters,
        announce: this.announce,
        onShowOnMap: this.onShowOnMap,
      },
      layerId,
      feature,
    );
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineFound(): string {
  tag ??= defineUnderFreeName("found", FoundElement);
  return tag;
}
