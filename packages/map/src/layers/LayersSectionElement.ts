// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  type FeatureFileFormat,
  type FileSaver,
  type FormatterRegistry,
  formatMessage,
  type LayerFeature,
  type MessageCatalogue,
} from "@mapcairn/core";
import {
  html,
  nothing,
  type PropertyDeclarations,
  type TemplateResult,
} from "lit";
import { repeat } from "lit/directives/repeat.js";
import { ComposedElements } from "../lit/composedElements";
import { memoLast } from "../lit/memoLast";
import {
  defineUnderFreeName,
  type PrivateElement,
} from "../lit/PrivateElement";
import type { HeadingLevel } from "../panels/Section/headingLevel";
import { elementHost, section } from "../panels/Section/Section.css";
import { SectionElement } from "../panels/Section/SectionElement";
import { subheadingTemplate } from "../panels/Section/sectionTemplate";
import type { Announce } from "../ui/LiveRegion/announcer";
import {
  type CatalogueStatusElement,
  defineCatalogueStatus,
} from "./CatalogueStatusElement";
import { catalogueWords } from "./catalogueStatusView";
import { hidesSection } from "./catalogueView";
import type { DataLayers } from "./dataLayers";
import { defineLayerItem, type LayerItemElement } from "./LayerItemElement";
import { defineLayerOrder, type LayerOrderElement } from "./LayerOrderElement";
import * as styles from "./Layers.css";
import { changeLayerDay, saveLayerFeatures, showFeature } from "./layerActions";
import { layerOrderView } from "./layerOrderView";
import { LayerRow } from "./layerRow";
import {
  type LayerGroup,
  type LayersSectionContent,
  layersSectionContent,
} from "./layersSectionContent";
import type { DataLayerState } from "./layerTypes";
import type { RevealGeometry, RevealMap } from "./reveal";
import { defineTurnOffRow, type TurnOffRowElement } from "./TurnOffRowElement";
import {
  type TurnOffRowView,
  turnOffAllView,
  turnOffGroupView,
} from "./turnOffView";

/** What the element keeps for one item it draws. */
interface ItemState {
  readonly row: LayerRow;
  /** The item's id prefix, from the section's, so two sections on a page keep their ids apart. */
  readonly idPrefix: string;
}

/** What every part of one render reads. */
interface Drawing {
  readonly layers: DataLayers;
  readonly messages: MessageCatalogue;
}

/**
 * The Layers section of the sheet and side panel, drawn as a private element
 * entirely from the layer definitions: a switch per layer with its data cost,
 * and while a layer is on, its status, controls, legend, disclaimer and the
 * list of what loaded. The open feature's card, or the list of what a tap
 * found, replaces the panel's content (`FoundElement`), so neither is here.
 * When the catalogue is loading, has failed, is empty or skipped definitions,
 * it says so (`CatalogueStatusElement`), and focus comes to the section's
 * heading when Try again has recovered. It draws nothing for a host whose
 * layers were there from the start and are none.
 *
 * It composes the catalogue status, the turn-off rows, one layer item in
 * each `li` and, once two layers are on, the Order on the map list after the
 * groups (`LayerOrderElement`), each made once and kept while it is drawn, so
 * each keeps its focus and its state. It looks nothing up on the page: its
 * parent hands it the layers state, the words, the map to move, where the
 * chrome is and how to announce. It keeps, for each item, whether its list
 * shows every row and what its last save said (`LayerRow`).
 */
export class LayersSectionElement extends SectionElement {
  static override properties: PropertyDeclarations = {
    layers: { attribute: false },
    messages: { attribute: false },
    online: { attribute: false },
    formatters: { attribute: false },
    geometry: { attribute: false },
    showTurnOffAll: { attribute: false },
    intro: { attribute: false },
  };

  /** The layers state the section lists and changes, or null before the parent has handed it over. */
  declare layers: DataLayers | null;
  /** The active catalogue, or null before the parent has handed it over. */
  declare messages: MessageCatalogue | null;
  /** Whether the device says it is online. */
  declare online: boolean;
  /** The formatters card and list templates may name. */
  declare formatters: FormatterRegistry;
  /** Where the chrome covers the map, and the page's reading direction. */
  declare geometry: RevealGeometry;
  /** Whether the section offers "Turn off all layers", the action for each group and the Undo that follows. */
  declare showTurnOffAll: boolean;
  /** The line above the layers, in place of the catalogue's; an empty one leaves it out. */
  declare intro: string | undefined;

  /** The map "Show on map" moves, or null where there is none, as in a guide. */
  map: RevealMap | null = null;
  /** Says what happened, through the page's one live region. */
  announce: Announce | undefined = undefined;
  /** Writes a layer's saved features to a file. */
  saver: FileSaver | undefined = undefined;
  /**
   * Called after "Show on map" has centred a feature, so the host can make
   * room for the map: the section keeps the feature clear of the sheet at
   * `REVEAL_DETENT`, so the host should bring the sheet to that detent.
   */
  onShowOnMap: (() => void) | undefined = undefined;

