// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapDefinition,
  MapEngineError,
  type MessageCatalogue,
} from "@mapcairn/core";
import type { Announce } from "../ui/LiveRegion";
import { landmarkName } from "./landmarkName";
import * as styles from "./MapCannotStart.css";

/** What {@link createCannotStart} draws the notice with. */
export interface CannotStartInputs {
  /** Where the notice is drawn, before `before` when that is given. */
  readonly parent: HTMLElement;
  /** The node the notice goes in front of, or null for the end of `parent`. */
  readonly before: Node | null;
  /** Whether the notice is wrapped in the page's `main` landmark, as the chrome of a drawn map is. */
  readonly mainLandmark: boolean;
  /** The basemap the caller is told about. */
  readonly basemap: BasemapDefinition;
  /** Told once, with an `interface-load-failed` error that is not about the basemap. */
  readonly onEngineError: (
    error: MapEngineError,
    basemap: BasemapDefinition,
  ) => void;
  /** The id of the map region, the target of a skip link. */
  readonly id: string | undefined;
  /** Sets `data-testid` on the region. */
  readonly testId: string | undefined;
  /** The name of this map, for a page with more than one. */
  readonly label: string | undefined;
  /** The catalogue the notice and the region's name are looked up in. */
  readonly messages: MessageCatalogue;
  /** Says the notice, assertively. It already starts with the map's label. */
  readonly announce: Announce;
}

/** The notice a map shows when its interface could not start. */
export interface CannotStart {
  /** Words the notice again in `messages`, and says it again if the words changed. */
  readonly update: (messages: MessageCatalogue) => void;
  /** Takes the notice out of the page. */
  readonly destroy: () => void;
}

/**
 * Draws what a map shows in place of the map when its interface could not be
 * loaded: the notice that the map could not start, in a region named as the map
 * is. It shows no map, because a map must not be drawn without its controls and
 * credits. The caller is told once, with an `interface-load-failed`
 * `MapEngineError`, which is not about the basemap, after the notice is in the
 * page, so what it removes or adds in answer is on screen in the same paint.
 *
 * @remarks The notice is said once, assertively, through the shared announcer,
 *   rather than being a live region itself, so it is spoken once, and again
 *   only if the language changes it. It has no button: reloading the page is
 *   what it asks for.
 */
export function createCannotStart(inputs: CannotStartInputs): CannotStart {
  const section = document.createElement("section");
  section.className = styles.root;
  if (inputs.id !== undefined) {
    section.id = inputs.id;
  }
  if (inputs.testId !== undefined) {
    section.dataset.testid = inputs.testId;
  }
  // The target of a skip link to the map, so it takes focus.
  section.tabIndex = -1;
  section.dataset.mapHost = "";
  section.dataset.state = "error";
  const notice = document.createElement("p");
  notice.className = styles.notice;
  section.append(notice);
  const outer = inputs.mainLandmark ? document.createElement("main") : section;
  if (outer !== section) {
    outer.className = styles.main;
    outer.append(section);
  }
  inputs.parent.insertBefore(outer, inputs.before);

  let said: string | undefined;
  const show = (messages: MessageCatalogue) => {
    const text = messages.t("app.banner.engineFailed", {});
    section.setAttribute(
      "aria-label",
      landmarkName(messages, "host.map.label", inputs.label),
    );
    notice.textContent = text;
    if (text !== said) {
      said = text;
      inputs.announce(text, { priority: "assertive" });
    }
  };
  show(inputs.messages);
  inputs.onEngineError(
    new MapEngineError(
      "interface-load-failed",
      "The map could not start: part of its interface did not load.",
    ),
    inputs.basemap,
  );
  return {
    update: show,
    destroy: () => outer.remove(),
  };
}
