/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import { chromeSkeletonCopy, chromeSkeletonHtml } from "@mapcairn/map";
import { MAP_REGION_ID } from "../../app/mapElementContent";
import { mapPlaceholder, placeholderChrome } from "../../app/shell.css";
import { MAP_PLACEHOLDER_ATTRIBUTE } from "../../host/pageMarkup";
import { VisuallyHidden } from "../parts/VisuallyHidden";
import { NoScriptNotice } from "./NoScriptNotice";

/**
 * What stands where the map goes until it is drawn: a busy `main` in the map's
 * background colour with the map region's id, holding the loading text, the
 * decorative skeleton (`chromeSkeletonHtml`) and, where scripts do not run, the
 * notice that the map needs them. The page's script keeps it up until the map
 * element has drawn (`startMapPage`).
 */
export function MapPlaceholder({
  messages,
}: {
  readonly messages: MessageCatalogue;
}) {
  const { t } = messages;
  return (
    <main
      class={mapPlaceholder}
      aria-busy="true"
      id={MAP_REGION_ID}
      data-testid="map-placeholder"
      {...{ [MAP_PLACEHOLDER_ATTRIBUTE]: "" }}
    >
      <noscript>
        <NoScriptNotice messages={messages} />
      </noscript>
      <div class={placeholderChrome}>
        <VisuallyHidden messageKey="app.loadingMap">
          {t("app.loadingMap", {})}
        </VisuallyHidden>
        <div
          class={placeholderChrome}
          // biome-ignore lint/security/noDangerouslySetInnerHtml: chromeSkeletonHtml escapes every word it writes; see ChromeSkeleton.test.ts
          dangerouslySetInnerHTML={{
            __html: chromeSkeletonHtml({
              copy: chromeSkeletonCopy(messages),
              directions: true,
              draw: true,
              commands: true,
            }),
          }}
        />
      </div>
    </main>
  );
}
