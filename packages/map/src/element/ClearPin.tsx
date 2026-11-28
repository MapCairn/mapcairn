// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { Trash } from "@phosphor-icons/react";
import { type Ref, useContext, useImperativeHandle } from "react";
import { PinSectionFocus } from "../panels/PinSection/pinSectionFocus";
import { useMessages } from "../services";
import { Button } from "../ui/Button";

/** What the chrome can ask of a drawn {@link ClearPin}. */
export interface ClearPinHandle {
  /** Moves focus to the heading of the Pin section that holds the button. */
  readonly focusSection: () => void;
}

/** Props for {@link ClearPin}. */
export interface ClearPinProps {
  readonly onClear: () => void;
  readonly ref: Ref<ClearPinHandle>;
}

/**
 * The button that removes a mounted map's pin, drawn inside the Pin section.
 * It goes with the pin, so focus moves to the section's heading first, which
 * stays while the sheet does.
 */
export function ClearPin({ onClear, ref }: ClearPinProps) {
  const { t } = useMessages();
  const focusSection = useContext(PinSectionFocus);
  useImperativeHandle(ref, () => ({ focusSection }), [focusSection]);
  return (
    // The wrapper keeps the button at its own width in the section's column.
    <div>
      <Button
        variant="quiet"
        icon={Trash}
        data-testid="pin-clear"
        onClick={() => {
          focusSection();
          onClear();
        }}
      >
        {t("tools.pin.clear", {})}
      </Button>
    </div>
  );
}
