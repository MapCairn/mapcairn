// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMessageCatalogue,
  type MessageStore,
  type MessageStoreState,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import {
  activeMessages,
  createActiveMessageSource,
} from "./activeMessageSource";

const LANGUAGES = {
  defaultLanguage: "en-GB",
  languages: [{ tag: "en-GB", label: "English" }],
  load: () => new FakeMessageCatalogue(),
};

function stateIn(language: string, failed: string | null = null) {
  return {
    messages: new FakeMessageCatalogue({ language }),
    failed,
    retrying: false,
  } satisfies MessageStoreState;
}

function pageStore(): MessageStore {
  const state = stateIn("af");
  return {
    getState: () => state,
    getInitialState: () => state,
    subscribe: () => () => undefined,
    retry: vi.fn(),
  };
}

describe("activeMessages", () => {
  it("is the store's catalogue when the host offers languages, and the services' own when not", () => {
    const services = createFakeServices();
    const state = stateIn("af");

    expect(activeMessages({ ...services, languages: LANGUAGES }, state)).toBe(
      state.messages,
    );
    expect(activeMessages({ ...services, languages: undefined }, state)).toBe(
      services.messages,
    );
  });
});

describe("createActiveMessageSource", () => {
  it("reads the page's store when it gives one, and leaves it alone", () => {
    const store = pageStore();
    const source = createActiveMessageSource(createFakeServices(), store);

    expect(source.store).toBe(store);
    expect(() => source.sync(createFakeServices())).not.toThrow();
  });

  it("makes a store of its own from the services when the page gives none", () => {
    const services = createFakeServices();
    const source = createActiveMessageSource(services);

    expect(source.store.getState().messages).toBe(services.messages);
    expect(createActiveMessageSource(services).store).not.toBe(source.store);
  });

  it("speaks the services' messages and has no load for a host with no languages", () => {
    const services = createFakeServices();
    const source = createActiveMessageSource(services, pageStore());

    const view = source.read(
      { ...services, languages: undefined },
      stateIn("af"),
    );

    expect(view.messages).toBe(services.messages);
    expect(view.load).toBeNull();
  });

  it("speaks the store's messages and offers a retry for a host with languages", () => {
    const services = createFakeServices();
    const store = pageStore();
    const source = createActiveMessageSource(services, store);
    const state = stateIn("af", "fr");

    const view = source.read({ ...services, languages: LANGUAGES }, state);

    expect(view.messages).toBe(state.messages);
    expect(view.load?.failed).toBe("fr");
    view.load?.retry();
    expect(store.retry).toHaveBeenCalledOnce();
  });

  it("gives the same view until the catalogue or the load changes", () => {
    const services = { ...createFakeServices(), languages: LANGUAGES };
    const source = createActiveMessageSource(services, pageStore());
    const state = stateIn("af");

    const first = source.read(services, state);

    expect(source.read(services, state)).toBe(first);
    expect(source.read(services, { ...state, failed: "fr" })).not.toBe(first);
    expect(source.read(services, stateIn("en-GB"))).not.toBe(first);
  });

  it("keeps the same load while only the catalogue changes", () => {
    const services = { ...createFakeServices(), languages: LANGUAGES };
    const source = createActiveMessageSource(services, pageStore());

    const first = source.read(services, stateIn("af"));
    const second = source.read(services, stateIn("en-GB"));

    expect(second.load).toBe(first.load);
  });

  it("hands a store of its own the services it is synced with", () => {
    const services = createFakeServices();
    const source = createActiveMessageSource(services);
    const other = new FakeMessageCatalogue({ language: "zz" });
    source.sync({ ...services, messages: other });

    expect(source.store.getState().messages).toBe(other);
  });
});
