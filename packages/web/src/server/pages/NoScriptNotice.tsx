/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import * as styles from "../../app/NoScriptNotice.css";
import {
  PRIVACY_PATH,
  PRODUCT_PATH,
  SOURCE_REPOSITORY_URL,
} from "../../constants/siteConfig";
import { hostMessage } from "../../i18n/hostMessages";

/**
 * What `/map` shows a browser that runs no scripts: that the map needs them,
 * and links to the pages that do not. Write it inside `<noscript>`, so a
 * browser that runs scripts never has it in the page.
 *
 * @remarks The server writes it in English, because without scripts the page
 *   cannot read the visitor's stored language. Its words are the host's own English messages.
 */
export function NoScriptNotice({
  messages,
}: {
  readonly messages: MessageCatalogue;
}) {
  const { t } = messages;
  return (
    <div class={styles.cell}>
      <div class={styles.card} data-testid="no-script-notice">
        <p class={styles.message}>{hostMessage("host.map.noScript")}</p>
        <ul class={styles.links}>
          <li>
            <a class={styles.link} href={PRODUCT_PATH}>
              {hostMessage("host.about.product")}
            </a>
          </li>
          <li>
            <a class={styles.link} href={SOURCE_REPOSITORY_URL}>
              {hostMessage("host.about.link")}
            </a>
          </li>
          <li>
            <a class={styles.link} href={PRIVACY_PATH}>
              {t("settings.privacy.link", {})}
            </a>
          </li>
        </ul>
      </div>
    </div>
  );
}
