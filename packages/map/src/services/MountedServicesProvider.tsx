// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageStore, Services } from "@mapcairn/core";
import type { ReactNode } from "react";
import { ActiveMessagesProvider } from "./activeMessages";
import { BasemapAvailabilityProvider } from "./basemapAvailability";
import { ServicesContext } from "./servicesContext";

/** Props for {@link MountedServicesProvider}. */
export interface MountedServicesProviderProps {
  readonly services: Services;
  /**
   * The message store the page made from the same services, which the page
   * keeps up to date and reads for its own text, so one language is in use
   * across the page and the map. Left out, the provider makes its own.
   */
  readonly messageStore?: MessageStore;
  readonly children: ReactNode;
}

/**
 * What `ServicesProvider` is, for the element's mount, with the page's message
 * store as an option. Imported by file path, not through the package: the
 * public `ServicesProvider` takes no store, and goes with the React interface.
 */
export function MountedServicesProvider({
  services,
  messageStore,
  children,
}: MountedServicesProviderProps) {
  return (
    <ServicesContext.Provider value={services}>
      <ActiveMessagesProvider services={services} store={messageStore}>
        <BasemapAvailabilityProvider>{children}</BasemapAvailabilityProvider>
      </ActiveMessagesProvider>
    </ServicesContext.Provider>
  );
}
