// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, type TemplateResult } from "lit";
import { surface } from "../Surface/Surface.css";
import { controlGroup } from "./ControlGroup.css";

/** What {@link controlGroupTemplate} draws. */
export interface ControlGroupTemplateOptions {
  /** The accessible name of the group, for example "Zoom". */
  readonly label: string;
  /** The group's `data-chrome`, for the layout owner. */
  readonly chrome: string;
  /** A class added after the group's own, for the column it sits in. */
  readonly className?: string;
  /** Icon buttons (`iconButtonTemplate`), which keep their 48 px targets. */
  readonly buttons: unknown;
}

/**
 * Icon buttons stacked on one floating surface, separated by hairlines. It is a
 * plain `group`, not a toolbar, so it adds no arrow-key behaviour.
 *
 * @remarks The corners and hairlines are drawn by rules that select the
 *   group's own `button` children (`ControlGroup.css`), so nothing may wrap a
 *   button, an element's host included.
 */
export function controlGroupTemplate({
  label,
  chrome,
  className,
  buttons,
}: ControlGroupTemplateOptions): TemplateResult {
  const classes = [
    surface({ variant: "floating", radius: "control" }),
    controlGroup,
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return html`<div
    role="group"
    aria-label=${label}
    class=${classes}
    data-chrome=${chrome}
  >${buttons}</div>`;
}
