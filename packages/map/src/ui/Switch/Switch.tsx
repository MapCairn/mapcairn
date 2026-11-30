// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

import { useId } from "react";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import * as styles from "./Switch.css";
import type { SwitchElement } from "./SwitchElement";

/** Props for {@link Switch}. */
export interface SwitchProps {
  /** The visible label. Required: a switch is never unnamed or named only by an icon. */
  readonly label: string;
  /** Optional supporting text, announced as the control's description. */
  readonly description?: string;
  /** Whether the switch is on. The component is controlled. */
  readonly checked: boolean;
  /** Called with the next state when the user toggles the switch. */
  readonly onCheckedChange: (checked: boolean) => void;
  /** Stops the switch from being toggled and dims it. */
  readonly disabled?: boolean;
  /** Applied to the row element. */
  readonly className?: string;
  /** Applied to the control. The row gets the same id with a `-row` suffix. */
  readonly "data-testid"?: string;
}

/**
 * A labelled on/off switch: a checkbox with `role="switch"`, drawn by a private
 * Lit element. The label is a real `label` element tied to the control, so
 * clicking the text toggles it, and the optional description is exposed
 * through `aria-describedby`. Space and Enter toggle it.
 *
 * The on state is shown three ways: the thumb slides, the track fills with the
 * accent, and the thumb carries a tick, so it never relies on colour alone.
 * The row is at least 48px tall, and the control itself, not only its row,
 * is a target at least 44px tall around the smaller visible track.
 *
 * @remarks Part of it is fetched apart. Inside a `MapView` mounted in the
 *   browser, which loads that before it draws anything, the switch is there
 *   from its first render. Anywhere else it asks for the load itself and
 *   appears when it has arrived, and a server's markup holds nothing for it.
 */
export function Switch({
  label,
  description,
  checked,
  onCheckedChange,
  disabled = false,
  className,
  "data-testid": testId,
}: SwitchProps) {
  const id = useId();
  const elements = useLoadedPrivateElements();
  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<SwitchElement>
      tag={elements.value.switch}
      className={className ? `${styles.row} ${className}` : styles.row}
      configure={(element) => {
        element.label = label;
        element.description = description;
        element.checked = checked;
        element.disabled = disabled;
        element.controlId = id;
        element.testId = testId;
        element.setChecked = onCheckedChange;
      }}
    />
  );
}
