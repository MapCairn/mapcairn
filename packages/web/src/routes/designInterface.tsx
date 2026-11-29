// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  LiveRegionProvider,
  ServicesProvider,
  TooltipProvider,
  useLanguageLoad,
  useMessages,
  usePreferences,
  useServices,
  useSettings,
} from "@mapcairn/map";
import { Outlet } from "react-router";
import { DocumentLanguage } from "../app/DocumentLanguage";
import { DocumentTitle } from "../app/DocumentTitle";
import { useHostServices } from "../host/HostProvider";

/**
 * Keeps the document's `lang`, `dir` and tab title on the language the SDK's
 * React interface speaks, which it reads from its own message store: the
 * page language must follow the tree that shows the page, so a language the
 * interface has retried cannot leave `<html lang>` behind.
 */
function InterfaceDocument() {
  const messages = useMessages();
  const { languages } = useServices();
  const { settings } = useSettings();
  const { languages: browserLanguages } = usePreferences();
  const failed = useLanguageLoad()?.failed ?? null;
  return (
    <>
      <DocumentLanguage
        language={messages.language}
        languages={languages}
        choice={settings.language}
        browserLanguages={browserLanguages}
        failed={failed}
      />
      <DocumentTitle messages={messages} />
    </>
  );
}

/**
 * React Router route module export: the layout around the pages that still
 * draw the SDK's React interface, the playground at `/map` and the style
 * guide. It mounts the providers that interface needs from the services the
 * app layout built: services, the one announcer and tooltips. It also keeps
 * the document's `lang` and the tab's title in step with that interface's
 * language. The host's own pages do not read these providers.
 */
export default function ReactInterfaceLayout() {
  const services = useHostServices();
  return (
    <ServicesProvider services={services}>
      <InterfaceDocument />
      <LiveRegionProvider>
        <TooltipProvider>
          <Outlet />
        </TooltipProvider>
      </LiveRegionProvider>
    </ServicesProvider>
  );
}
