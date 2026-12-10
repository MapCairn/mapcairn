/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import * as styles from "../../app/ErrorPage.css";
import { ERROR_PAGE_COPY, type ErrorPageKind } from "../../app/errorPageCopy";
import { PLAYGROUND_PATH } from "../../constants/siteConfig";
import { LANGUAGE_ATTRIBUTE, RELOAD_ATTRIBUTE } from "../../host/pageMarkup";
import { button } from "../../parts/Button/Button.css";
import { BrandMark } from "../Brand";
import { Icon } from "../Icon";

/** The card in one language: what happened and what to do. */
function ErrorCard({
  kind,
  messages,
}: {
  readonly kind: ErrorPageKind;
  readonly messages: MessageCatalogue;
}) {
  const { t } = messages;
  const { title, message } = ERROR_PAGE_COPY[kind];
  return (
    <div class={styles.card}>
      <h1 class={styles.title}>{t(title, {})}</h1>
      <p class={styles.message}>{t(message, {})}</p>
      {kind === "not-found" ? (
        <a href={PLAYGROUND_PATH} class={styles.link}>
          {t("app.error.notFound.link", {})}
        </a>
      ) : (
        <button type="button" class={button} {...{ [RELOAD_ATTRIBUTE]: "" }}>
          <Icon name="arrowClockwise" />
          {t("app.reload", {})}
        </button>
      )}
    </div>
  );
}

/**
 * The page's content in one language: the cairn on the not-found page, then
 * the card. Each language's template holds all of it, because switching
 * language replaces the whole content of the main element.
 */
function ErrorContent({
  kind,
  messages,
}: {
  readonly kind: ErrorPageKind;
  readonly messages: MessageCatalogue;
}) {
  return (
    <div class={styles.stack}>
      {kind === "not-found" ? (
        <BrandMark
          class={styles.cairn}
          testId="error-cairn"
          stoneClass={styles.cairnStone}
          haloClass={styles.cairnHalo}
        />
      ) : null}
      <ErrorCard kind={kind} messages={messages} />
    </div>
  );
}

/** Props for {@link ErrorPage}. */
export interface ErrorPageProps {
  readonly kind: ErrorPageKind;
  /** The language the server shows the page in, the host's default. */
  readonly messages: MessageCatalogue;
  /** The other offered languages, each in a template for the browser to show (`host/pageLanguage.ts`). */
  readonly alternatives?: readonly MessageCatalogue[];
}

/**
 * The page the Worker sends for a path it does not serve (404) and for a
 * failure it did not expect (500): plain words about what happened and what to
 * do, never the raw error. "Page not found" links back to the map under a
 * large decorative cairn; anything else offers a Reload button and no cairn,
 * because it asks for an action.
 * @remarks It needs no services. The server writes the default language into
 *   the main element and each other language into a template beside it, and
 *   the page's script shows the one the visitor's device wants.
 */
export function ErrorPage({
  kind,
  messages,
  alternatives = [],
}: ErrorPageProps) {
  return (
    <main class={styles.page} data-testid="error-page">
      <ErrorContent kind={kind} messages={messages} />
      {alternatives.map((alternative) => (
        <template
          key={alternative.language}
          {...{ [LANGUAGE_ATTRIBUTE]: alternative.language }}
        >
          <ErrorContent kind={kind} messages={alternative} />
        </template>
      ))}
    </main>
  );
}
