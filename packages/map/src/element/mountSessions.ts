// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  formatMessage,
  type Message,
  type MessageCatalogue,
  type MessageStore,
  type Services,
  type UnitSystem,
} from "@mapcairn/core";
import { announcementFormat } from "../host/useAnnouncementFormat";
import { activeMessages } from "../services/activeMessages";
import {
  createDirectionsSession,
  type DirectionsSession,
} from "../tools/Directions/directionsSession";
import {
  createDrawSession,
  type DrawSession,
  type DrawSessionInputs,
} from "../tools/DrawToolbar/drawSession";
import {
  createLocateSession,
  type LocateSession,
} from "../tools/locate/locateSession";
import {
  createMeasureSession,
  type MeasureSession,
} from "../tools/MeasureToolbar/measureSession";
import type { Announce } from "../ui/LiveRegion";
import {
  announceThrough,
  createLiveAnnouncer,
  type LiveAnnouncer,
} from "../ui/LiveRegion/liveAnnouncer";

/**
 * What the drawing reads from the rest of the map, which the mount holds and
 * the services do not: whether the tool is open, the adapter that is drawing,
 * and the shapes the shared link carries.
 */
export type MountDrawInputs = Pick<
  DrawSessionInputs,
  "active" | "getAdapter" | "linkedShapes"
>;

/** What one mounted map's sessions are made from. */
export interface MountSessionsInputs {
  /** The services the map draws with. */
  readonly services: Services;
  /** The store the interface's language is read from. The sessions keep it running. */
  readonly messageStore: MessageStore;
  /** The map's label, which starts what its sessions announce, or undefined for none. */
  readonly label: string | undefined;
  /** What the drawing reads from the controller and the adapter. */
  readonly draw: MountDrawInputs;
}

/**
 * What one mounted map holds outside its interface: the announcer behind its
 * live regions and the sessions of its tools. The mount makes it once and
 * disposes it; the interface reads it, and starts the drawing's announcing.
 */
export interface MountSessions {
  /** The map's live regions' announcer, for the part that draws the regions. */
  readonly live: LiveAnnouncer;
  /** How anything in the map announces: worded in the language shown, and starting with the label. */
  readonly announce: Announce;
  /** The measurement. */
  readonly measure: MeasureSession;
  /** The stops and the route or area. */
  readonly directions: DirectionsSession;
  /** The person's location. It leaves an error to the banner, which reports it. */
  readonly locate: LocateSession;
  /**
   * The shapes. It announces nothing until the interface starts it
   * (`draw.start()`), once the live regions are drawn, and stops what it has
   * waiting when the interface stops it.
   */
  readonly draw: DrawSession;
  /** Stops the sessions, the announcer and everything the mount follows. */
  readonly dispose: () => void;
}

/**
 * Makes the sessions of one mounted map over its services, reading the
 * catalogue and the units as they are when a session needs them.
 */
export function createMountSessions({
  services,
  messageStore,
  label,
  draw: drawInputs,
}: MountSessionsInputs): MountSessions {
  // A store follows its services only while something listens to it.
  const stopStore = messageStore.subscribe(() => {});
  const catalogue = (): MessageCatalogue =>
    activeMessages(services, messageStore.getState());
  const units = (): UnitSystem => services.settings.get().units;
  const live = createLiveAnnouncer();
  const announce = announceThrough(live.announce, catalogue, () =>
    announcementFormat(label, catalogue()),
  );
  const measure = createMeasureSession({
    announce: () => announce,
    units: units(),
  });
  const directions = createDirectionsSession({
    provider: () => services.routing,
    announce: () => announce,
    units,
  });
  const locate = createLocateSession({
    provider: () => services.location,
    announce: () => announce,
    format: () => (said: Message) => formatMessage(catalogue(), said),
    units,
    timeoutMs: () => undefined,
    announceErrors: () => false,
  });
  const draw = createDrawSession({
    ...drawInputs,
    messages: catalogue,
    units,
    announce: () => announce,
    projection: () => services.settings.get().projection,
    fileSaver: () => services.fileSaver,
    clipboard: () => services.clipboard,
    url: () => services.url,
    fileOpener: () => services.fileOpener,
  });
  const stopSettings = services.settings.subscribe(() => {
    measure.setUnits(units());
  });
  return {
    live,
    announce,
    measure,
    directions,
    locate,
    draw,
    dispose: () => {
      stopSettings();
      measure.dispose();
      directions.dispose();
      locate.dispose();
      live.dispose();
      stopStore();
    },
  };
}
