// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createFormatterRegistry,
  type FeatureRef,
  type LayerDefinition,
  type LayerFeature,
  MemoryFeatureSelection,
  SAMPLE_ALERT_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_TILE_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { englishAnnounce } from "../ui/LiveRegion/englishAnnounce";
import {
  createSelectionSession,
  type SelectionSession,
} from "./selectionSession";
import type { DataLayerState } from "./useDataLayers";

const FEED = SAMPLE_FEED_LAYER.id;
const ALERTS = SAMPLE_ALERT_LAYER.id;
const IMAGERY = SAMPLE_TILE_LAYER.id;
const NOW = Date.UTC(2026, 10, 12, 12);

const ref = (layerId: string, featureId: string): FeatureRef => ({
  layerId,
  featureId,
});

function layerState(
  definition: LayerDefinition,
  enabled: boolean,
  features: readonly LayerFeature[] = [],
): DataLayerState {
  return {
    definition,
    enabled,
    controls: {},
    status: enabled ? { kind: "on" } : { kind: "off" },
    features,
    sortId: "",
    sorted: features,
  };
}

/** The feed layer, the alerts layer and the imagery layer, each on with these features. */
const feed = (...ids: string[]) =>
  layerState(
    SAMPLE_FEED_LAYER,
    true,
    ids.map((id) => samplePoint(id)),
  );
const alerts = (...ids: string[]) =>
  layerState(
    SAMPLE_ALERT_LAYER,
    true,
    ids.map((id) => samplePoint(id)),
  );
const imagery = () => layerState(SAMPLE_TILE_LAYER, true);

const announced = vi.fn();

interface SetupOptions {
  readonly store?: MemoryFeatureSelection;
  readonly formatters?: ReturnType<typeof createFormatterRegistry>;
  /** Left unset, the session is given no layers, as it is before the hook's first effect. */
  readonly layers?: readonly DataLayerState[];
  readonly catalogueReady?: boolean;
}

function setup({
  store = new MemoryFeatureSelection(),
  formatters = createFormatterRegistry(),
  layers,
  catalogueReady = true,
}: SetupOptions = {}) {
  const { messages } = createFakeServices();
  const speak = englishAnnounce(announced);
  const session = createCountingSession(
    createSelectionSession({
      store,
      announce: () => speak,
      messages: () => messages,
      formatters: () => formatters,
      now: () => NOW,
    }),
  );
  const states = { layers: layers ?? [] };
  const give = (next: readonly DataLayerState[], ready = catalogueReady) => {
    states.layers = next;
    session.setLayers({ layerStates: next, catalogueReady: ready });
  };
  if (layers) {
    give(layers);
  }
  const stop = session.connect();
  return {
    session,
    store,
    give,
    stop,
    states,
    entries: () => session.entriesFor(states.layers),
    statuses: () => session.entriesFor(states.layers).map((e) => e.status),
  };
}

/** Counts the times a session tells its listeners of a change. */
function createCountingSession(session: SelectionSession) {
  const counter = { changes: 0 };
  session.subscribe(() => {
    counter.changes += 1;
  });
  return Object.assign(session, { counter });
}

/** What has been said aloud, in order, with its priority. */
const said = () =>
  announced.mock.calls.map(([message, options]) => [
    message,
    options?.priority ?? "polite",
  ]);
const saidMessages = () => announced.mock.calls.map(([message]) => message);
const saidOfSelection = () =>
  saidMessages().filter((text) => /selected\.$/.test(text));

beforeEach(() => {
  announced.mockClear();
});

