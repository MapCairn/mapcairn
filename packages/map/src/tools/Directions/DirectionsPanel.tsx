// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useId, useState } from "react";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import { useMessages } from "../../services";
import { useAnnounce } from "../../ui/LiveRegion";
import * as styles from "./Directions.css";
import type { DirectionsPanelElement } from "./DirectionsPanelElement";
import { createDirectionsPanelBinding } from "./directionsPanelBinding";
import {
  type DirectionsPartProps,
  useDirectionsPart,
} from "./useDirectionsPart";

/** Props for {@link DirectionsPanel}. */
export interface DirectionsPanelProps extends DirectionsPartProps {}

/**
 * The directions tool's panel, for the sheet or side panel: the stops (added
 * by tapping the map, at the map centre, from a place search or from the
 * dropped pin, and reordered or removed with buttons), the way of travelling,
 * "Get route", the travel time areas and the result.
 *
 * The panel is drawn by a private element (`DirectionsPanelElement`). This
 * part reads the services and the map (`useDirectionsPart`) and has a binding
 * (`createDirectionsPanelBinding`) look up the words and pass the actions on.
 * It is absent until the private elements have loaded, which `MapView` waits
 * for before it draws anything.
 *
 * @remarks Every action a pointer can do has a button: adding a stop at the
 *   map centre stands in for a tap on the map, and Move up, Move down and
 *   Remove stand in for any drag. "Add stop at map centre" uses the middle of
 *   the part of the map the panel leaves free, which is where the crosshair is
 *   drawn. Results and failures are announced by the directions session
 *   that `useDirections` reads, so the panel's own text carries no live
 *   region. A request is sent only when a
 *   button asks for it, and the note under them says what goes where.
 */
export function DirectionsPanel(props: DirectionsPanelProps) {
  const inputs = useDirectionsPart(props);
  const messages = useMessages();
  const announce = useAnnounce();
  const headingId = useId();
  const [binding] = useState(createDirectionsPanelBinding);
  const elements = useLoadedPrivateElements();

  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<DirectionsPanelElement>
      tag={elements.value.directionsPanel}
      className={styles.elementHost}
      configure={(panel) =>
        binding.draw(panel, inputs, { headingId, messages, announce })
      }
    />
  );
}
