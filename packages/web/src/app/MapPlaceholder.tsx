// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { chromeSkeletonCopy, chromeSkeletonHtml } from "@mapcairn/map";
import { useHostMessages } from "../host/HostProvider";
import { VisuallyHidden } from "../parts/VisuallyHidden/VisuallyHidden";
import { MAP_REGION_ID } from "./mapElementContent";
import { NoScriptNotice } from "./NoScriptNotice";
import { mapPlaceholder, placeholderChrome } from "./shell.css";

/**
 * What stands where the map goes until it is drawn: a busy `main` in the map's
 * background colour with the map region's id, holding the loading text, the
 * decorative skeleton (`chromeSkeletonHtml`) and, where scripts do not run, the
 * notice that the map needs them. The server sends it, and `HostMap` keeps it up
 * until the map element has drawn.
 */
export function MapPlaceholder() {
  const messages = useHostMessages();
  const { t } = messages;
  return (
    <main
      className={mapPlaceholder}
      aria-busy="true"
      id={MAP_REGION_ID}
      data-testid="map-placeholder"
    >
      <noscript>
        <NoScriptNotice />
      </noscript>
      <div className={placeholderChrome}>
        <VisuallyHidden>{t("app.loadingMap", {})}</VisuallyHidden>
        <div
          className={placeholderChrome}
          // The same string on the server and in the browser, so hydration agrees.
          // biome-ignore lint/security/noDangerouslySetInnerHtml: chromeSkeletonHtml escapes every word it writes; see ChromeSkeleton.test.ts
          dangerouslySetInnerHTML={{
            __html: chromeSkeletonHtml({
              copy: chromeSkeletonCopy(messages),
              directions: true,
              draw: true,
            }),
          }}
        />
      </div>
    </main>
  );
}