  readonly #composed = new ComposedElements();
  /** Kept for as long as the item's element is, so an item taken off the page starts afresh. */
  readonly #items = new WeakMap<LayerItemElement, ItemState>();
  /** The view each composed element was last handed, so equal inputs do not draw it again. */
  readonly #views = new WeakMap<PrivateElement, ReturnType<typeof memoLast>>();
  #itemCount = 0;

  constructor() {
    super();
    this.layers = null;
    this.messages = null;
    this.online = true;
    this.formatters = createFormatterRegistry();
    this.geometry = {
      layout: "sheet",
      viewport: { width: 0, height: 0 },
      panelEdge: null,
    };
    this.showTurnOffAll = true;
    this.intro = undefined;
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
    if (
      layers === null ||
      messages === null ||
      hidesSection(layers.catalogue, layers.layers.length)
    ) {
      return nothing;
    }
    const content = layersSectionContent({
      layers: layers.layers,
      turnedOff: layers.turnedOff,
      loading: layers.catalogue.status === "loading",
      intro: this.intro,
      messages,
    });
    return html`<div
      class=${section}
      aria-busy=${content.busy ? "true" : nothing}
      data-testid="sheet-section-layers"
    >${this.#body({ layers, messages }, content)}</div>`;
  }

  #body(drawing: Drawing, content: LayersSectionContent): TemplateResult {
    // Made here, not by `repeat`, which calls its template only after the
    // render has returned: too late to take the elements a group draws.
    const groups = content.groups.map((group, index) => ({
      key: group.key,
      template: this.#group(
        drawing,
        group,
        this.headingLevel,
        index === 0 ? this.headingId : undefined,
      ),
    }));
    return html`${this.#catalogueStatus(drawing)}${
      this.showTurnOffAll && drawing.layers.layers.length > 0
        ? this.#turnOffAll(drawing, content.enabledIds)
        : nothing
    }${
      content.intro === null
        ? nothing
        : html`<p class=${styles.intro}>${content.intro}</p>`
    }${
      content.identifyCap === null
        ? nothing
        : html`<p class=${styles.muted} data-testid="layers-identify-cap">${content.identifyCap}</p>`
    }<div class=${styles.groups}>${repeat(
      groups,
      ({ key }) => key,
      ({ template }) => template,
    )}</div>${this.#order(drawing)}`;
  }

  /** The Order on the map list, drawn while two or more layers are on, after the groups so focus still lands on the first heading. */
  #order({ layers, messages }: Drawing): LayerOrderElement | typeof nothing {
    const { order } = layers;
    const view = layerOrderView(order, messages);
    if (view === null) {
      return nothing;
    }
    const element = this.#take<LayerOrderElement>("order", defineLayerOrder);
    element.view = this.#view(element, [order, messages], () => view);
    element.level = this.headingLevel;
    element.move = (id, direction) => layers.moveLayer(id, direction);
    return element;
  }

  /** The element for `key`, laid out as if it added no box of its own. */
  #take<Element extends PrivateElement>(
    key: string,
    define: () => string,
  ): Element {
    const element = this.#composed.take<Element>(key, define);
    element.className = elementHost;
    return element;
  }

  /** The view for an element, kept while its inputs are the same. */
  #view<View>(
    element: PrivateElement,
    inputs: readonly unknown[],
    make: () => View,
  ): View {
    let memo = this.#views.get(element);
    if (memo === undefined) {
      memo = memoLast();
      this.#views.set(element, memo);
    }
    return memo(inputs, make) as View;
  }

  /** Stays drawn while it says nothing, so it knows Try again had focus when it goes. */
  #catalogueStatus({ layers, messages }: Drawing): CatalogueStatusElement {
    const { catalogue } = layers;
    const failedLoad = catalogue.status === "failed";
    const status = this.#take<CatalogueStatusElement>(
      "catalogue",
      defineCatalogueStatus,
    );
    status.catalogue = catalogue;
    status.layerCount = layers.layers.length;
    status.words = this.#view(
      status,
      [failedLoad, catalogue.skipped, messages],
      () =>
        catalogueWords({ failedLoad, skipped: catalogue.skipped, messages }),
    );
    status.retry = () => layers.retryCatalogue();
    status.recovered = () => this.heading?.focus({ preventScroll: true });
    return status;
  }

  #turnOffAll(
    { layers, messages }: Drawing,
    ids: readonly string[],
  ): TurnOffRowElement {
    const row = this.#take<TurnOffRowElement>("turn-off", defineTurnOffRow);
    const { turnedOff } = layers;
    const count = ids.length;
    row.view = this.#view(row, [messages, turnedOff, count], () =>
      turnOffAllView({ messages, turnedOff, count }),
    );
    row.press = () => layers.turnOff(ids);
    return this.#holding(row, layers);
  }

  /** A group's own action, drawn while the group has layers on or holds the Undo. */
  #turnOffGroup(
    { layers, messages }: Drawing,
    { key, heading, enabledIds, holdsUndo }: LayerGroup,
  ): unknown {
    const { turnedOff } = layers;
    const count = enabledIds.length;
    const view = turnOffGroupView({
      messages,
      turnedOff,
      holdsUndo,
      heading,
      count,
    });
    if (view === null) {
      return nothing;
    }
    const row = this.#take<TurnOffRowElement>(
      `turn-off ${key}`,
      defineTurnOffRow,
    );
    row.view = this.#view<TurnOffRowView>(
      row,
      [messages, turnedOff, holdsUndo, heading, count],
      () => view,
    );
    row.press = () => layers.turnOff(enabledIds, { group: key });
    return this.#holding(row, layers);
  }

  /** Hands a turn-off row what Undo does. */
  #holding(row: TurnOffRowElement, layers: DataLayers): TurnOffRowElement {
    row.undo = () => layers.undoTurnOff();
    return row;
  }

  /** One group: its heading (the first carries the section's heading id), its action and its layers. */
  #group(
    drawing: Drawing,
    group: LayerGroup,
    level: HeadingLevel,
    focusId: string | undefined,
  ): TemplateResult {
    const action = this.showTurnOffAll
      ? this.#turnOffGroup(drawing, group)
      : nothing;
    const items = group.items.map((layer) => ({
      id: layer.definition.id,
      template: this.#item(
        drawing,
        group.key,
        layer,
        group.repeatedDisclaimerIds.includes(layer.definition.id),
      ),
    }));
    return html`<div class=${styles.group}>
      <div class=${styles.groupHeader}>${subheadingTemplate(level, group.heading, focusId)}${action}</div>
      <ul class=${styles.layerList}>${repeat(
        items,
        ({ id }) => id,
        ({ template }) => template,
      )}</ul>
    </div>`;
  }

  /**
   * One layer: the `li` is the section's, so nothing sits between the list and
   * the item, and the item element draws everything inside it.
   */
  #item(
    drawing: Drawing,
    groupKey: string,
    layer: DataLayerState,
    repeatsDisclaimer: boolean,
  ): TemplateResult {
    const { id } = layer.definition;
    const item = this.#take<LayerItemElement>(
      `item ${JSON.stringify([groupKey, id])}`,
      defineLayerItem,
    );
    this.#configureItem(
      item,
      this.#itemState(item),
      drawing,
      layer,
      repeatsDisclaimer,
    );
    return html`<li class=${styles.layerItem} data-testid=${`layer-${id}`}>${item}</li>`;
  }

  #itemState(item: LayerItemElement): ItemState {
    let state = this.#items.get(item);
    if (state === undefined) {
      this.#itemCount += 1;
      state = {
        row: new LayerRow(),
        idPrefix: `${this.headingId}-item-${this.#itemCount}`,
      };
      this.#items.set(item, state);
    }
    return state;
  }

  #configureItem(
    item: LayerItemElement,
    { row, idPrefix }: ItemState,
    { layers, messages }: Drawing,
    layer: DataLayerState,
    repeatsDisclaimer: boolean,
  ): void {
    const { id } = layer.definition;
    item.view = row.view({
      repeatsDisclaimer,
      layer,
      messages,
      online: this.online,
      formatters: this.formatters,
      now: layers.now(),
    });
    item.idPrefix = idPrefix;
    item.direction = this.geometry.direction ?? "ltr";
    item.outcome = row.outcome;
    item.setEnabled = (on) => layers.setEnabled(id, on);
    item.retry = () => layers.retry(id);
    item.setControl = (controlId, value) =>
      layers.setControl(id, controlId, value);
    item.changeDay = (controlId, day) => {
      const moved = changeLayerDay(layers, layer, controlId, day);
      if (moved !== null) {
        this.announce?.(moved);
      }
    };
    item.setSort = (sortId) => layers.setSort(id, sortId);
    item.show = (index) => {
      const feature = layer.sorted[index];
      if (feature !== undefined) {
        this.#show(id, feature);
      }
    };
    item.showAll = () => {
      row.showAll = true;
      this.requestUpdate();
    };
    item.save = (type) => void this.#save(row, layers, layer, type);
    item.setExpanded = (expanded) => {
      row.expanded = expanded;
      this.requestUpdate();
    };
  }

  async #save(
    row: LayerRow,
    layers: DataLayers,
    layer: DataLayerState,
    type: FeatureFileFormat,
  ): Promise<void> {
    const { saver, messages, announce } = this;
    if (saver === undefined || messages === null) {
      return;
    }
    const outcome = await saveLayerFeatures(layer, type, {
      saver,
      messages,
      now: layers.now(),
    });
    if (outcome === null) {
      return;
    }
    row.outcome = formatMessage(messages, outcome.said);
    this.requestUpdate();
    announce?.(outcome.said, { priority: outcome.priority });
  }

  /** Shows a feature: opens its card, moves the map to it and says so. */
  #show(layerId: string, feature: LayerFeature): void {
    const { layers, messages, map, geometry, formatters, announce } = this;
    if (layers === null || messages === null) {
      return;
    }
    showFeature(
      {
        layers,
        messages,
        map,
        geometry,
        formatters,
        announce,
        onShowOnMap: this.onShowOnMap,
      },
      layerId,
      feature,
    );
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineLayersSection(): string {
  tag ??= defineUnderFreeName("layers-section", LayersSectionElement);
  return tag;
}
