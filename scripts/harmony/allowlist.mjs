// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Justified, one-off exceptions to the harmony rules.
 *
 * Every entry names a rule, a file and a snippet of the offending line, and
 * gives a reason. The snippet (not a line number) keeps the entry valid when
 * code above it moves. An entry that no longer matches anything fails
 * `pnpm run lint:harmony`, so the list cannot rot.
 *
 * Keep it short. If a pattern appears twice, the rule or the component needs
 * to change instead.
 *
 * @type {ReadonlyArray<{ rule: string, file: string, contains: string, reason: string }>}
 */
export const ALLOW_LIST = [
  {
    rule: "outline",
    file: "packages/map/src/host/mapRegion.css.ts",
    contains: 'outline: "none"',
    reason:
      "The map region draws its focus ring inside its own edge, on a pseudo-element above the engine canvas (the two-tone colour roles, not focusRingStyle), because an outline on the host would sit under the canvas.",
  },
  {
    rule: "spacing",
    file: "packages/map/src/ui/VisuallyHidden/VisuallyHidden.css.ts",
    contains: "margin: -1",
    reason:
      "The standard screen-reader-only clip pattern needs a -1px margin next to its 1px box.",
  },
  {
    rule: "spacing",
    file: "packages/web/src/parts/VisuallyHidden/VisuallyHidden.css.ts",
    contains: "margin: -1",
    reason:
      "The reference host's copy of the clip pattern, kept the same as the SDK's: the -1px margin stops its 1px box adding scrollable overflow at the end of a scrolling page.",
  },
  {
    rule: "position",
    file: "packages/web/src/global.css.ts",
    contains: 'position: "fixed"',
    reason:
      "The document itself (html and body) is pinned to the viewport so the full-screen map never scrolls or rubber-bands. It is the page root, not a floating surface.",
  },
  {
    rule: "logical-property",
    file: "packages/map/src/host/mapRegion.css.ts",
    contains: "translateX(",
    reason:
      "A keyframes rule cannot carry a selector. The sweep is written twice (slide, slideRtl) and the loading bar picks the second under a right-to-left page.",
  },
];
