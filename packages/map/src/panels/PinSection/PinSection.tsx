// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng } from "@mapcairn/core";
import {
  type Ref,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useLatestRef } from "../../hooks/useLatestRef";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import {
  useClipboard,
  useMessages,
  useSearchProvider,
} from "../../services/hooks";
import { useAnyStandIn } from "../../services/standIns";
import { createPinCardSession } from "../../tools/PinCard/pinCardSession";
import { useAnnounce } from "../../ui/LiveRegion";
import type { HeadingLevel } from "../Section";
import { elementHost } from "../Section/Section.css";
import { useSectionHeadingRef } from "../Section/useSectionHeadingRef";
import type { PinSectionElement } from "./PinSectionElement";
import { pinCardView, pinSectionContent } from "./pinSectionContent";

/** The pin on the map, as the Pin section draws its card. */
export interface PinDetails {
  /** Where the pin is. */
  readonly position: LatLng;
  /** Called when the person chooses "Clear pin". */
  readonly onClear: () => void;
  /**
   * What the address lookup sends and to whom, shown under the "Look up
   * address" button, which it describes. Defaults to the catalogue's
   * `tools.pin.lookupNote`, which does not name the service because the SDK
   * does not know which one a host uses. A host names its search provider
   * here. Plain text.
   */
  readonly lookupNote?: string;
}

/** What the sheet can ask of the Pin section's card. */
export interface PinCardHandle {
  /** Moves focus to the heading of the card, so a newly dropped pin is read. */
  readonly focusCard: () => void;
}

/** Props for {@link PinSection}. */
export interface PinSectionProps {
  /** The pin on the map, drawn as a card under the button. Without one there is no card and no note. */
  readonly pin?: PinDetails;
  /** Drops a pin at the centre of the map. */
  readonly onDropPin: () => void;
  /** The heading level. Defaults to 3, below the sheet's h2 title. */
  readonly headingLevel?: HeadingLevel;
  /** Receives the heading, so the sheet can focus it. */
  readonly headingRef?: Ref<HTMLHeadingElement>;
  /** Receives what can be asked of the card, which is there while a pin is. */
  readonly cardRef?: Ref<PinCardHandle>;
}

/**
 * The pin: a button that drops a pin at the centre of the map, which is the
 * button equivalent of a long press and of the P key, and, while a pin is on
 * the map, a note and the pin's card: the coordinates, "Copy coordinates" and
 * "Clear pin", and an address lookup that the person starts.
 *
 * Inside a mounted map whose clipboard or search provider only stands in for
 * one (the browser bundle's clipboard always does), the card leaves out Copy
 * or the lookup and its note.
 *
 * The lookup sends the pin's position, rounded to about 11 m, to a third
 * party, so nothing is sent until "Look up address" is pressed. While it runs
 * the button is busy; the address, "No address found here." or an error with
 * "Try again" follows, and the announcer says the same. Copying shows "Copied"
 * or "Could not copy" inline with an icon, and the announcer says the same, so
 * neither relies on colour or on sight alone. Moving the pin, or clearing it,
 * puts the card back to not looked up and not copied.
 * @remarks The section is drawn by a private element (`PinSectionElement`);
 *   this part reads the services, keeps the lookup and the copy in a plain
 *   session (`createPinCardSession`) that announces them, and hands the element
 *   its words and what the card shows.
 */
export function PinSection({
  pin,
  onDropPin,
  headingLevel = 3,
  headingRef,
  cardRef,
}: PinSectionProps) {
  const messages = useMessages();
  const clipboard = useClipboard();
  const search = useSearchProvider();
  const announce = useAnnounce();
  // A port that only stands in would answer and do nothing, so offer nothing
  // that reaches it.
  const canCopy = !useAnyStandIn("clipboard");
  const canLookUp = !useAnyStandIn("search");
  const headingId = useId();
  const elements = useLoadedPrivateElements();
  const element = useRef<PinSectionElement>(null);
  useSectionHeadingRef(headingRef, element, elements.status, headingLevel);
  useImperativeHandle(
    cardRef,
    () => ({ focusCard: () => element.current?.focusCard() }),
    [],
  );
  const lat = pin?.position.lat;
  const lng = pin?.position.lng;
  const lookupNote = pin?.lookupNote;
  const position = useMemo(
    () => (lat === undefined || lng === undefined ? null : { lat, lng }),
    [lat, lng],
  );
  const positionRef = useLatestRef(position);
  const searchRef = useLatestRef(search);
  const clipboardRef = useLatestRef(clipboard);
  const announceRef = useLatestRef(announce);
  const [session] = useState(() =>
    createPinCardSession({
      position: () => positionRef.current,
      search: () => searchRef.current,
      clipboard: () => clipboardRef.current,
      announce: () => announceRef.current,
    }),
  );
  const snapshot = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );

  // The card is the same section whether or not there is a pin, so what it
  // held goes when the pin moves, goes or comes back, as it did when the card
  // was removed with the pin.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the place and the provider are the triggers, not values read in the effect
  useEffect(() => {
    session.reset();
  }, [session, position, search]);
  useEffect(() => session.dispose, [session]);

  // A new object would draw the section again on every commit, so the words
  // and the card are rebuilt only when what they are made of changes.
  const content = useMemo(
    () => pinSectionContent(messages, lookupNote),
    [messages, lookupNote],
  );
  const view = useMemo(
    () =>
      position === null
        ? undefined
        : pinCardView(snapshot, position, { canCopy, canLookUp }),
    [snapshot, position, canCopy, canLookUp],
  );

  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<PinSectionElement>
      tag={elements.value.pin}
      className={elementHost}
      elementRef={element}
      configure={(section) => {
        section.headingId = headingId;
        section.headingLevel = headingLevel;
        section.content = content;
        section.pin = view;
        section.pin = view;
        section.dropPin = onDropPin;
        section.lookUp = session.lookUp;
        section.copy = () => void session.copy();
        section.clear = pin?.onClear;
        section.addressShown = session.addressShown;
      }}
    />
  );
}
