// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { languageDirection } from "@mapcairn/core";
import { OFFERED_LANGUAGE_OPTIONS } from "../i18n/offeredLanguageOptions";
import { LANGUAGE_ATTRIBUTE, TITLE_ATTRIBUTE } from "./pageMarkup";

/** The `<template>` that holds the page's content in `tag`, or undefined when the server wrote none. */
function templateFor(
  doc: Document,
  tag: string,
): HTMLTemplateElement | undefined {
  return [
    ...doc.querySelectorAll<HTMLTemplateElement>(
      `template[${LANGUAGE_ATTRIBUTE}]`,
    ),
  ].find((template) => template.getAttribute(LANGUAGE_ATTRIBUTE) === tag);
}

/**
 * Shows the page in `tag`: sets `<html lang dir>`, puts that language's content
 * where the page's own is, and sets the tab title.
 *
 * @remarks The server writes the default language into the page and every
 *   other language into a `<template>` beside it (`data-language`, and
 *   `data-title` for the tab title). The browser clones the template's
 *   elements into their parent, in front of the templates, which stay for a
 *   second call. Nothing is written as HTML text. A tag with no template (the
 *   language the page is already in, or one the page does not offer) leaves the
 *   content alone.
 */
export function applyPageLanguage(doc: Document, tag: string): void {
  doc.documentElement.lang = tag;
  doc.documentElement.dir = languageDirection(tag, OFFERED_LANGUAGE_OPTIONS);
  const template = templateFor(doc, tag);
  const host = template?.parentElement;
  if (template === undefined || host === null || host === undefined) {
    return;
  }
  const templates = [
    ...host.querySelectorAll<HTMLTemplateElement>(
      `:scope > template[${LANGUAGE_ATTRIBUTE}]`,
    ),
  ];
  host.replaceChildren(template.content.cloneNode(true), ...templates);
  const title = template.getAttribute(TITLE_ATTRIBUTE);
  if (title !== null) {
    doc.title = title;
  }
}
