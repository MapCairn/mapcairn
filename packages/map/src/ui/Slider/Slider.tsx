// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

import { useId } from "react";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import * as styles from "./Slider.css";
import type { SliderElement } from "./SliderElement";

/** Props for {@link Slider}. */
export interface SliderProps {
  /** The visible label. Required: the slider is named by it. */
  readonly label: string;
  /** Lowest value. */
  readonly min: number;
  /** Highest value. */
  readonly max: number;
  /** Distance between allowed values. Arrow keys move by one step. */
  readonly step: number;
  /** The current value. The component is controlled. */
  readonly value: number;
  /** Called with the next value as the user drags or presses keys. */
  readonly onValueChange: (value: number) => void;
  /**
   * Turns a value into the text shown beside the label and announced as the
   * slider's aria-valuetext. For example, a percentage slider returns "60%"
   * for 60.
   */
  readonly formatValue: (value: number) => string;
  /** Stops the slider from changing and dims it. */
  readonly disabled?: boolean;
  /** Applied to the outer wrapper. */
  readonly className?: string;
  /**
   * Applied to the outer wrapper. The value readout gets the same id with a
   * `-value` suffix and the range input a `-track` suffix.
   */
  readonly "data-testid"?: string;
}

/**
 * A single-thumb slider with a visible label and a visible value readout, drawn
 * by a private Lit element around a native range input. The browser provides
 * the keyboard model (arrows, Home, End, Page Up and Page Down). The thumb is a
 * 24px circle on a control 44px tall. The value text is also exposed as
 * `aria-valuetext`, so assistive technology hears the formatted value rather
 * than the raw number.
 *
 * @remarks Part of it is fetched apart. Inside a `MapView` mounted in the
 *   browser, which loads that before it draws anything, the slider is there
 *   from its first render. Anywhere else it asks for the load itself and
 *   appears when it has arrived, and a server's markup holds nothing for it.
 */
export function Slider({
  label,
  min,
  max,
  step,
  value,
  onValueChange,
  formatValue,
  disabled = false,
  className,
  "data-testid": testId,
}: SliderProps) {
  const direction = useReadingDirection();
  const id = useId();
  const elements = useLoadedPrivateElements();
  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<SliderElement>
      tag={elements.value.slider}
      className={className ? `${styles.root} ${className}` : styles.root}
      configure={(element) => {
        element.label = label;
        element.min = min;
        element.max = max;
        element.step = step;
        element.value = value;
        element.formatValue = formatValue;
        element.disabled = disabled;
        element.direction = direction;
        element.controlId = id;
        element.testId = testId;
        element.setValue = onValueChange;
      }}
    />
  );
}
