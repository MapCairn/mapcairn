// SPDX-License-Identifier: Apache-2.0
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
  BasemapPickerElement,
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
import { sectionHeading } from "../Section/sectionTemplate";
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
  pin: { define: definePinSection, bind: () => createPinBinding() },
  layers: { define: defineLayersSection, bind: createLayersBinding },
  shapes: { define: defineShapesSection, bind: createShapesBinding },
  export: { define: defineExportSection, bind: createExportBinding },
};

/** The sections at the head of the content, which arrival scrolls the content's top to. */
const HEAD_SECTIONS: ReadonlySet<SheetSection> = new Set(["basemap", "layers"]);

/** What is kept for one part while its element is drawn. */
interface Bound {
  readonly element: PrivateElement;
  readonly binding: PartBinding<PrivateElement, unknown>;
}

/**
 * Everything inside the sheet, below its title, drawn as a private element:
 * each part its parent hands over, in one order, as an element of its own. Most
 * are a `section` named by an h3; the layers, whose groups are headed in their
 * own right, are a plain block, and Map style, first of the Layers panel, is a
 * disclosure row with no heading of its own, followed by its failure note and
 * the Map shape control. Each element is made once and kept while its part is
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
  /** Whether the Map style row is asked to open when the picker is next drawn. */
  #openBasemap = false;

  constructor() {
    super();
    this.idPrefix = "";
    this.messages = null;
    this.parts = {};
  }

  /**
   * Brings `section` into view once the content has drawn.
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
    if (section === undefined) {
      return;
    }
    const held = this.ownerDocument.activeElement;
    this.#moves += 1;
    const move = this.#moves;
    // Its tiles are inside the Map style row, so the row opens to be arrived at,
    // whether the picker is drawn yet or not: the next draw applies the request.
    if (section === "basemap") {
      this.#openBasemap = true;
      this.requestUpdate();
    }
    void this.updateComplete.then(() => {
      // A move asked for since takes this one's place, and content that has
      // left the page, or given way to a card, has nothing to take focus.
      if (this.isConnected && !this.hidden && move === this.#moves) {
        const target = this.#arrivalTarget(section);
        arriveAtHeading(
          target,
          held,
          this.reducedMotion,
          this.#scrollTarget(section, target),
        );
      }
    });
  }

  /** What takes focus on arrival: the Map style row's summary, or the section's heading. */
  #arrivalTarget(section: SheetSection): HTMLElement | null {
    const id = this.#headingId(section);
    if (section === "basemap") {
      return this.querySelector<HTMLElement>(`summary[id="${id}"]`);
    }
    return sectionHeading(this, id);
  }

  /**
   * What is scrolled to the top on arrival. The Map style row and the layers
   * sit at the head of the content, and the layers' own first heading is below
   * the intro, the status and Turn off all layers, which the sheet's header
   * would cover if that heading were the top; so for them the content's top is.
   */
  #scrollTarget(
    section: SheetSection,
    target: HTMLElement | null,
  ): HTMLElement | null {
    if (target === null || !HEAD_SECTIONS.has(section)) {
      return target;
    }
    return this.querySelector<HTMLElement>('[data-testid="sheet-content"]');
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
    if (this.messages !== null) {
      this.#openBasemap = false;
    }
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
    )}${this.#part("help", messages)}${this.#part("basemap", messages)}${this.#part(
      "layers",
      messages,
    )}${this.#part("pin", messages)}${this.#part("shapes", messages)}${this.#part(
      "export",
      messages,
    )}</div>`;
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
    if (element instanceof BasemapPickerElement && this.#openBasemap) {
      element.open = true;
    }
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
