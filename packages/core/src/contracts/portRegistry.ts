// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeClipboard } from "../fakes/FakeClipboard";
import { FakeDevicePreferences } from "../fakes/FakeDevicePreferences";
import { FakeFeatureQuery } from "../fakes/FakeFeatureQuery";
import { FakeFileOpener } from "../fakes/FakeFileOpener";
import { FakeFileSaver } from "../fakes/FakeFileSaver";
import { FakeLayerCatalogue } from "../fakes/FakeLayerCatalogue";
import { FakeLayerSource } from "../fakes/FakeLayerSource";
import { FakeLocationProvider } from "../fakes/FakeLocationProvider";
import { createFakeMapAdapterFactory } from "../fakes/FakeMapAdapter";
import { FakeMessageCatalogue } from "../fakes/FakeMessageCatalogue";
import { FakeRoutingProvider } from "../fakes/FakeRoutingProvider";
import { FakeSearchProvider } from "../fakes/FakeSearchProvider";
import { FakeSuggestionProvider } from "../fakes/FakeSuggestionProvider";
import { FakeThemeSource } from "../fakes/FakeThemeSource";
import { MemoryFeatureSelection } from "../fakes/MemoryFeatureSelection";
import { MemorySettingsStore } from "../fakes/MemorySettingsStore";
import { MemoryUrlState } from "../fakes/MemoryUrlState";
import type { Services } from "../ports/services";
import { runClipboardContract } from "./clipboard.contract";
import { runDevicePreferencesContract } from "./devicePreferences.contract";
import { runFeatureQueryContract } from "./featureQuery.contract";
import { runFeatureSelectionContract } from "./featureSelection.contract";
import { runFileOpenerContract } from "./fileOpener.contract";
import { runFileSaverContract } from "./fileSaver.contract";
import { runLayerCatalogueContract } from "./layerCatalogue.contract";
import { runLayerSourceContract } from "./layerSource.contract";
import { runLocationProviderContract } from "./locationProvider.contract";
import { runMapAdapterContract } from "./mapAdapter.contract";
import { runMessageCatalogueContract } from "./messageCatalogue.contract";
import { runRoutingProviderContract } from "./routingProvider.contract";
import { runSearchProviderContract } from "./searchProvider.contract";
import { runSettingsStoreContract } from "./settingsStore.contract";
import { runSuggestionProviderContract } from "./suggestionProvider.contract";
import { runThemeSourceContract } from "./themeSource.contract";
import { runUrlStateContract } from "./urlState.contract";

/**
 * Every key of `Services`, kept by hand. The `satisfies` clause rejects a
 * name that is not a service, and `PortsAreExhaustive` rejects a service
 * missing from this list, so adding a service without updating the list is a
 * type error.
 *
 * The names `selection` and `featureQuery` are stable. The types of those two
 * ports are `@beta` and may change in a minor release.
 */
export const PORT_NAMES = [
  "createMapAdapter",
  "search",
  "suggestions",
  "location",
  "settings",
  "clipboard",
  "fileSaver",
  "fileOpener",
  "url",
  "theme",
  "messages",
  "preferences",
  "layers",
  "layerSource",
  "routing",
  "selection",
  "featureQuery",
] as const satisfies readonly (keyof Services)[];

/** The name of one port, as it appears on `Services`. */
export type PortName = (typeof PORT_NAMES)[number];

/**
 * The ports a host may leave out. Each is an optional key of `Services`, so
 * the ui must work without it. The reference host builds a real adapter for
 * each of these except the ones in {@link HOST_SUPPLIED_PORT_NAMES}.
 *
 * The names `selection` and `featureQuery` are stable. The types of those two
 * ports are `@beta` and may change in a minor release.
 */
export const OPTIONAL_PORT_NAMES = [
  "featureQuery",
  "fileOpener",
  "routing",
  "selection",
  "suggestions",
] as const satisfies readonly PortName[];

/**
 * The optional ports that `createServices()` leaves out, because the data
 * they hold belongs to the host that supplies them and an inert one would be
 * dead code in production. They still have a fake and a contract suite.
 *
 * The names `selection` and `featureQuery` are stable. The types of those two
 * ports are `@beta` and may change in a minor release.
 */
export const HOST_SUPPLIED_PORT_NAMES = [
  "featureQuery",
  "selection",
] as const satisfies readonly (typeof OPTIONAL_PORT_NAMES)[number][];

/**
 * The `Services` entries that are plain data a host supplies, not ports: they
 * have one shape and no second implementation, so they have no fake and no
 * contract suite. The basemaps and the languages a host offers are the two.
 */
export const DATA_SERVICE_NAMES = [
  "basemaps",
  "languages",
] as const satisfies readonly (keyof Services)[];

type AssertNever<T extends never> = T;

/**
 * Fails to compile when a `Services` key is neither in {@link PORT_NAMES} nor
 * in {@link DATA_SERVICE_NAMES}. Kept out of the exports: in a rolled-up
 * declaration it would read the host's `Services`, so a host that adds a
 * service by declaration merging would fail its own type check.
 */
