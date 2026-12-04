// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createMessageStore, type Services } from "@mapcairn/core";
import { followHostLanguage } from "../host/followHostLanguage";
import { createHostMapElement } from "../host/hostMapElement";
import { installSkipLinks } from "../host/installSkipLinks";
import {
  EXAMPLE_MAP_ATTRIBUTE,
  EXAMPLE_MAP_LABEL_ATTRIBUTE,
  THEME_CONTROL_ATTRIBUTE,
} from "../host/pageMarkup";
import { exampleMap } from "./ExampleMap.css";
import type { FontGateResult } from "./fontGate";
import { showFontGate } from "./fontGateView";
import { mountThemeControl } from "./themeControl";

/** What {@link startDesignPage} reads and does, so a test can supply each. */
export interface DesignPageDependencies {
  readonly document: Document;
  /**
   * Builds the services the composition root makes. The page calls it once,
   * after error reporting is installed, so a failure building them is reported.
   */
  readonly createServices: () => Services;
  /** Defines the `<mapcairn-map>` element. */
  readonly defineElement: () => void;
  /** Starts reporting uncaught errors, and returns a function that stops it. */
  readonly installErrorReporting: () => () => void;
  /** Runs the font gate. Tests pass a scripted result. */
  readonly checkFont: () => Promise<FontGateResult>;
}

/** The whole world, so an example needs no place to be drawn. */
const WORLD_VIEW = { latitude: 0, longitude: 0, zoom: 1 } as const;

/** The tools an example map offers, besides zoom, the compass, the credits and the scale. */
const EXAMPLE_TOOLS = "search";

/** What the gate says when the check itself throws. */
const FONT_CHECK_FAILED = "The font check failed.";

/** The selector of the font gate the style guide's server markup holds. */
const FONT_GATE_SELECTOR = '[data-testid="font-gate"]';

/**
 * What the style guide and the two-maps page run in the browser, in plain
 * TypeScript: report client errors, make the skip link move focus, follow the
 * visitor's language, then add what only a browser can: the theme control, the
 * font gate's result and a `<mapcairn-map>` in each box the server left for
 * one (without a `main-landmark`, because both pages hold their own `main`).
 * Whatever the page does not have is left alone, so one script serves both.
 */
export function startDesignPage(deps: DesignPageDependencies): void {
  const { document: doc } = deps;
  deps.installErrorReporting();
  const services = deps.createServices();
  installSkipLinks(doc);
  const messageStore = createMessageStore(services);
  followHostLanguage({ document: doc, store: messageStore, services });

  const themeSlot = doc.querySelector(`[${THEME_CONTROL_ATTRIBUTE}]`);
  if (themeSlot !== null) {
    mountThemeControl(themeSlot, services.settings);
  }

  const gate = doc.querySelector(FONT_GATE_SELECTOR);
  if (gate !== null) {
    void deps
      .checkFont()
      .catch(
        (): FontGateResult => ({ loaded: false, reason: FONT_CHECK_FAILED }),
      )
      .then((result) => showFontGate(gate, result));
  }

  for (const slot of doc.querySelectorAll(`[${EXAMPLE_MAP_ATTRIBUTE}]`)) {
    const element = createHostMapElement(
      {
        document: doc,
        services,
        messageStore,
        defineElement: deps.defineElement,
      },
      {
        className: exampleMap,
        attributes: {
          label: slot.getAttribute(EXAMPLE_MAP_LABEL_ATTRIBUTE) ?? undefined,
          tools: EXAMPLE_TOOLS,
          ...WORLD_VIEW,
        },
      },
    );
    slot.replaceChildren(element);
  }
}