describe("createSelectionSession state", () => {
  it("starts empty with the store's references, outside select mode", () => {
    const store = new MemoryFeatureSelection();
    store.add([ref(FEED, "a")]);
    const { session } = setup({ store });
    expect(session.getSnapshot()).toEqual({
      refs: [ref(FEED, "a")],
      selecting: false,
      snapshots: new Map(),
    });
  });

  it("holds the select-mode flag, and tells nobody when it does not change", () => {
    const { session } = setup();
    session.setSelecting(true);
    expect(session.getSnapshot().selecting).toBe(true);
    const changes = session.counter.changes;
    session.setSelecting(true);
    expect(session.counter.changes).toBe(changes);
    session.setSelecting(false);
    expect(session.getSnapshot().selecting).toBe(false);
  });

  it("resolves a selected reference to the feature its layer has loaded", () => {
    const { session, entries } = setup({ layers: [feed("a", "b")] });
    session.toggle(ref(FEED, "b"));
    const [entry] = entries();
    expect(entry?.status === "shown" && entry.feature.id).toBe("b");
    expect(entry?.status === "shown" && entry.definition.id).toBe(FEED);
  });

  it("follows a change made outside, such as hydration, without a message", () => {
    const { store, statuses } = setup({ layers: [feed("a")] });
    store.replaceExternally([ref(FEED, "a")]);
    expect(statuses()).toEqual(["shown"]);
    expect(announced).not.toHaveBeenCalled();
  });

  it("takes the references again when it connects, in case they changed since it was made", () => {
    const store = new MemoryFeatureSelection();
    const session = createSelectionSession({
      store,
      announce: () => announced,
      messages: () => createFakeServices().messages,
      formatters: () => createFormatterRegistry(),
      now: () => NOW,
    });
    store.replaceExternally([ref(FEED, "a")]);
    expect(session.getSnapshot().refs).toEqual([]);
    const stop = session.connect();
    expect(session.getSnapshot().refs).toEqual([ref(FEED, "a")]);
    stop();
    store.replaceExternally([]);
    expect(session.getSnapshot().refs).toEqual([ref(FEED, "a")]);
  });

  it("tells nobody when it connects and the store holds what it already had", () => {
    const { session } = setup();
    const snapshot = session.getSnapshot();
    const changes = session.counter.changes;
    session.connect()();
    expect(session.getSnapshot()).toBe(snapshot);
    expect(session.counter.changes).toBe(changes);
  });

  it("keeps a reference whose layer is off as not shown, and shows it once the layer loads", () => {
    const store = new MemoryFeatureSelection();
    store.add([ref(FEED, "a")]);
    const { give, entries } = setup({
      store,
      layers: [layerState(SAMPLE_FEED_LAYER, false)],
    });
    expect(entries()).toEqual([{ status: "not-shown", ref: ref(FEED, "a") }]);
    give([feed("a")]);
    expect(entries()[0]?.status).toBe("shown");
  });

  it("keeps showing a feature its layer stops listing, from the snapshot taken while it was listed", () => {
    const { session, give, entries } = setup({ layers: [feed("a")] });
    session.toggle(ref(FEED, "a"));
    give([feed("z")]);
    const [entry] = entries();
    expect(entry?.status === "shown" && entry.feature.id).toBe("a");
  });

  it("refers to a feature the layer lists again by what the layer now holds", () => {
    const { session, give, entries } = setup({ layers: [feed("a")] });
    session.toggle(ref(FEED, "a"));
    give([
      layerState(SAMPLE_FEED_LAYER, true, [
        samplePoint("a", { title: "Renamed" }),
      ]),
    ]);
    const [entry] = entries();
    expect(entry?.status === "shown" && entry.feature.fields.title).toBe(
      "Renamed",
    );
  });

  it("keeps the same entries, and tells nobody, when new layer states change nothing the selection depends on", () => {
    const { session, give, entries, states } = setup({ layers: [feed("a")] });
    session.toggle(ref(FEED, "a"));
    const before = entries();
    const snapshot = session.getSnapshot();
    const changes = session.counter.changes;
    give(states.layers.map((layer) => ({ ...layer })));
    expect(session.getSnapshot()).toBe(snapshot);
    expect(session.counter.changes).toBe(changes);
    expect(entries()).toBe(before);
  });

  it("makes new entries when a layer's features change", () => {
    const { session, give, entries } = setup({ layers: [feed("a")] });
    session.toggle(ref(FEED, "a"));
    const before = entries();
    give([
      layerState(SAMPLE_FEED_LAYER, true, [
        samplePoint("a", { title: "Renamed" }),
      ]),
    ]);
    expect(entries()).not.toBe(before);
  });

  it("keeps the entries the same object while only the select mode changes", () => {
    const { session, entries } = setup({ layers: [feed("a")] });
    session.toggle(ref(FEED, "a"));
    const before = entries();
    session.setSelecting(true);
    expect(entries()).toBe(before);
  });
});

