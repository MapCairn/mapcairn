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
 * React Router route module export: the layout around the style guide's pages,
 * which still draw the SDK's React interface until the guide moves onto the
 * map element and the fixture page. It exists only in development and e2e
 * builds (see `designGuideRoutes.ts`). It mounts the providers that interface
 * needs from the services the app layout built: services, the one announcer
 * and tooltips, and keeps the document's `lang` and the tab's title in step
 * with that interface's language. The playground at `/map` is the map element
 * and does not sit in it.
 */
export default function DesignInterfaceLayout() {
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
