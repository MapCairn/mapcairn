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
