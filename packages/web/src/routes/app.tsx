// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useState } from "react";
import { Outlet } from "react-router";
import { createServices } from "../composition/createServices";
import { HostProvider } from "../host/HostProvider";

/**
 * React Router route module export: the layout around the pages that use the
 * app's services, the playground at `/map` and the privacy page. It builds
 * the services once per app instance (once per request on the server, once
 * in the browser) and gives the host's own pages those services and the
 * language in use (`HostProvider`). The playground draws the map element
 * (`HostMap`) with those services. The style guide, which still draws the SDK's
 * React interface, sits inside `designInterface.tsx`, which adds the providers
 * that interface needs. The product page at `/` sits outside this layout, so it
 * loads none of this: no adapter, no layer definition and no engine styles.
 *
 * @remarks `createServices` is safe on the server: adapters touch no browser
 *   API until used. Their values differ between server and browser (stored
 *   settings, device preferences), so nothing rendered from them is in the
 *   server HTML; the map route mounts the map after hydration.
 */
export default function AppLayout() {
  const [services] = useState(() => createServices());
  return (
    <HostProvider services={services}>
      <Outlet />
    </HostProvider>
  );
}
