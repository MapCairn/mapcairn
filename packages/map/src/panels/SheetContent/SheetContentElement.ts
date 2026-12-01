// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageCatalogue, SheetSection } from "@mapcairn/core";
import { html, nothing, type PropertyDeclarations } from "lit";
import type { LayersSectionElement } from "../../layers/LayersSectionElement";
import { defineLayersSection } from "../../layers/LayersSectionElement";
import { createLayersBinding } from "../../layers/layersBinding";
import { ComposedElements } from "../../lit/composedElements";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import type { Announce } from "../../ui/LiveRegion/announcer";
import {
  type BasemapPickerElement,
  defineBasemapPicker,
} from "../BasemapPicker/BasemapPickerElement";
import { createBasemapBinding } from "../BasemapPicker/basemapBinding";
import {
  defineExportSection,
  type ExportSectionElement,
} from "../ExportSection/ExportSectionElement";
import { createExportBinding } from "../ExportSection/exportBinding";
import {
  defineHelpSection,
  type HelpSectionElement,
} from "../HelpSection/HelpSectionElement";
import { createHelpBinding } from "../HelpSection/helpBinding";
import {
  definePinSection,
  type PinSectionElement,
} from "../PinSection/PinSectionElement";
import { createPinBinding } from "../PinSection/pinBinding";
import { elementHost } from "../Section/Section.css";
import { sectionHeading, sectionTemplate } from "../Section/sectionTemplate";
import {
  defineSettingsSection,
  type SettingsSectionElement,
} from "../SettingsSection/SettingsSectionElement";
import { createSettingsBinding } from "../SettingsSection/settingsBinding";
import {
  defineShapesSection,
  type ShapesSectionElement,
} from "../ShapesSection/ShapesSectionElement";
import { createShapesBinding } from "../ShapesSection/shapesBinding";
import { arriveAtHeading } from "./arriveAtHeading";
import type { PartBinding } from "./partBinding";
import { content } from "./SheetContent.css";
import type { SheetPartName, SheetParts } from "./sheetParts";

/** The element that draws each part. */
interface PartElements {
  readonly settings: SettingsSectionElement;
  readonly help: HelpSectionElement;
  readonly basemap: BasemapPickerElement;
  readonly pin: PinSectionElement;
  readonly layers: LayersSectionElement;
  readonly shapes: ShapesSectionElement;
  readonly export: ExportSectionElement;
}

type Inputs<Name extends SheetPartName> = NonNullable<SheetParts[Name]>;

/** How a part's element is defined and what hands it its inputs. */
type PartKinds = {
  readonly [Name in SheetPartName]: {
    readonly define: () => string;
    readonly bind: (
      redraw: () => void,
    ) => PartBinding<PartElements[Name], Inputs<Name>>;
  };
};

const PART_KINDS: PartKinds = {
  settings: { define: defineSettingsSection, bind: createSettingsBinding },
  help: { define: defineHelpSection, bind: createHelpBinding },
  basemap: { define: defineBasemapPicker, bind: createBasemapBinding },
  pin: { define: definePinSection, bind: createPinBinding },
  layers: { define: defineLayersSection, bind: createLayersBinding },
  shapes: { define: defineShapesSection, bind: createShapesBinding },
  export: { define: defineExportSection, bind: createExportBinding },
};

/** What is kept for one part while its element is drawn. */
interface Bound {
  readonly element: PrivateElement;
  readonly binding: PartBinding<PrivateElement, unknown>;
}

/**
 * Everything inside the sheet, below its title, drawn as a private element:
 * each part its parent hands over, in one order, as a `section` named by an h3.
 * The Basemap section is drawn here around the picker; every other part is a
 * section element of its own. Each is made once and kept while its part is
 * drawn, so it keeps its focus and its state, and a part that leaves starts
 * afresh when it returns.
 *
 * It looks nothing up on the page: its parent hands it the words, the
 * announcer and, for each part, the values and narrow ports that part reads.
 * A part's binding (`PartBinding`) turns them into what its element draws.
 */
