// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type DirectionStop,
  type LatLng,
  type MapAdapter,
  type MessageCatalogue,
  message,
  type ReadingDirection,
  type ResolvedTheme,
} from "@mapcairn/core";
import type { ChromeGeometry } from "../chrome/MapChrome";
import type { MapRegion } from "../host/mapRegion";
import type { OverlayScene } from "../host/overlays/OverlaysElement";
import { fitPadding } from "../layers/reveal";
import { type MountedLeaf, mountLeaf } from "../lit/mountLeaf";
import type { PrivateElementTags } from "../lit/privateElements";
import {
  createDirectionsBinding,
  type DirectionsBinding,
} from "../tools/Directions/directionsMapBinding";
import type { DirectionsOutcome } from "../tools/Directions/directionsView";
import { freeCentrePixelFor } from "../tools/Directions/freeCentreTarget";
import type { Announce } from "../ui/LiveRegion";
import {
  createMapBindings,
  type MapBindings,
  type MapBindingsInputs,
} from "./mapBindings";
import { toolOverlaysPart } from "./toolOverlaysPart";
import * as styles from "./WebGlUnavailable.css";

/** What the map region's content is told on every render of whoever owns it. */
export interface RegionContentInputs {
  /** What the layers session and the draw tool are connected to the engine with. */
  readonly bindings: MapBindingsInputs;
  /** What the sheet or side panel covers, which decides where the crosshair is and how the route is fitted. */
  readonly geometry: ChromeGeometry;
  /** The page's reading direction, which decides which side the panel is on. */
  readonly direction: ReadingDirection;
  /** The route or area to draw, or null for none. */
  readonly result: DirectionsOutcome | null;
  /** The theme showing, whose route colours the engine draws the result in. */
  readonly theme: ResolvedTheme;
  /** The feature whose card is open, ringed on the map, or null for none. */
  readonly selected: OverlayScene["selected"];
  /** The draw tool's shapes, handles and preview, or null when there are no shapes. */
  readonly drawn: OverlayScene["drawn"];
  /** The circle round a found location, or null for none. */
  readonly accuracy: OverlayScene["accuracy"];
  /** Whether to mark the centre of the map, while Draw is open. */
  readonly centreCrosshair: OverlayScene["centreCrosshair"];
  /** The directions stops, and whether to show the crosshair for the next one. */
  readonly stops: {
    readonly stops: readonly DirectionStop[];
    readonly showCrosshair: boolean;
  };
  /** Where the dropped pin's tip points, or null for no pin. */
  readonly pin: LatLng | null;
  /** The set of selected features to mark, or null when the map offers no selection. */
  readonly highlights: OverlayScene["highlights"];
  /** The catalogue the message for a map without WebGL is looked up in. */
  readonly messages: MessageCatalogue;
  /** Speaks the message for a map without WebGL, assertively. */
  readonly announce: Announce;
}

/** The content of the map region, kept by plain code. */
export interface RegionContent {
  /** Takes what is true now. Call it on every render of the owner. Does nothing while the region is not mounted, or after `destroy`. */
  update(inputs: RegionContentInputs): void;
  /**
   * Disconnects everything for good and takes what it drew out of the region.
   * The content also disconnects each time the region is taken down and
   * connects again when it is mounted again, so a container that is lent anew
   * gets it back.
   */
  destroy(): void;
}

/** The message drawn in place of the map when WebGL is missing. */
interface WebGlCard {
  readonly element: HTMLElement;
  /** Words the message in `messages`, again when the language changes. */
  say(messages: MessageCatalogue): void;
}

function webGlCard(): WebGlCard {
  const cell = document.createElement("div");
  cell.className = styles.cell;
  cell.dataset.testid = "webgl-unavailable";
  const card = document.createElement("div");
  card.className = styles.card;
  const title = document.createElement("p");
  title.className = styles.title;
  const advice = document.createElement("p");
  advice.className = styles.message;
  card.append(title, advice);
  cell.append(card);
  return {
    element: cell,
    say(messages) {
      title.textContent = messages.t("app.webgl.title", {});
      advice.textContent = messages.t("app.webgl.advice", {});
    },
  };
}

/**
 * What the map region holds besides the engine, with no framework: the
 * connections of the layers and the draw tool to the engine
 * (`createMapBindings`), the route (`createDirectionsBinding`), the map
 * overlays (`toolOverlaysPart`) and the message for a map without WebGL. It
 * follows the region's session, so each of them is made when the engine is
 * there, drawn again as the map moves, and taken away when the engine goes.
 *
 * @remarks The overlays element is drawn as the view changes, so a mark never
 *   trails the map by a frame. The message is announced once, assertively,
 *   when the engine first fails for want of WebGL, rather than being a live
 *   region itself, so it is spoken once.
 *
 * @param region The region the content is drawn in.
 * @param tags The names the private elements were defined under, once loaded.
 * @param first What is true when it is made.
 */
