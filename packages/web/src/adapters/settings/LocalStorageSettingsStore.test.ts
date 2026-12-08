// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  LANGUAGE_STORAGE_KEY,
  PROJECTION_STORAGE_KEY,
  type Settings,
  THEME_STORAGE_KEY,
} from "@mapcairn/core";
import { runSettingsStoreContract } from "@mapcairn/core/contracts";
import { describe, expect, it } from "vitest";
import {
  LocalStorageSettingsStore,
  type StorageEventTarget,
} from "./LocalStorageSettingsStore";

/** A Storage that behaves like the real one and can be told to throw. */
class FakeStorage implements Storage {
  readonly #items = new Map<string, string>();
  failReads = false;
  failWrites = false;

  get length(): number {
    return this.#items.size;
  }
  clear(): void {
    this.#items.clear();
  }
  getItem(key: string): string | null {
    if (this.failReads) {
      throw new DOMException("blocked", "SecurityError");
    }
    return this.#items.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.#items.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.#items.delete(key);
  }
  setItem(key: string, value: string): void {
    if (this.failWrites) {
      throw new DOMException("full", "QuotaExceededError");
    }
    this.#items.set(key, value);
  }
  /** Writes without the failure switches, as another tab would. */
  put(key: string, value: string): void {
    this.#items.set(key, value);
  }
  keys(): string[] {
    return [...this.#items.keys()];
  }
}

class FakeEvents implements StorageEventTarget {
  readonly listeners = new Set<(event: Event) => void>();
  addEventListener(_type: "storage", listener: (event: Event) => void): void {
    this.listeners.add(listener);
  }
  removeEventListener(
    _type: "storage",
    listener: (event: Event) => void,
  ): void {
    this.listeners.delete(listener);
  }
  fire(key: string | null, storageArea: Storage | null): void {
    const event = Object.assign(new Event("storage"), { key, storageArea });
    for (const listener of [...this.listeners]) {
      listener(event);
    }
  }
}

function setup(seed: Record<string, string> = {}) {
  const storage = new FakeStorage();
  for (const [key, value] of Object.entries(seed)) {
    storage.put(key, value);
  }
  const events = new FakeEvents();
  const store = new LocalStorageSettingsStore({
    getStorage: () => storage,
    events,
  });
  return { storage, events, store };
}

const VIEW = { center: { lat: -33.9, lng: 18.4 }, zoom: 11, bearing: 90 };

runSettingsStoreContract("LocalStorageSettingsStore", () => {
  const { store } = setup();
  return {
    store,
    controls: {
      createBlocked: () =>
        new LocalStorageSettingsStore({
          getStorage: () => {
            throw new DOMException("blocked", "SecurityError");
          },
          events: undefined,
        }),
    },
  };
});

describe("LocalStorageSettingsStore", () => {
  it("is persistent when storage works and leaves no probe key behind", () => {
    const { store, storage } = setup();
    expect(store.persistent).toBe(true);
    expect(storage.keys()).toEqual([]);
  });

  it("stores the theme as a plain string under the shared key", () => {
    const { store, storage } = setup();
    store.set({ theme: "dark" });
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe("dark");
  });

  it("stores every other setting as JSON under its own key", () => {
    const { store, storage } = setup();
    store.set({
      units: "imperial",
      zoomButtons: false,
      projection: "globe",
      basemapId: "positron",
      lastView: VIEW,
      language: "af",
    });
    expect(storage.getItem("mapcairn:units")).toBe('"imperial"');
    expect(storage.getItem("mapcairn:language")).toBe('"af"');
    expect(LANGUAGE_STORAGE_KEY).toBe("mapcairn:language");
    expect(storage.getItem("mapcairn:zoomButtons")).toBe("false");
    expect(storage.getItem("mapcairn:projection")).toBe('"globe"');
    // The pre-paint script reads the same key to paint a globe's placeholder.
    expect(PROJECTION_STORAGE_KEY).toBe("mapcairn:projection");
    expect(storage.getItem("mapcairn:basemapId")).toBe('"positron"');
    expect(JSON.parse(storage.getItem("mapcairn:lastView") ?? "null")).toEqual(
      VIEW,
    );
  });

  it("reads back what an earlier visit stored", () => {
    const { store } = setup({
      [THEME_STORAGE_KEY]: "light",
      "mapcairn:units": '"imperial"',
      "mapcairn:zoomButtons": "true",
      "mapcairn:projection": '"globe"',
      "mapcairn:basemapId": '"osm"',
      "mapcairn:lastView": JSON.stringify(VIEW),
      "mapcairn:language": '"af"',
    });
    expect(store.get()).toEqual({
      theme: "light",
      units: "imperial",
      zoomButtons: true,
      projection: "globe",
      basemapId: "osm",
      lastView: VIEW,
      language: "af",
    });
  });

  it("ignores a Save data choice stored before the setting was removed, and leaves it alone", () => {
    const { store, storage } = setup({ "mapcairn:saveData": "true" });
    expect(store.get()).not.toHaveProperty("saveData");
    store.set({ units: "imperial" });
    expect(store.get()).not.toHaveProperty("saveData");
    expect(storage.getItem("mapcairn:units")).toBe('"imperial"');
  });

  it("keeps a Liberty choice saved before Bright became the default", () => {
    const { store } = setup({ "mapcairn:basemapId": '"liberty"' });
    expect(store.get().basemapId).toBe("liberty");
  });

  it("has no basemap choice when nothing is saved, so the default follows the theme, and saves nothing until a choice is made", () => {
    const { store, storage } = setup({});
    expect(store.get().basemapId).toBeNull();
    store.set({ units: "imperial" });
    expect(storage.getItem("mapcairn:basemapId")).toBeNull();
  });

  it("replaces invalid stored values with the defaults", () => {
    const { store } = setup({
      [THEME_STORAGE_KEY]: '"dark"',
      "mapcairn:units": '"furlongs"',
      "mapcairn:zoomButtons": '"yes"',
      "mapcairn:projection": '"cube"',
      "mapcairn:basemapId": '"Not A Basemap!"',
      "mapcairn:lastView":
        '{"center":{"lat":200,"lng":0},"zoom":3,"bearing":0}',
      "mapcairn:language": '"not a tag!"',
    });
    expect(store.get()).toEqual({
      theme: "system",
      units: "metric",
      zoomButtons: null,
      projection: "flat",
      basemapId: null,
      lastView: null,
      language: null,
    });
  });

  it("keeps a stored Bright as a choice, because only a pick is ever saved", () => {
    const { store } = setup({ "mapcairn:basemapId": '"bright"' });
    expect(store.get().basemapId).toBe("bright");
  });

  it("reads a stored null as no choice, and writes one when a choice is cleared", () => {
    const { store, storage } = setup({ "mapcairn:basemapId": '"osm"' });
    store.set({ basemapId: null });
    expect(store.get().basemapId).toBeNull();
    expect(storage.getItem("mapcairn:basemapId")).toBe("null");
    expect(
      setup({ "mapcairn:basemapId": "null" }).store.get().basemapId,
    ).toBeNull();
  });

  it("reads a stored language tag, and ignores anything that is not a tag", () => {
    expect(setup({ "mapcairn:language": '"en-GB"' }).store.get().language).toBe(
      "en-GB",
    );
    for (const raw of ["af", "1", "true", '""', '"x"', '"a b"', "{not json"]) {
      expect(setup({ "mapcairn:language": raw }).store.get().language).toBe(
        null,
      );
    }
  });

  it("deletes a tour answer stored before the tour was removed, and keeps no such setting", () => {
    const { store, storage } = setup({
      "mapcairn:tourSeen": "1",
      "mapcairn:units": '"imperial"',
    });
    expect(storage.getItem("mapcairn:tourSeen")).toBeNull();
    expect(storage.getItem("mapcairn:units")).toBe('"imperial"');
    expect(store.get()).not.toHaveProperty("tourSeen");
  });

  it("leaves a tour answer alone where storage is not writable", () => {
    const values = new Map([["mapcairn:tourSeen", "1"]]);
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: (key: string) => {
        values.delete(key);
      },
    } as unknown as Storage;
    expect(
      () =>
        new LocalStorageSettingsStore({
          getStorage: () => storage,
          events: undefined,
        }),
    ).not.toThrow();
    expect(values.get("mapcairn:tourSeen")).toBe("1");
  });

  it("starts, and keeps the stored settings, when a tour answer cannot be deleted", () => {
    const storage = new FakeStorage();
    storage.put("mapcairn:tourSeen", "1");
    storage.put("mapcairn:units", '"imperial"');
    const { removeItem } = storage;
    storage.removeItem = (key: string) => {
      if (key === "mapcairn:tourSeen") {
        throw new DOMException("blocked", "SecurityError");
      }
      removeItem.call(storage, key);
    };
    let store: LocalStorageSettingsStore | undefined;
    expect(() => {
      store = new LocalStorageSettingsStore({
        getStorage: () => storage,
        events: undefined,
      });
    }).not.toThrow();
    expect(store?.get().units).toBe("imperial");
  });

  it("replaces unparseable and wrongly shaped JSON with the defaults", () => {
    for (const lastView of [
      "{not json",
      "null",
      "42",
      '{"center":null,"zoom":3,"bearing":0}',
      '{"center":{"lat":0,"lng":0},"zoom":99,"bearing":0}',
      '{"center":{"lat":0,"lng":0},"zoom":3,"bearing":"north"}',
    ]) {
      const { store } = setup({ "mapcairn:lastView": lastView });
      expect(store.get().lastView).toBeNull();
    }
  });

  it("does not notify when the same view is set again as a new object", () => {
    const { store } = setup();
    store.set({ lastView: VIEW });
    const before = store.get();
    let calls = 0;
    store.subscribe(() => {
      calls += 1;
    });
    store.set({ lastView: { ...VIEW, center: { ...VIEW.center } } });
    expect(calls).toBe(0);
    expect(store.get()).toBe(before);
  });

  it("writes only the keys that changed", () => {
    const { store, storage } = setup();
    store.set({ units: "imperial" });
    expect(storage.keys()).toEqual(["mapcairn:units"]);
  });

  it("does not remember changes, and says so, when the write probe fails", () => {
    const storage = new FakeStorage();
    storage.failWrites = true;
    const store = new LocalStorageSettingsStore({
      getStorage: () => storage,
      events: undefined,
    });
    expect(store.persistent).toBe(false);
    store.set({ units: "imperial" });
    expect(store.get().units).toBe("imperial");
    expect(storage.keys()).toEqual([]);
  });

  it("still reads stored values when only writes are blocked", () => {
    const storage = new FakeStorage();
    storage.put("mapcairn:units", '"imperial"');
    storage.failWrites = true;
    const store = new LocalStorageSettingsStore({
      getStorage: () => storage,
      events: undefined,
    });
    expect(store.persistent).toBe(false);
    expect(store.get().units).toBe("imperial");
  });

  it("reports not persistent when there is no storage at all", () => {
    const store = new LocalStorageSettingsStore({
      getStorage: () => undefined,
      events: undefined,
    });
    expect(store.persistent).toBe(false);
    store.set({ theme: "dark" });
    expect(store.get().theme).toBe("dark");
  });

  it("falls back to memory when a later write fails", () => {
    const { store, storage } = setup();
    expect(store.persistent).toBe(true);
    storage.failWrites = true;
    store.set({ units: "imperial" });
    expect(store.persistent).toBe(false);
    expect(store.get().units).toBe("imperial");
    storage.failWrites = false;
    store.set({ theme: "dark" });
    expect(storage.keys()).toEqual([]);
  });

  it("falls back to memory when storage disappears after construction", () => {
    let available = true;
    const storage = new FakeStorage();
    const store = new LocalStorageSettingsStore({
      getStorage: () => (available ? storage : undefined),
      events: undefined,
    });
    available = false;
    store.set({ units: "imperial" });
    expect(store.persistent).toBe(false);
    expect(store.get().units).toBe("imperial");
  });

  it("uses the global localStorage by default", () => {
    localStorage.clear();
    const store = new LocalStorageSettingsStore();
    expect(store.persistent).toBe(true);
    store.set({ theme: "light" });
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    localStorage.clear();
  });

  /**
   * The stored values are public API (`public-api.md`, "Stored settings"): these
   * literals are the formats an earlier 1.x release wrote, and must keep
   * reading as the same choice.
   */
  describe("stored values", () => {
    // Do not edit an existing row: each is a format a released version wrote.
    // A format change adds a reader for the old value and keeps its row.
    const WRITTEN_BY_AN_EARLIER_RELEASE: ReadonlyArray<
      readonly [keyof Settings, string, string, unknown]
    > = [
      ["lastView", "mapcairn:lastView", JSON.stringify(VIEW), VIEW],
      ["language", "mapcairn:language", '"af"', "af"],
      ["theme", THEME_STORAGE_KEY, "system", "system"],
      ["theme", THEME_STORAGE_KEY, "light", "light"],
      ["theme", THEME_STORAGE_KEY, "dark", "dark"],
      ["units", "mapcairn:units", '"metric"', "metric"],
      ["units", "mapcairn:units", '"imperial"', "imperial"],
      ["zoomButtons", "mapcairn:zoomButtons", "true", true],
      ["zoomButtons", "mapcairn:zoomButtons", "false", false],
      ["zoomButtons", "mapcairn:zoomButtons", "null", null],
      ["projection", "mapcairn:projection", '"flat"', "flat"],
      ["projection", "mapcairn:projection", '"globe"', "globe"],
      ["basemapId", "mapcairn:basemapId", '"positron"', "positron"],
      ["basemapId", "mapcairn:basemapId", "null", null],
      ["language", "mapcairn:language", '"en-GB"', "en-GB"],
      ["language", "mapcairn:language", "null", null],
    ];

    it.each(WRITTEN_BY_AN_EARLIER_RELEASE)(
      "reads %s from %s = %s as %j",
      (name, key, raw, expected) => {
        const { store } = setup({ [key]: raw });
        expect(store.get()[name]).toEqual(expected);
      },
    );

    it("reads a saved view with any bearing, the zoom and coordinate limits, and extra fields", () => {
      const raw = JSON.stringify({
        center: { lat: -90, lng: 180 },
        zoom: 24,
        bearing: -270.5,
        pitch: 45,
      });
      expect(setup({ "mapcairn:lastView": raw }).store.get().lastView).toEqual({
        center: { lat: -90, lng: 180 },
        zoom: 24,
        bearing: -270.5,
      });
    });

    it("reads back what it wrote, through a new store over the same storage", () => {
      const { store, storage } = setup();
      const written = {
        theme: "dark",
        units: "imperial",
        zoomButtons: false,
        projection: "globe",
        basemapId: "osm",
        lastView: VIEW,
        language: "af",
      } as const;
      store.set(written);
      const later = new LocalStorageSettingsStore({
        getStorage: () => storage,
        events: undefined,
      });
      expect(later.get()).toEqual(written);
    });

    it("falls back to the default for each value that is no longer valid, and never throws", () => {
      const unknown: ReadonlyArray<readonly [string, string[]]> = [
        [THEME_STORAGE_KEY, ["purple", "Dark", '"dark"', "", "null", "{}"]],
        [
          "mapcairn:lastView",
          [
            "[]",
            '{"center":"here","zoom":3,"bearing":0}',
            '{"center":[1,2],"zoom":3,"bearing":0}',
            '{"center":{"lat":"1","lng":0},"zoom":3,"bearing":0}',
            '{"center":{"lat":0,"lng":"1"},"zoom":3,"bearing":0}',
            '{"center":{"lat":0,"lng":181},"zoom":3,"bearing":0}',
            '{"center":{"lat":0,"lng":0},"zoom":-1,"bearing":0}',
            '{"center":{"lat":0,"lng":0},"bearing":0}',
            '{"center":{"lat":0,"lng":0},"zoom":3}',
          ],
        ],
        ["mapcairn:units", ['"nautical"', '"Imperial"', "1", "null", "{"]],
        ["mapcairn:zoomButtons", ['"true"', "1", "0", "[]", "{"]],
        ["mapcairn:projection", ['"cube"', '"Globe"', "true", "null", "{"]],
        ["mapcairn:basemapId", ["42", "true", '""', '"a/b"', "{", "[]"]],
        ["mapcairn:language", ["42", '"en_GB"', "[]", "{"]],
      ];
      for (const [key, values] of unknown) {
        for (const raw of values) {
          expect(() => setup({ [key]: raw })).not.toThrow();
          const defaults = setup().store.get();
          expect(setup({ [key]: raw }).store.get()).toEqual(defaults);
        }
      }
    });

    it("keeps the other six settings when any one stored value is invalid", () => {
      const valid: Settings = {
        theme: "dark",
        units: "imperial",
        zoomButtons: false,
        projection: "globe",
        basemapId: "osm",
        lastView: VIEW,
        language: "af",
      };
      const seed: Record<keyof Settings, [string, string]> = {
        theme: [THEME_STORAGE_KEY, "dark"],
        units: ["mapcairn:units", '"imperial"'],
        zoomButtons: ["mapcairn:zoomButtons", "false"],
        projection: ["mapcairn:projection", '"globe"'],
        basemapId: ["mapcairn:basemapId", '"osm"'],
        lastView: ["mapcairn:lastView", JSON.stringify(VIEW)],
        language: ["mapcairn:language", '"af"'],
      };
      const names = Object.keys(seed) as Array<keyof Settings>;
      expect(
        setup(Object.fromEntries(Object.values(seed))).store.get(),
      ).toEqual(valid);
      for (const corrupted of names) {
        const stored = Object.fromEntries(
          names.map((name) => [
            ...(name === corrupted ? [seed[name][0], "{not json"] : seed[name]),
          ]),
        );
        const { [corrupted]: _ignored, ...others } = valid;
        expect(setup(stored).store.get()).toMatchObject(others);
      }
    });
  });

  describe("other tabs", () => {
    it("listens only while someone is subscribed", () => {
      const { store, events } = setup();
      expect(events.listeners.size).toBe(0);
      const first = store.subscribe(() => undefined);
      const second = store.subscribe(() => undefined);
      expect(events.listeners.size).toBe(1);
      first();
      expect(events.listeners.size).toBe(1);
      second();
      expect(events.listeners.size).toBe(0);
      second();
      expect(events.listeners.size).toBe(0);
    });

    it("adopts a change another tab made and notifies once", () => {
      const { store, storage, events } = setup();
      const seen: string[] = [];
      store.subscribe((settings) => seen.push(settings.units));
      storage.put("mapcairn:units", '"imperial"');
      events.fire("mapcairn:units", storage);
      expect(store.get().units).toBe("imperial");
      expect(seen).toEqual(["imperial"]);
    });

    it("adopts a theme change made in another tab", () => {
      const { store, storage, events } = setup();
      store.subscribe(() => undefined);
      storage.put(THEME_STORAGE_KEY, "dark");
      events.fire(THEME_STORAGE_KEY, storage);
      expect(store.get().theme).toBe("dark");
    });

    it("resets to the defaults when another tab clears storage", () => {
      const { store, storage, events } = setup({
        "mapcairn:units": '"imperial"',
      });
      store.subscribe(() => undefined);
      storage.clear();
      events.fire(null, storage);
      expect(store.get().units).toBe("metric");
    });

    it("ignores unrelated keys, other storage areas and echoes of its own state", () => {
      const { store, storage, events } = setup();
      let calls = 0;
      store.subscribe(() => {
        calls += 1;
      });
      storage.put("mapcairn:units", '"imperial"');
      events.fire("something-else", storage);
      events.fire("mapcairn:units", new FakeStorage());
      expect(calls).toBe(0);
      events.fire("mapcairn:units", storage);
      expect(calls).toBe(1);
      events.fire("mapcairn:units", storage);
      expect(calls).toBe(1);
    });

    it("keeps its values when storage cannot be read during a sync", () => {
      const { store, storage, events } = setup();
      store.set({ units: "imperial" });
      store.subscribe(() => undefined);
      storage.failReads = true;
      events.fire("mapcairn:units", storage);
      expect(store.get().units).toBe("imperial");
    });
  });
});
