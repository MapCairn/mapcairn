// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import { chromeSkeletonCopy, chromeSkeletonHtml } from "@mapcairn/map";
import { useState } from "react";

/**
 * What a server sends before the map element draws: the skeleton of the
 * controls, on the SDK's fakes. It is the same string on the server and in the
 * browser, so a page that hydrates it agrees with it.
 */
export function App() {
  const [services] = useState(createFakeServices);
  return (
    <div
      // biome-ignore lint/security/noDangerouslySetInnerHtml: chromeSkeletonHtml escapes every word it writes
      dangerouslySetInnerHTML={{
        __html: chromeSkeletonHtml({
          copy: chromeSkeletonCopy(services.messages),
          tools: ["search", "locate"],
        }),
      }}
    />
  );
}
