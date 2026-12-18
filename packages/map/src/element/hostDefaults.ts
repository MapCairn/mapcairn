// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { emptyLayerCatalogue, type Services } from "@mapcairn/core";
import type { MapDefaults } from "./defaults";
import { requireServices } from "./requireServices";

/**
 * The defaults of `@mapcairn/map`'s own definition, which has no adapter or
 * browser service to add: the page's `services` is the whole of `Services`.
 * A theme or a language the page wrote on the element wins: it is written to
 * the settings on every draw and redraw, and otherwise they are left as the
 * host has them. Removing the `theme` attribute writes `system`, as it does for
 * the bundle's element. Nothing is disposed, because everything is the host's.
 */
export const HOST_DEFAULTS: MapDefaults = {
  definition: "defineMapCairnElement from @mapcairn/map",
  waitsForServices: true,
  checkProvided: requireServices,
  offeredBy: ({ basemaps, layers, languages }) => ({
    basemaps,
    // A host with no layers of its own supplies this one.
    layers: layers === emptyLayerCatalogue ? undefined : layers,
    languages,
  }),
  adapterFactory: (provided) => requireServices(provided).createMapAdapter,
  buildServices: ({
    provided,
    basemaps,
    layers,
    languages,
    theme,
    language,
  }) => {
    const services: Services = {
      ...requireServices(provided),
      basemaps,
      layers,
      ...(languages === undefined ? {} : { languages }),
    };
    if (theme !== undefined) {
      services.settings.set({ theme });
    }
    if (language !== null) {
      services.settings.set({ language });
    }
    return { services, dispose: () => {} };
  },
};
