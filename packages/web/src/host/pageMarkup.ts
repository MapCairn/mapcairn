// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * The attributes the Worker's pages and the browser's host module agree on.
 * The server writes every offered language into a page, and the browser shows
 * the visitor's one, so both sides name the same markup.
 */

/** On a `<template>` that holds a page's content in one language: the language's tag. */
export const LANGUAGE_ATTRIBUTE = "data-language";

/** On that `<template>`: the tab title in that language, when the page has one of its own. */
export const TITLE_ATTRIBUTE = "data-title";

/** On a button that reloads the page. */
export const RELOAD_ATTRIBUTE = "data-reload";

/**
 * On an element whose text is one catalogue message: the message's key. The
 * server writes it in English, and a page that follows the visitor's language
 * (`followHostLanguage`) writes it again whenever the language changes.
 */
export const MESSAGE_ATTRIBUTE = "data-message";

/** On a skip link: the browser moves focus to its target, as `installSkipLinks` does. */
export const SKIP_LINK_ATTRIBUTE = "data-skip-link";

/** On a `<template>` that holds the brand lockup, which the browser clones into the map element's brand slot. */
export const BRAND_TEMPLATE_ATTRIBUTE = "data-brand-template";

/** On the box that holds the map element and, until it has drawn, the placeholder over it. */
export const MAP_STAGE_ATTRIBUTE = "data-map-stage";

/** On the placeholder that stands where the map will be, until the map has drawn. */
export const MAP_PLACEHOLDER_ATTRIBUTE = "data-map-placeholder";

/** On a box in the style guide where the browser draws a map element: the box's content is its loading text until then. */
export const EXAMPLE_MAP_ATTRIBUTE = "data-example-map";

/** On that box: the map's `label`. A box without it is drawn with no label. */
export const EXAMPLE_MAP_LABEL_ATTRIBUTE = "data-label";

/** On the box in the style guide where the browser puts the page theme control. */
export const THEME_CONTROL_ATTRIBUTE = "data-theme-control";
