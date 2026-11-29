// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * The primitives the fixture shows, in the order they appear. A plain module,
 * so the browser specs can read it without loading the page's stylesheets.
 */
export const COMPONENT_NAMES = [
  "IconButton",
  "ControlGroup",
  "Button",
  "Chip",
  "ListRow",
  "EmptyState",
  "StatusMessage",
  "Switch",
  "Slider",
  "SegmentedControl",
  "Surface",
  "VisuallyHidden",
] as const;

/** The name of one primitive in {@link COMPONENT_NAMES}. */
export type ComponentName = (typeof COMPONENT_NAMES)[number];
