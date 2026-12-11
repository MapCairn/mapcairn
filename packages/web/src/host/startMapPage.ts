// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMessageStore,
  type MessageCatalogue,
  type MessageStore,
  type Services,
} from "@mapcairn/core";
import type { MapCairnMapElement } from "@mapcairn/map";
import { hasMapRegion, whenDrawn } from "../app/elementDrawn";
import {
  MAP_ABOUT,
  MAP_CREDITS_LINK,
  MAP_ENGINE_NOTICE,
  MAP_NOTES,
  MAP_REGION_ID,
  MAP_TOOLS,
  PRIVACY_HREF,
  START_VIEW,
} from "../app/mapElementContent";
import * as notice from "../app/NoScriptNotice.css";
import { mapElement } from "../app/shell.css";
import { type SiteLinks, siteCommands } from "../app/siteCommands";
import { ENGLISH } from "../i18n/hostLanguages";
import { MAP_TITLE } from "../i18n/pageTitle";
import { registerMapModelContextTools } from "../webmcp/mapModelContextTools";
import { createMapToolActions } from "../webmcp/mapToolActions";
import { followHostLanguage } from "./followHostLanguage";
import { createHostMapElement } from "./hostMapElement";
import { installSkipLinks } from "./installSkipLinks";
import {
  BRAND_TEMPLATE_ATTRIBUTE,
  MAP_PLACEHOLDER_ATTRIBUTE,
  MAP_STAGE_ATTRIBUTE,
} from "./pageMarkup";

/** What {@link startMapPage} reads and does, so a test can supply each. */
export interface MapPageDependencies {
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
  /** Reloads the page, which the notice for a map that cannot run asks for. */
  readonly reload: () => void;
  /** Where the site's palette commands take a person. */
  readonly links: SiteLinks;
}

/** The `<mapcairn-map>` event its notice sends when its button is pressed. */
const NOTICE_ACTION_EVENT = "mapcairn-notice-action";

/** The one element of the page that `selector` names, or a failure that says the server's markup lacks it. */
function required(doc: Document, selector: string): Element {
  const found = doc.querySelector(selector);
  if (found === null) {
    throw new Error(`The map page has nothing that matches ${selector}.`);
  }
  return found;
}

/** Puts a copy of the brand lockup the server wrote in a template into the element's brand container. */
function placeBrand(doc: Document, element: MapCairnMapElement): void {
  const template = required(
    doc,
    `template[${BRAND_TEMPLATE_ATTRIBUTE}]`,
  ) as HTMLTemplateElement;
  element.brand.append(template.content.cloneNode(true));
}

/**
 * Takes the placeholder away once the element holds its map region, before the
 * browser paints, so the placeholder and the map are never both on screen, nor
 * neither of them.
 */
function handOver(element: MapCairnMapElement, placeholder: Element): void {
  if (hasMapRegion(element)) {
    placeholder.remove();
    return;
  }
  whenDrawn(element, () => placeholder.remove());
}

/**
 * Stands in the placeholder's place when the page could not be built: the
 * words the map element uses when it cannot start, and a button that reloads.
 * The placeholder stays as the page's main landmark and the target of the skip
 * link, and stops being busy, so a visitor is not left with an inert skeleton.
 * The notice takes focus (it is focusable but not in the tab order), so a
 * screen reader reads it, as the page has no live region of its own yet.
 */
function showStartFailure(
  placeholder: Element,
  messages: MessageCatalogue,
  reload: () => void,
): void {
  const { t } = messages;
  const card = placeholder.ownerDocument.createElement("div");
  card.className = notice.card;
  card.tabIndex = -1;
  card.dataset.testid = "map-start-failure";
  const message = placeholder.ownerDocument.createElement("p");
  message.className = notice.message;
  message.textContent = t(MAP_ENGINE_NOTICE.failed, {});
  const button = placeholder.ownerDocument.createElement("button");
  button.type = "button";
  button.className = notice.link;
  button.textContent = t(MAP_ENGINE_NOTICE.action, {});
  button.addEventListener("click", reload);
  card.append(message, button);
  placeholder.removeAttribute("aria-busy");
  placeholder.replaceChildren(card);
  card.focus();
}

/**
 * What `/map` runs in the browser, in plain TypeScript: report client errors,
 * make the skip link move focus, follow the visitor's language (`lang`, `dir`,
 * the tab title and the page's own words), make the `<mapcairn-map>` over the
 * services with the host's words and links, put the brand in its sheet,
 * hand the placeholder's place to the drawn map, reload when the notice for a
 * map that cannot run asks, and offer the map's WebMCP tools.
 *
 * @remarks Reporting starts first, so a fault in the rest is reported. The
 *   element is put in the stage before the placeholder, in the same grid cell,
 *   so the placeholder stays over it until it has drawn. A fault in the rest
 *   is also shown: the placeholder gives way to the notice the element shows
 *   for a map that cannot start, in the visitor's language once the message
 *   store exists and in English before it, and the fault is thrown again for
 *   the reporter. A fault after the element is in the stage (a broken basemap
 *   catalogue, say) shows the same notice, over the element, since the
 *   placeholder is still stacked above it; failing to register the WebMCP
 *   tools is not one, as that registration logs and never throws.
 */
export function startMapPage(deps: MapPageDependencies): void {
  const { document: doc } = deps;
  deps.installErrorReporting();
  let messages: MessageCatalogue = ENGLISH;
  try {
    buildMapPage(deps, (store) => {
      messages = store.getState().messages;
    });
  } catch (error) {
    const placeholder = doc.querySelector(`[${MAP_PLACEHOLDER_ATTRIBUTE}]`);
    if (placeholder !== null) {
      showStartFailure(placeholder, messages, deps.reload);
    }
    throw error;
  }
}

/** Builds the page's map, in the order {@link startMapPage} describes; `onStore` is told the message store as soon as it exists. */
function buildMapPage(
  deps: MapPageDependencies,
  onStore: (store: MessageStore) => void,
): void {
  const { document: doc } = deps;
  const services = deps.createServices();
  installSkipLinks(doc);
  const messageStore = createMessageStore(services);
  onStore(messageStore);
  followHostLanguage({
    document: doc,
    store: messageStore,
    services,
    title: MAP_TITLE,
  });
  const stage = required(doc, `[${MAP_STAGE_ATTRIBUTE}]`);
  const placeholder = required(doc, `[${MAP_PLACEHOLDER_ATTRIBUTE}]`);
  const element = createHostMapElement(
    {
      document: doc,
      services,
      messageStore,
      defineElement: deps.defineElement,
    },
    {
      className: mapElement,
      attributes: {
        "region-id": MAP_REGION_ID,
        "main-landmark": true,
        tools: MAP_TOOLS.join(" "),
        ...START_VIEW,
      },
      properties: {
        notes: MAP_NOTES,
        privacyHref: PRIVACY_HREF,
        about: MAP_ABOUT,
        creditsLink: MAP_CREDITS_LINK,
        engineNotice: MAP_ENGINE_NOTICE,
      },
    },
  );
  placeBrand(doc, element);
  element.registerCommands(siteCommands(deps.links));
  element.addEventListener(NOTICE_ACTION_EVENT, () => deps.reload());
  stage.prepend(element);
  handOver(element, placeholder);
  registerMapModelContextTools({
    provider: services.search,
    ...createMapToolActions(() => element, services),
  });
}