describe("createSelectionSession when layers turn off", () => {
  it("drops nothing: the references stay in the store and become not shown", () => {
    const { session, give, store, entries } = setup({ layers: [feed("a")] });
    session.toggle(ref(FEED, "a"));
    const held = store.getState();
    give([layerState(SAMPLE_FEED_LAYER, false)]);
    expect(store.getState()).toBe(held);
    expect(entries()).toEqual([{ status: "not-shown", ref: ref(FEED, "a") }]);
  });

  it("says nothing when several layers are turned off together", () => {
    const { session, give, store, statuses } = setup({
      layers: [feed("a"), alerts("b"), imagery()],
    });
    session.add([ref(FEED, "a"), ref(ALERTS, "b")]);
    announced.mockClear();
    const held = store.getState();
    give([
      layerState(SAMPLE_FEED_LAYER, false),
      layerState(SAMPLE_ALERT_LAYER, false),
      layerState(SAMPLE_TILE_LAYER, false),
    ]);
    expect(store.getState()).toBe(held);
    expect(announced).not.toHaveBeenCalled();
    expect(statuses()).toEqual(["not-shown", "not-shown"]);
  });

  it("shows the reference from its snapshot when the layer comes back before it reloads", () => {
    const { session, give, statuses } = setup({ layers: [feed("a")] });
    session.toggle(ref(FEED, "a"));
    give([layerState(SAMPLE_FEED_LAYER, false)]);
    expect(statuses()).toEqual(["not-shown"]);
    give([layerState(SAMPLE_FEED_LAYER, true)]);
    expect(statuses()).toEqual(["shown"]);
  });
});

