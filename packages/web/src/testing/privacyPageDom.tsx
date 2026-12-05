/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import { PrivacyPage } from "../app/PrivacyPage";
import { ENGLISH } from "../i18n/hostLanguages";
import { renderFragment } from "../server/render";

/*
 * Helpers for the privacy page's tests: the page as the server writes it,
 * parsed into the test's DOM, and the few queries those tests make by role and
 * text.
 */

/**
 * The privacy page rendered on the server in `messages` (English unless given
 * another), with `alternatives` in templates, and parsed into a detached element.
 */
export async function privacyPageDom(
  messages: MessageCatalogue = ENGLISH,
  alternatives: readonly MessageCatalogue[] = [],
): Promise<HTMLElement> {
  const container = document.createElement("div");
  container.innerHTML = await renderFragment(
    <PrivacyPage messages={messages} alternatives={alternatives} />,
  );
  return container;
}

/** The page's text with runs of white space made one space, as the two copies of the policy wrap differently. */
export function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The heading of `level` whose text is `name`, or null. */
export function heading(
  root: ParentNode,
  level: number,
  name: string,
): HTMLElement | null {
  return (
    [...root.querySelectorAll<HTMLElement>(`h${level}`)].find(
      (element) => collapse(element.textContent ?? "") === name,
    ) ?? null
  );
}

/** The first paragraph whose text matches `pattern`, or null. */
export function paragraph(
  root: ParentNode,
  pattern: RegExp,
): HTMLElement | null {
  return (
    [...root.querySelectorAll<HTMLElement>("p")].find((element) =>
      pattern.test(element.textContent ?? ""),
    ) ?? null
  );
}

/** The link whose text, including any text only a screen reader gets, is or matches `name`, or null. */
export function link(
  root: ParentNode,
  name: string | RegExp,
): HTMLAnchorElement | null {
  return (
    [...root.querySelectorAll<HTMLAnchorElement>("a")].find((element) => {
      const text = collapse(element.textContent ?? "");
      return typeof name === "string" ? text === name : name.test(text);
    }) ?? null
  );
}

/** The `<code>` element whose text is exactly `text`, or null. */
export function code(root: ParentNode, text: string): HTMLElement | null {
  return (
    [...root.querySelectorAll<HTMLElement>("code")].find(
      (element) => element.textContent === text,
    ) ?? null
  );
}