// biome-ignore lint/correctness/noUnusedVariables: the alias is its own check, and is read by no code
type PortsAreExhaustive = AssertNever<
  Exclude<keyof Services, PortName | (typeof DATA_SERVICE_NAMES)[number]>
>;

/** The contract runner for each port, with its exact subject type. */
export interface PortContractRunners {
  /**
   * The contract suite for the map adapter.
   *
   * @beta Part of the `MapAdapter` port, which can still change in a 1.x release.
   */
  readonly createMapAdapter: typeof runMapAdapterContract;
  /** The contract suite for the search provider. */
  readonly search: typeof runSearchProviderContract;
  /** The contract suite for the suggestion provider. */
  readonly suggestions: typeof runSuggestionProviderContract;
  /** The contract suite for the location provider. */
  readonly location: typeof runLocationProviderContract;
  /** The contract suite for the settings store. */
  readonly settings: typeof runSettingsStoreContract;
  /** The contract suite for the clipboard. */
  readonly clipboard: typeof runClipboardContract;
  /** The contract suite for the file saver. */
  readonly fileSaver: typeof runFileSaverContract;
  /** The contract suite for the file opener. */
  readonly fileOpener: typeof runFileOpenerContract;
  /** The contract suite for the address state. */
  readonly url: typeof runUrlStateContract;
  /** The contract suite for the theme source. */
  readonly theme: typeof runThemeSourceContract;
  /** The contract suite for the message catalogue. */
  readonly messages: typeof runMessageCatalogueContract;
  /** The contract suite for the device preferences. */
  readonly preferences: typeof runDevicePreferencesContract;
  /** The contract suite for the layer catalogue. */
  readonly layers: typeof runLayerCatalogueContract;
  /** The contract suite for the layer source. */
  readonly layerSource: typeof runLayerSourceContract;
  /** The contract suite for the routing provider. */
  readonly routing: typeof runRoutingProviderContract;
  /**
   * The contract suite for the feature selection. Beta with `FeatureSelection`.
   *
   * @beta
   */
  readonly selection: typeof runFeatureSelectionContract;
  /**
   * The contract suite for the feature query. Beta with `FeatureQuery`.
   *
   * @beta
   */
  readonly featureQuery: typeof runFeatureQueryContract;
}

/** What the registry holds for one port. */
export interface PortEntry<K extends PortName> {
  /** Builds the fake for this port. */
  readonly createFake: () => NonNullable<Services[K]>;
  /** Registers the shared contract suite for this port. */
  readonly runContract: PortContractRunners[K];
}

/** One `PortEntry` for every port. A missing port is a type error. */
export type PortRegistry = { readonly [K in PortName]: PortEntry<K> };

/**
 * Maps every port to its fake and its contract suite. The coverage test
 * compares this against the keys of `Services`.
 *
 * The names `selection` and `featureQuery` are stable. The types of those two
 * ports are `@beta` and may change in a minor release.
 */
export const PORT_REGISTRY: PortRegistry = {
  createMapAdapter: {
    createFake: () => createFakeMapAdapterFactory(),
    runContract: runMapAdapterContract,
  },
  search: {
    createFake: () => new FakeSearchProvider(),
    runContract: runSearchProviderContract,
  },
  suggestions: {
    createFake: () => new FakeSuggestionProvider(),
    runContract: runSuggestionProviderContract,
  },
  location: {
    createFake: () => new FakeLocationProvider(),
    runContract: runLocationProviderContract,
  },
  settings: {
    createFake: () => new MemorySettingsStore(),
    runContract: runSettingsStoreContract,
  },
  clipboard: {
    createFake: () => new FakeClipboard(),
    runContract: runClipboardContract,
  },
  fileSaver: {
    createFake: () => new FakeFileSaver(),
    runContract: runFileSaverContract,
  },
  fileOpener: {
    createFake: () => new FakeFileOpener(),
    runContract: runFileOpenerContract,
  },
  url: {
    createFake: () => new MemoryUrlState(),
    runContract: runUrlStateContract,
  },
  theme: {
    createFake: () => new FakeThemeSource(),
    runContract: runThemeSourceContract,
  },
  messages: {
    createFake: () => new FakeMessageCatalogue(),
    runContract: runMessageCatalogueContract,
  },
  preferences: {
    createFake: () => new FakeDevicePreferences(),
    runContract: runDevicePreferencesContract,
  },
  layers: {
    createFake: () => new FakeLayerCatalogue(),
    runContract: runLayerCatalogueContract,
  },
  layerSource: {
    createFake: () => new FakeLayerSource(),
    runContract: runLayerSourceContract,
  },
  routing: {
    createFake: () => new FakeRoutingProvider(),
    runContract: runRoutingProviderContract,
  },
  selection: {
    createFake: () => new MemoryFeatureSelection(),
    runContract: runFeatureSelectionContract,
  },
  featureQuery: {
    createFake: () => new FakeFeatureQuery(),
    runContract: runFeatureQueryContract,
  },
};