describe("createSelectionSession when a layer leaves the catalogue", () => {
  const all = () => [feed("a", "b"), alerts("c"), imagery()];
  const without = (...ids: string[]) =>
    all().filter((layer) => !ids.includes(layer.definition.id));

  it("drops the references to the layer that left, once, in one message with the new total", () => {
    const { session, give, store, entries } = setup({ layers: all() });
    session.add([ref(FEED, "a"), ref(FEED, "b"), ref(ALERTS, "c")]);
    announced.mockClear();
    give(without(FEED));
    expect(store.getState()).toEqual([ref(ALERTS, "c")]);
    expect(entries().map((entry) => entry.ref)).toEqual([ref(ALERTS, "c")]);
    expect(saidOfSelection()).toEqual(["2 features removed. 1 selected."]);
  });

  it("changes the store once for the whole drop", () => {
    const { session, give, store } = setup({ layers: all() });
    session.add([ref(FEED, "a"), ref(FEED, "b")]);
    const listener = vi.fn();
    store.subscribe(listener);
    give(without(FEED));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("drops the references to a layer that was off when it left", () => {
    const { session, give, store } = setup({ layers: all() });
    session.toggle(ref(FEED, "a"));
    give([layerState(SAMPLE_FEED_LAYER, false), alerts("c"), imagery()]);
    expect(store.getState()).toEqual([ref(FEED, "a")]);
    give(without(FEED));
    expect(store.getState()).toEqual([]);
  });

  it("drops the references of several layers that leave together in one message", () => {
    const { session, give, store } = setup({ layers: all() });
    session.add([ref(FEED, "a"), ref(ALERTS, "c")]);
    announced.mockClear();
    give(without(FEED, ALERTS));
    expect(store.getState()).toEqual([]);
    expect(saidOfSelection()).toEqual(["2 features removed. 0 selected."]);
  });

  it("says nothing when the layer that left had no selected references", () => {
    const { session, give, store } = setup({ layers: all() });
    session.toggle(ref(FEED, "a"));
    announced.mockClear();
    give(without(ALERTS));
    expect(store.getState()).toEqual([ref(FEED, "a")]);
    expect(saidOfSelection()).toEqual([]);
  });

  it("drops nothing when a refresh brings the same layers, or a changed definition", () => {
    const { session, give, store } = setup({ layers: all() });
    session.toggle(ref(FEED, "a"));
    const held = store.getState();
    announced.mockClear();
    give(all());
    give([
      layerState(
        { ...SAMPLE_FEED_LAYER, name: "Changed" },
        true,
        feed("a", "b").features,
      ),
      alerts("c"),
      imagery(),
    ]);
    expect(store.getState()).toBe(held);
    expect(saidOfSelection()).toEqual([]);
  });

  it("drops nothing at mount, whatever the store holds for a layer the catalogue lacks", () => {
    const store = new MemoryFeatureSelection();
    store.add([ref("never-listed", "a"), ref(FEED, "b")]);
    const { entries } = setup({ store, layers: all() });
    expect(store.getState()).toEqual([
      ref("never-listed", "a"),
      ref(FEED, "b"),
    ]);
    expect(entries()).toHaveLength(2);
    expect(announced).not.toHaveBeenCalled();
  });

  it("drops nothing while the catalogue is not ready, nor when its first list arrives", () => {
    const store = new MemoryFeatureSelection();
    store.add([ref("never-listed", "a"), ref(FEED, "b")]);
    const { give } = setup({ store, layers: [], catalogueReady: false });
    give(without(FEED), true);
    expect(store.getState()).toEqual([
      ref("never-listed", "a"),
      ref(FEED, "b"),
    ]);
    expect(saidOfSelection()).toEqual([]);
  });

  it("drops a reference to a layer that leaves a later list, after a first load", () => {
    const store = new MemoryFeatureSelection();
    store.add([ref(FEED, "b")]);
    const { give } = setup({ store, layers: [], catalogueReady: false });
    give(all(), true);
    expect(store.getState()).toEqual([ref(FEED, "b")]);
    give(without(FEED), true);
    expect(store.getState()).toEqual([]);
  });

  it("compares the next ready list with the last ready one, whatever came between", () => {
    const store = new MemoryFeatureSelection();
    store.add([ref(FEED, "a")]);
    const { give } = setup({ store, layers: all() });
    give([], false);
    give([], false);
    expect(store.getState()).toEqual([ref(FEED, "a")]);
    give(all(), true);
    expect(store.getState()).toEqual([ref(FEED, "a")]);
    give([], false);
    give(without(FEED), true);
    expect(store.getState()).toEqual([]);
  });

  it("drops nothing for a reference the store hydrates after the layer has left", () => {
    const { give, store } = setup({ layers: all() });
    give(without(FEED));
    store.replaceExternally([ref(FEED, "a")]);
    expect(store.getState()).toEqual([ref(FEED, "a")]);
    expect(saidOfSelection()).toEqual([]);
  });

  it("drops the references again when the layer comes back and leaves a second time", () => {
    const { session, give, store } = setup({ layers: all() });
    session.toggle(ref(FEED, "a"));
    give(without(FEED));
    expect(store.getState()).toEqual([]);
    give(all());
    store.replaceExternally([ref(FEED, "a")]);
    give(without(FEED));
    expect(store.getState()).toEqual([]);
  });
});

describe("createSelectionSession messages", () => {
  const layers = () => [feed("a", "b", "c")];

  it("names a feature it toggles on and off, with the total, once each", () => {
    const { session } = setup({ layers: layers() });
    session.toggle(ref(FEED, "a"));
    session.toggle(ref(FEED, "b"));
    session.toggle(ref(FEED, "a"));
    expect(said()).toEqual([
      ["Added Point a. 1 selected.", "polite"],
      ["Added Point b. 2 selected.", "polite"],
      ["Removed Point a. 1 selected.", "polite"],
    ]);
  });

  it("names the feature with the host's formatters", () => {
    const { session } = setup({
      layers: [
        layerState(
          {
            ...SAMPLE_FEED_LAYER,
            card: { ...SAMPLE_FEED_LAYER.card, title: "{title|upper}" },
          },
          true,
          [samplePoint("a")],
        ),
      ],
      formatters: createFormatterRegistry({
        upper: (value) => String(value).toUpperCase(),
      }),
    });
    session.toggle(ref(FEED, "a"));
    expect(saidMessages()).toEqual(["Added POINT A. 1 selected."]);
  });

  it("counts several features added together in one message", () => {
    const { session } = setup({ layers: layers() });
    session.add([ref(FEED, "a"), ref(FEED, "b"), ref(FEED, "c")]);
    expect(said()).toEqual([["3 features added. 3 selected.", "polite"]]);
  });

  it("counts only the features that were new", () => {
    const { session } = setup({ layers: layers() });
    session.toggle(ref(FEED, "a"));
    announced.mockClear();
    session.add([ref(FEED, "a"), ref(FEED, "b")]);
    expect(saidMessages()).toEqual(["Added Point b. 2 selected."]);
  });

  it("says nothing when every feature was already selected", () => {
    const { session } = setup({ layers: layers() });
    session.toggle(ref(FEED, "a"));
    announced.mockClear();
    session.add([ref(FEED, "a"), ref(FEED, "a")]);
    session.add([]);
    expect(announced).not.toHaveBeenCalled();
  });

  it("counts a feature it cannot name, in the singular", () => {
    const { session } = setup({ layers: layers() });
    session.add([ref(FEED, "never-loaded")]);
    expect(saidMessages()).toEqual(["1 feature added. 1 selected."]);
    announced.mockClear();
    session.remove([ref(FEED, "never-loaded")]);
    expect(saidMessages()).toEqual(["1 feature removed. 0 selected."]);
  });

  it("counts several features removed together in one message", () => {
    const { session } = setup({ layers: layers() });
    session.add([ref(FEED, "a"), ref(FEED, "b"), ref(FEED, "c")]);
    announced.mockClear();
    session.remove([ref(FEED, "a"), ref(FEED, "b")]);
    expect(said()).toEqual([["2 features removed. 1 selected.", "polite"]]);
  });

  it("says nothing when it removes what was not selected", () => {
    const { session } = setup({ layers: layers() });
    session.remove([ref(FEED, "a")]);
    expect(announced).not.toHaveBeenCalled();
  });

  it("says when the selection was cleared, and nothing when it was already empty", () => {
    const { session, entries } = setup({ layers: layers() });
    session.clear();
    expect(announced).not.toHaveBeenCalled();
    session.toggle(ref(FEED, "a"));
    announced.mockClear();
    session.clear();
    expect(said()).toEqual([["Selection cleared.", "polite"]]);
    expect(entries()).toEqual([]);
  });

  it("refuses a batch that passes the limit, changes nothing and says so assertively", () => {
    const store = new MemoryFeatureSelection({ limit: 2 });
    const { session } = setup({ store, layers: layers() });
    session.toggle(ref(FEED, "a"));
    announced.mockClear();
    const held = store.getState();
    session.add([ref(FEED, "b"), ref(FEED, "c")]);
    expect(store.getState()).toBe(held);
    expect(said()).toEqual([
      ["The selection holds 2 at most. Nothing was added.", "assertive"],
    ]);
  });

  it("refuses a toggle at the limit, and still lets a feature be removed", () => {
    const store = new MemoryFeatureSelection({ limit: 1 });
    const { session } = setup({ store, layers: layers() });
    session.toggle(ref(FEED, "a"));
    announced.mockClear();
    session.toggle(ref(FEED, "b"));
    expect(store.getState()).toEqual([ref(FEED, "a")]);
    expect(saidMessages()).toEqual([
      "The selection holds 1 at most. Nothing was added.",
    ]);
    announced.mockClear();
    session.toggle(ref(FEED, "a"));
    expect(saidMessages()).toEqual(["Removed Point a. 0 selected."]);
  });

  it("reports the total of a store that hydrated past its limit", () => {
    const store = new MemoryFeatureSelection({ limit: 1 });
    const { session } = setup({ store, layers: layers() });
    store.replaceExternally([ref(FEED, "a"), ref(FEED, "b")]);
    announced.mockClear();
    session.toggle(ref(FEED, "c"));
    expect(saidMessages()).toEqual([
      "The selection holds 1 at most. Nothing was added.",
    ]);
    session.toggle(ref(FEED, "a"));
    expect(saidMessages().at(-1)).toBe("Removed Point a. 1 selected.");
  });

  it("selects nothing in a layer that is not a feed layer, and says nothing", () => {
    const { session, store } = setup({ layers: [imagery()] });
    session.toggle(ref(IMAGERY, "a"));
    session.add([ref("gone", "a")]);
    expect(store.getState()).toEqual([]);
    expect(announced).not.toHaveBeenCalled();
  });

  it("reads the announcer, the catalogue and the clock when it needs them, not when it was made", () => {
    const store = new MemoryFeatureSelection();
    const first = vi.fn();
    const second = vi.fn();
    let current: (message: string) => void = first;
    const session = createSelectionSession({
      store,
      announce: () => (message) => current(String(message)),
      messages: () => createFakeServices().messages,
      formatters: () => createFormatterRegistry(),
      now: () => NOW,
    });
    session.connect();
    session.setLayers({ layerStates: layers(), catalogueReady: true });
    session.add([ref(FEED, "a")]);
    current = second;
    session.add([ref(FEED, "b")]);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });
});
