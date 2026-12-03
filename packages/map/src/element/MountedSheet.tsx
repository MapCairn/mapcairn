// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { type Ref, useState } from "react";
import {
  type ChromeSession,
  type ChromeState,
  type PinCardHandle,
  Sheet,
} from "../chrome";
import { useSheetPartServices } from "../panels";
import { useDirectionsServiceReads } from "../tools";
import { createFreeCentreReader } from "../tools/Directions/freeCentreTarget";
import { mountedSheetProps, type SheetInputs } from "./sheetProps";

/** What the sheet of one mounted map reads and changes. */
export interface MountedSheetProps
  extends Omit<SheetInputs, "reads" | "freeCentre"> {
  /** The session that measures this map's chrome, where the sheet publishes its edges. */
  readonly session: ChromeSession;
  /** The state of that session: where the chrome leaves the map free. */
  readonly chromeState: ChromeState;
  /** Receives what can be asked of the Pin section's card. */
  readonly pinCardRef: Ref<PinCardHandle>;
}

/**
 * The sheet of one mounted map: reads what the services say, which a hook does
 * (those call sites stay here until the services are handed down), and draws
 * the sheet from what `mountedSheetProps` makes of it.
 */
export function MountedSheet({
  session,
  chromeState,
  pinCardRef,
  ...inputs
}: MountedSheetProps) {
  const [freeCentre] = useState(createFreeCentreReader);
  const reads = {
    directions: useDirectionsServiceReads(),
    parts: useSheetPartServices(inputs.map.adapter),
  };
  return (
    <Sheet
      {...mountedSheetProps(
        { ...inputs, freeCentre, reads },
        session,
        chromeState,
      )}
      pinCardRef={pinCardRef}
    />
  );
}
