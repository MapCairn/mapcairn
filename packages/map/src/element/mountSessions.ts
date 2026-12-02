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

/** What one mounted map's sessions are made from. */
export interface MountSessionsInputs {
  /** The services the map draws with. */
  readonly services: Services;
  /** The store the interface's language is read from. The sessions keep it running. */
  readonly messageStore: MessageStore;
  /** The map's label, which starts what its sessions announce, or undefined for none. */
  readonly label: string | undefined;
}

/**
 * What one mounted map holds outside its interface: the announcer behind its
 * live regions and the sessions of the tools that need nothing from the map
 * itself. The mount makes it once and disposes it; the interface only reads it.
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
  const stopSettings = services.settings.subscribe(() => {
    measure.setUnits(units());
  });
  return {
    live,
    announce,
    measure,
    directions,
    locate,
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
