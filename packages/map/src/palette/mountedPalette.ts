// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalogue, PaletteCommand } from "@mapcairn/core";
import type { PrivateElementTags } from "../lit/privateElements";
import type { PaletteElement } from "./PaletteElement";
import { paletteContent } from "./paletteContent";
import type { PaletteShortcut } from "./paletteShortcut";

/** What one map's palette is made from. */
export interface MountedPaletteInputs {
  /** The names the private elements were defined under, once loaded. */
  readonly tags: PrivateElementTags;
  /** The map's element, which holds the dialog as a direct child. */
  readonly parent: HTMLElement;
  /** The node the dialog goes before, or null to go last. */
  readonly before: Node | null;
  /** The enabled commands, in display order. Read each time the dialog opens and before one runs. */
  readonly readCommands: () => readonly PaletteCommand[];
  /** Puts focus on the map, for when the control the dialog was opened from has gone. */
  readonly focusMap: () => void;
  /** Hands text to the search box, or undefined when the page has none, which leaves the dialog without a Search row. */
  readonly searchFor: ((text: string) => void) | undefined;
  /** Holds the map's announcer while the dialog is open (see `PaletteElement.holdAnnouncer`). */
  readonly holdAnnouncer: (urgent: (message: string) => void) => () => void;
  /** The catalogue in use. */
  readonly messages: MessageCatalogue;
  /** The shortcut the footer names, or undefined when the page has none, which leaves the dialog without a footer. */
  readonly shortcut?: PaletteShortcut;
  /** Whether the device has a fine pointer, read each time the dialog opens. The footer shows only then, as a touch screen has no keyboard to press it on. */
  readonly finePointer: () => boolean;
}

/** One map's command palette, kept by plain code. */
export interface MountedPalette {
  /** Whether the dialog is showing. */
  isOpen(): boolean;
  /** Shows the dialog, drawing it first if this is the first time. */
  open(): void;
  /** Takes the catalogue in use and reads the commands again while the dialog is showing. */
  update(messages: MessageCatalogue): void;
  /** Takes the dialog out of the page. */
  destroy(): void;
}

/**
 * Keeps one map's command palette. The dialog is made when it is first opened
 * and not before, so a map whose palette is never opened has no more in its
 * page than it had without one, and the dialog stays after that.
 */
export function createMountedPalette(
  inputs: MountedPaletteInputs,
): MountedPalette {
  let messages = inputs.messages;
  let element: PaletteElement | undefined;

  const configure = (target: PaletteElement) => {
    target.content = paletteContent(
      messages,
      inputs.searchFor !== undefined,
      inputs.finePointer() ? inputs.shortcut : undefined,
    );
    target.messages = messages;
    target.readCommands = inputs.readCommands;
    target.focusMap = inputs.focusMap;
    target.holdAnnouncer = inputs.holdAnnouncer;
    target.searchFor = inputs.searchFor;
  };

  return {
    isOpen: () => element?.isOpen ?? false,
    open() {
      if (element === undefined) {
        element = document.createElement(inputs.tags.palette) as PaletteElement;
        configure(element);
        inputs.parent.insertBefore(element, inputs.before);
        element.flush();
      } else {
        configure(element);
      }
      element.open();
    },
    update(next) {
      if (next === messages) {
        element?.refresh();
        return;
      }
      messages = next;
      if (element !== undefined) {
        configure(element);
        element.refresh();
      }
    },
    destroy() {
      element?.remove();
      element = undefined;
    },
  };
}
