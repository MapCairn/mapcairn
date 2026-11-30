// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapKeyOptions } from "@mapcairn/core";
import { type Ref, useId, useImperativeHandle, useMemo, useRef } from "react";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import { useMessages, usePreferences } from "../../services";
import type { HeadingLevel } from "../Section";
import { elementHost } from "../Section/Section.css";
import type { HelpSectionElement } from "./HelpSectionElement";
import type { HelpAbout } from "./helpAbout";
import { helpContent } from "./helpContent";

export type { HelpAbout, HelpAboutLink } from "./helpAbout";

/**
 * Which shortcut lines Help lists: `pin` (P), `identify` (I) and `drawing`
 * (the Drawing group), each true by default. A map without that tool sets it
 * false so Help lists only keys that work.
 */
export interface HelpShortcuts extends MapKeyOptions {
  /** The Drawing group of the keyboard help. */
  readonly drawing?: boolean;
}

/** Props for {@link HelpSection}. */
export interface HelpSectionProps {
  /** The heading level. Defaults to 3, below the sheet's h2 title. */
  readonly headingLevel?: HeadingLevel;
  /** Receives the heading, so the sheet can focus it. */
  readonly headingRef?: Ref<HTMLHeadingElement>;
  /** Starts the first-visit tour. Without it Help offers no tour. */
  readonly onStartTour?: () => void;
  /**
   * The host's About block, shown below the other subsections. Without it Help
   * has none. Its link address must be a trusted http or https one that the
   * host supplies; any other address leaves the link out.
   */
  readonly about?: HelpAbout;
  /**
   * Whether the map has a search box. Defaults to true. Without one, Help
   * leaves out the Search topic and its coordinate formats.
   */
  readonly hasSearch?: boolean;
  /** Which of the pin, identify and drawing shortcut lines to list. All by default. */
  readonly shortcuts?: HelpShortcuts;
}

/**
 * Help: what the search box accepts (when the map has one), the keyboard shortcuts, a statement
 * of the accessibility target and, when the host supplies one, its About block.
 * @remarks The Keyboard group is shown only when the primary pointer is fine
 *   (a mouse or trackpad), the signal this app uses for "has a keyboard". On a
 *   touch device it is left out entirely rather than replaced by a hint. A
 *   keyboard attached to a touch device is not detected, so the same shortcuts
 *   stay in the map's own hidden keyboard instructions.
 */
export function HelpSection({
  headingLevel = 3,
  headingRef,
  onStartTour,
  about,
  hasSearch = true,
  shortcuts = {},
}: HelpSectionProps) {
  const { finePointer } = usePreferences();
  const messages = useMessages();
  const headingId = useId();
  const elements = useLoadedPrivateElements();
  const element = useRef<HelpSectionElement>(null);
  const hasTour = onStartTour !== undefined;
  const { pin, identify, drawing } = shortcuts;
  // The heading is inside the element, drawn by the time this effect runs. It
  // is handed over again only when it can be a different node: the elements
  // arriving, or a new level, which draws a new tag.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the elements arriving and the level are the triggers; the heading is read from the element as it is then.
  useImperativeHandle(
    headingRef,
    () => element.current?.heading ?? (null as unknown as HTMLHeadingElement),
    [elements.status, headingLevel],
  );
  // A new object would draw the section again on every commit, so the content
  // is rebuilt only when what it is made of changes.
  const content = useMemo(
    () =>
      helpContent(messages, {
        finePointer,
        hasTour,
        hasSearch,
        shortcuts: { pin, identify, drawing },
      }),
    [messages, finePointer, hasTour, hasSearch, pin, identify, drawing],
  );
  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<HelpSectionElement>
      tag={elements.value.help}
      className={elementHost}
      elementRef={element}
      configure={(help) => {
        help.headingId = headingId;
        help.headingLevel = headingLevel;
        help.content = content;
        help.about = about;
        help.startTour = onStartTour;
      }}
    />
  );
}
