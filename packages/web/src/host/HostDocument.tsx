// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useCallback, useSyncExternalStore } from "react";
import { DocumentLanguage } from "../app/DocumentLanguage";
import { DocumentTitle } from "../app/DocumentTitle";
import {
  useHostLanguageLoad,
  useHostMessages,
  useHostServices,
} from "./HostProvider";

/**
 * Keeps the document's `lang`, `dir` and tab title in step with the language
 * the host's own pages speak, which they read from the host's message store.
 * Mount it once inside a {@link HostProvider}, on each of the host's pages:
 * the privacy page and the playground, where the map element reads the same
 * settings. The style guide's layout has its own, which reads the language of
 * the SDK's React interface it still draws.
 */
export function HostDocument() {
  const messages = useHostMessages();
  const { languages, settings, preferences } = useHostServices();
  const subscribeSettings = useCallback(
    (listener: () => void) => settings.subscribe(listener),
    [settings],
  );
  const getChoice = useCallback(() => settings.get().language, [settings]);
  const choice = useSyncExternalStore(subscribeSettings, getChoice, getChoice);
  const subscribePreferences = useCallback(
    (listener: () => void) => preferences.subscribe(listener),
    [preferences],
  );
  const getPreferences = useCallback(() => preferences.get(), [preferences]);
  const { languages: browserLanguages } = useSyncExternalStore(
    subscribePreferences,
    getPreferences,
    getPreferences,
  );
  const failed = useHostLanguageLoad()?.failed ?? null;
  return (
    <>
      <DocumentLanguage
        language={messages.language}
        languages={languages}
        choice={choice}
        browserLanguages={browserLanguages}
        failed={failed}
      />
      <DocumentTitle messages={messages} />
    </>
  );
}