export class SheetContentElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    idPrefix: { attribute: false },
    messages: { attribute: false },
    parts: { attribute: false },
  };

  /** Starts the ids of every heading and control inside. Unique on the page. */
  declare idPrefix: string;
  /** The active catalogue, or null before the parent has handed it over. */
  declare messages: MessageCatalogue | null;
  /** The parts to draw. */
  declare parts: SheetParts;

  /** Says what happened, through the page's one live region. */
  announce: Announce = () => {};
  /** Whether the person prefers reduced motion, read when a section scrolls. */
  reducedMotion = false;

  readonly #composed = new ComposedElements();
  readonly #bound = new Map<SheetPartName, Bound>();
  readonly #drawn = new Set<SheetPartName>();
  /** How many moves to a section have been asked for. */
  #moves = 0;

  constructor() {
    super();
    this.idPrefix = "";
    this.messages = null;
    this.parts = {};
  }

  /**
   * Does what follows a change once the content has drawn: brings `section`
   * into view, then has the Layers section answer a tap on the map. The card a
   * tap opened takes focus after the section's heading, and its scroll is the
   * one that lasts.
   *
   * The parent calls this after its own work for the same change, not the
   * element from its render: a sheet focuses its title as it opens, and this
   * must be asked before that to leave the title its focus.
   *
   * @param section The section the sheet has just been asked for. The parent
   *   passes it only when it changes, because only a change moves focus and
   *   scroll, and unmounts the content when the sheet closes.
   */
  arrive(section?: SheetSection): void {
    const held = this.ownerDocument.activeElement;
    if (section !== undefined) {
      this.#moves += 1;
    }
    const move = this.#moves;
    this.#onceDrawn(() => {
      // A move asked for since takes this one's place.
      if (section !== undefined && move === this.#moves) {
        arriveAtHeading(
          sectionHeading(this, this.#headingId(section)),
          held,
          this.reducedMotion,
        );
      }
      this.#composed.get<LayersSectionElement>("layers")?.answerTap();
    });
  }

  /**
   * Moves focus to the pin's card once it has drawn, so a newly dropped pin is
   * read. It comes after a move to a section asked for before it.
   */
  focusCard(): void {
    this.#onceDrawn(() =>
      this.#composed.get<PinSectionElement>("pin")?.focusCard(),
    );
  }

  /**
   * Acts once this and all it composes have drawn, unless the content has left
   * the page by then: nothing there can take focus, and a tap answered there
   * would be used up, so its card would not take focus when the sheet reopens.
   */
  #onceDrawn(act: () => void): void {
    void this.updateComplete.then(() => {
      if (this.isConnected) {
        act();
      }
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const { binding } of this.#bound.values()) {
      binding.dispose?.();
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
    this.#drawn.clear();
    const drawn = this.#draw();
    this.#composed.end();
    this.#release();
    return drawn;
  }

  #draw(): unknown {
    const { messages } = this;
    if (messages === null) {
      return nothing;
    }
    // One place for each part, so a part that joins or leaves moves no other.
    return html`<div class=${content} data-testid="sheet-content">${this.#part(
      "settings",
      messages,
    )}${this.#part("help", messages)}${this.#basemap(messages)}${this.#part(
      "pin",
      messages,
    )}${this.#part("layers", messages)}${this.#part(
      "shapes",
      messages,
    )}${this.#part("export", messages)}</div>`;
  }

  #basemap(messages: MessageCatalogue): unknown {
    const picker = this.#part("basemap", messages);
    if (picker === nothing) {
      return nothing;
    }
    return sectionTemplate({
      headingId: this.#headingId("basemap"),
      level: 3,
      title: messages.t("panels.basemap.title", {}),
      testId: "sheet-section-basemap",
      content: html`${picker}`,
    });
  }

  #headingId(name: SheetPartName | SheetSection): string {
    return `${this.idPrefix}-${name}`;
  }

  /** The element of one part, handed what it draws, or nothing without its inputs. */
  #part<Name extends SheetPartName>(
    name: Name,
    messages: MessageCatalogue,
  ): PrivateElement | typeof nothing {
    const inputs: SheetParts[Name] = this.parts[name];
    if (inputs === undefined) {
      return nothing;
    }
    const kind = PART_KINDS[name];
    const element = this.#composed.take<PartElements[Name]>(name, kind.define);
    element.className = elementHost;
    let bound = this.#bound.get(name);
    if (bound?.element !== element) {
      bound = {
        element,
        binding: kind.bind(() => this.requestUpdate()) as Bound["binding"],
      };
      this.#bound.set(name, bound);
    }
    this.#drawn.add(name);
    bound.binding.draw(element, inputs, {
      headingId: this.#headingId(name),
      messages,
      announce: this.announce,
    });
    return element;
  }

  /** Lets go of every part the last render did not draw. */
  #release(): void {
    for (const [name, { binding }] of this.#bound) {
      if (!this.#drawn.has(name)) {
        binding.dispose?.();
        this.#bound.delete(name);
      }
    }
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineSheetContent(): string {
  tag ??= defineUnderFreeName("sheet-content", SheetContentElement);
  return tag;
}
