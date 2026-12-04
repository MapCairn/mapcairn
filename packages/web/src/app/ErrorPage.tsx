// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { ArrowClockwise } from "@phosphor-icons/react";
import { useNavigate } from "react-router";
import { PLAYGROUND_PATH } from "../constants/siteConfig";
import { Button } from "../parts/Button/Button";
import * as styles from "./ErrorPage.css";
import { ERROR_PAGE_COPY, type ErrorPageKind } from "./errorPageCopy";
import { useErrorPageMessages } from "./useErrorPageMessages";

/**
 * Returns a function that reloads the page. React Router's `navigate(0)` is
 * `history.go(0)`, a full reload, without reaching for `location` here.
 */
export function useReloadPage(): () => void {
  const navigate = useNavigate();
  return () => {
    void navigate(0);
  };
}

/** Props for {@link ErrorPage}. */
export interface ErrorPageProps {
  readonly kind: ErrorPageKind;
}

/**
 * The page shown by the root error boundary: plain words about what
 * happened and what to do, never the raw error. "Page not found" links back
 * to the map; anything else offers a Reload button.
 *
 * @remarks The boundary replaces the root route that supplies the services,
 *   so the page never reads them. It speaks the visitor's stored language
 *   (else the browser's), English until that has loaded and whenever it
 *   cannot, as {@link useErrorPageMessages} describes.
 */
export function ErrorPage({ kind }: ErrorPageProps) {
  const reload = useReloadPage();
  const { t } = useErrorPageMessages();
  const { title, message } = ERROR_PAGE_COPY[kind];
  return (
    <main className={styles.page} data-testid="error-page">
      <div className={styles.card}>
        <h1 className={styles.title}>{t(title, {})}</h1>
        <p className={styles.message}>{t(message, {})}</p>
        {kind === "not-found" ? (
          <a href={PLAYGROUND_PATH} className={styles.link}>
            {t("app.error.notFound.link", {})}
          </a>
        ) : (
          <Button icon={ArrowClockwise} onClick={reload}>
            {t("app.reload", {})}
          </Button>
        )}
      </div>
    </main>
  );
}
