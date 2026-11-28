// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { Trash } from "@phosphor-icons/react";
import type { Ref } from "react";
import { useMessages } from "../services";
import { Button } from "../ui/Button";

const PIN_SECTION = '[data-testid="sheet-section-pin"]';

/** Focuses the Pin section's heading, from any element inside the section. */
export function focusPinHeading(inside: Element | null): void {
  inside
    ?.closest(PIN_SECTION)
    ?.querySelector<HTMLElement>("h3")
    ?.focus({ preventScroll: true });
}

/** Props for {@link ClearPin}. */
export interface ClearPinProps {
  readonly onClear: () => void;
  /** Receives the button's wrapper, which is inside the Pin section. */
  readonly ref: Ref<HTMLDivElement>;
}

/**
 * The button that removes a mounted map's pin. It goes with the pin, so focus
 * moves to Drop pin first, which stays while the sheet does.
 */
export function ClearPin({ onClear, ref }: ClearPinProps) {
  const { t } = useMessages();
  return (
    <div ref={ref}>
      <Button
        variant="quiet"
        icon={Trash}
        data-testid="pin-clear"
        onClick={(event) => {
          event.currentTarget
            .closest(PIN_SECTION)
            ?.querySelector<HTMLElement>('[data-testid="drop-pin-button"]')
            ?.focus();
          onClear();
        }}
      >
        {t("tools.pin.clear", {})}
      </Button>
    </div>
  );
}