export function createRegionContent(
  region: MapRegion,
  tags: PrivateElementTags,
  first: RegionContentInputs,
): RegionContent {
  let inputs = first;
  let bindings: {
    readonly adapter: MapAdapter;
    readonly session: unknown;
    readonly bound: MapBindings;
  } | null = null;
  let directions: {
    readonly adapter: MapAdapter;
    readonly binding: DirectionsBinding;
  } | null = null;
  let overlays: {
    readonly adapter: MapAdapter;
    readonly leaf: MountedLeaf<"overlays", OverlayScene>;
    readonly remove: () => void;
  } | null = null;
  let card: {
    readonly words: WebGlCard;
    /** The catalogue the words were last said in. */
    said: MessageCatalogue | null;
    readonly remove: () => void;
  } | null = null;
  /** Following the region's session: only from when the content is made or the region is mounted until the region is taken down or the content is destroyed. */
  let stopSession: (() => void) | null = null;
  let announced = false;

  const syncBindings = (adapter: MapAdapter | null) => {
    const session = inputs.bindings.layers?.session ?? null;
    if (
      bindings &&
      (bindings.adapter !== adapter || bindings.session !== session)
    ) {
      bindings.bound.stop();
      bindings = null;
    }
    if (adapter && !bindings) {
      bindings = {
        adapter,
        session,
        bound: createMapBindings(adapter, inputs.bindings),
      };
    }
    bindings?.bound.update(inputs.bindings);
  };

  const syncDirections = (adapter: MapAdapter | null) => {
    if (directions && directions.adapter !== adapter) {
      directions.binding.stop();
      directions = null;
    }
    if (adapter && !directions) {
      directions = {
        adapter,
        binding: createDirectionsBinding(adapter, () =>
          fitPadding({ ...inputs.geometry, direction: inputs.direction }),
        ),
      };
    }
    directions?.binding.show(inputs.result, inputs.theme);
  };

  const syncOverlays = (
    adapter: MapAdapter | null,
    view: OverlayScene["view"],
    projection: OverlayScene["projection"],
  ) => {
    if (overlays && overlays.adapter !== adapter) {
      overlays.leaf.destroy();
      overlays.remove();
      overlays = null;
    }
    if (!adapter) {
      return;
    }
    const pixel = freeCentrePixelFor(
      inputs.geometry,
      adapter,
      view.center,
      inputs.direction,
    );
    const scene: OverlayScene = {
      map: adapter,
      view,
      projection,
      selected: inputs.selected,
      highlights: inputs.highlights,
      drawn: inputs.drawn,
      accuracy: inputs.accuracy,
      centreCrosshair: inputs.centreCrosshair,
      directions: {
        stops: inputs.stops.stops,
        crosshairAt: inputs.stops.showCrosshair ? pixel : null,
      },
      pin: inputs.pin,
    };
    if (overlays) {
      overlays.leaf.update(scene);
      return;
    }
    const leaf = mountLeaf(tags, toolOverlaysPart, scene);
    overlays = { adapter, leaf, remove: region.insert(leaf.element) };
  };

  const syncCard = (unavailable: boolean) => {
    if (unavailable && !card) {
      const words = webGlCard();
      card = { words, said: null, remove: region.insert(words.element) };
    }
    if (card && card.said !== inputs.messages) {
      card.words.say(inputs.messages);
      card.said = inputs.messages;
    }
    if (!unavailable && card) {
      card.remove();
      card = null;
    }
    if (unavailable && !announced) {
      announced = true;
      inputs.announce(
        message("common.followedBy", {
          first: inputs.messages.t("app.webgl.title", {}),
          second: inputs.messages.t("app.webgl.advice", {}),
        }),
        { priority: "assertive" },
      );
    }
    if (!unavailable) {
      announced = false;
    }
  };

  const sync = () => {
    if (!stopSession) {
      return;
    }
    const { adapter, view, projection, error } = region.session.getSnapshot();
    syncBindings(adapter);
    syncDirections(adapter);
    syncOverlays(adapter, view, projection);
    syncCard(error?.reason === "webgl-unavailable");
  };

  /** Follows the session and draws what is true now. */
  const resume = () => {
    if (stopSession) {
      return;
    }
    stopSession = region.session.subscribe(sync);
    sync();
  };

  /** Disconnects from the engine and takes what was drawn out of the region, until the region is mounted again. */
  const suspend = () => {
    stopSession?.();
    stopSession = null;
    bindings?.bound.stop();
    directions?.binding.stop();
    overlays?.leaf.destroy();
    overlays?.remove();
    card?.remove();
    bindings = null;
    directions = null;
    overlays = null;
    card = null;
    announced = false;
  };

  const forgetUnmount = region.onUnmount(suspend);
  const forgetMount = region.onMount(resume);
  resume();

  return {
    update(next) {
      inputs = next;
      sync();
    },
    destroy() {
      forgetUnmount();
      forgetMount();
      suspend();
    },
  };
}
