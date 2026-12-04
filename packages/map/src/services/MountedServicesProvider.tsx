// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageStore, Services } from "@mapcairn/core";
import type { ReactNode } from "react";
import type { IdFactory } from "../ids/idFactory";
import { IdFactoryContext } from "../ids/useScopedId";
import { ActiveMessagesProvider } from "./activeMessages";
import { BasemapAvailabilityProvider } from "./basemapAvailability";
import type { BasemapAvailabilityStore } from "./basemapAvailabilityStore";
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
  /**
   * The store of the basemaps that are not working, which the page made and
   * disposes with the map. Left out, the provider keeps one while mounted.
   */
  readonly basemapAvailability?: BasemapAvailabilityStore;
  /**
   * The ids of this map, which the page made. Left out, a tree that asks for
   * an id gets one from a factory shared by every tree without one.
   */
  readonly ids?: IdFactory;
  readonly children: ReactNode;
}

/**
 * What `ServicesProvider` is, for the element's mount, with the page's message
 * store, basemap availability and id factory as options. Imported by file
 * path, not through the package: the public `ServicesProvider` takes none of
 * them, and goes with the React interface.
 */
export function MountedServicesProvider({
  services,
  messageStore,
  basemapAvailability,
  ids,
  children,
}: MountedServicesProviderProps) {
  return (
    <ServicesContext.Provider value={services}>
      <IdFactoryContext.Provider value={ids ?? null}>
        <ActiveMessagesProvider services={services} store={messageStore}>
          <BasemapAvailabilityProvider store={basemapAvailability}>
            {children}
          </BasemapAvailabilityProvider>
        </ActiveMessagesProvider>
      </IdFactoryContext.Provider>
    </ServicesContext.Provider>
  );
}
