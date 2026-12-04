/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import * as styles from "../../app/ErrorPage.css";
import { ERROR_PAGE_COPY, type ErrorPageKind } from "../../app/errorPageCopy";
import { PLAYGROUND_PATH } from "../../constants/siteConfig";
import { LANGUAGE_ATTRIBUTE, RELOAD_ATTRIBUTE } from "../../host/pageMarkup";
import { button } from "../../parts/Button/Button.css";
import { icon } from "../../parts/Icon/Icon.css";

/** Phosphor's arrow-clockwise in its regular weight, drawn inline as the host's other icons are. */
const RELOAD_ICON_PATH =
  "M240,56v48a8,8,0,0,1-8,8H184a8,8,0,0,1,0-16H211.4L184.81,71.64l-.25-.24a80,80,0,1,0-1.67,114.78,8,8,0,0,1,11,11.63A95.44,95.44,0,0,1,128,224h-1.32A96,96,0,1,1,195.75,60L224,85.8V56a8,8,0,1,1,16,0Z";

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
          <svg
            class={icon}
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 256 256"
            fill="currentColor"
            focusable="false"
            aria-hidden="true"
          >
            <path d={RELOAD_ICON_PATH} />
          </svg>
          {t("app.reload", {})}
        </button>
      )}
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
 * do, never the raw error. "Page not found" links back to the map; anything
 * else offers a Reload button.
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
      <ErrorCard kind={kind} messages={messages} />
      {alternatives.map((alternative) => (
        <template
          key={alternative.language}
          {...{ [LANGUAGE_ATTRIBUTE]: alternative.language }}
        >
          <ErrorCard kind={kind} messages={alternative} />
        </template>
      ))}
    </main>
  );
}
