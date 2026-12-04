// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useLatestRef } from "../../hooks/useLatestRef";
import { ENGLISH_MESSAGES } from "../../services/englishMessages";
import { VisuallyHidden } from "../VisuallyHidden";
import type { Announce } from "./announcer";
import {
  announceThrough,
  createLiveAnnouncer,
  type LiveAnnouncer,
} from "./liveAnnouncer";

export type { Announce, AnnounceOptions, AnnouncePriority } from "./announcer";

/**
 * Ambient and type-only: this package has no dependency on `@types/node`, and
 * bundlers replace the literal `process.env.NODE_ENV`, so production builds
 * drop the development warnings. Outside a bundler the guard keeps the check
 * from throwing.
 */
declare const process: { env?: { NODE_ENV?: string } } | undefined;

function isDevelopment(): boolean {
  return (
    typeof process !== "undefined" && process.env?.NODE_ENV !== "production"
  );
}

const LiveRegionContext = createContext<Announce | null>(null);

let warnedMissingProvider = false;

/** Does nothing. Returned outside a provider so callers need no null check. */
const ignore: Announce = () => undefined;

/** Props for {@link LiveRegionProvider}. */
export interface LiveRegionProviderProps {
  /** The app, whose components announce through `useAnnounce`. */
  readonly children?: ReactNode;
  /** The catalogue a `Message` is worded with. The SDK's English one when left out. */
  readonly messages?: MessageCatalogue;
}

/**
 * Mounts the announcer for one React tree: a visually hidden polite `status`
 * region and a visually hidden assertive `alert` region. Nothing else in the
 * app may create a live region except `StatusMessage`, which is a visible
 * message.
 * @remarks Mount one near the root of each React tree. Separate React roots
 *   each need their own provider and have their own announcer and throttle. A
 *   provider nested inside another shadows the outer one for the components
 *   below it and logs a warning in development, because both would read the
 *   same message.
 */
export function LiveRegionProvider({
  children,
  messages = ENGLISH_MESSAGES,
}: LiveRegionProviderProps) {
  const nested = useContext(LiveRegionContext) !== null;
  const catalogueRef = useLatestRef(messages);
  const [live] = useState(createLiveAnnouncer);
  const [announce] = useState(() =>
    announceThrough(
      live.announce,
      () => catalogueRef.current,
      () => undefined,
    ),
  );

  useEffect(() => {
    if (nested && isDevelopment()) {
      console.warn(
        "LiveRegionProvider is nested inside another LiveRegionProvider. Mount one provider for each React tree so messages are announced once.",
      );
    }
  }, [nested]);

  useEffect(() => () => live.dispose(), [live]);

  return (
    <LiveRegions live={live} announce={announce}>
      {children}
    </LiveRegions>
  );
}

/** Props for {@link LiveRegions}. */
export interface LiveRegionsProps {
  /** The announcer whose two regions are drawn. Whoever made it disposes it. */
  readonly live: LiveAnnouncer;
  /** What `useAnnounce` returns below: the way into `live`, with any scoping already applied. */
  readonly announce: Announce;
  /** The part of the app whose components announce through `useAnnounce`. */
  readonly children?: ReactNode;
}

/**
 * Draws the two live regions of an announcer that something else made and
 * keeps, and hands `announce` to the components below. {@link LiveRegionProvider}
 * is this over an announcer of its own.
 */
export function LiveRegions({ live, announce, children }: LiveRegionsProps) {
  const texts = useSyncExternalStore(
    live.subscribe,
    live.getTexts,
    live.getTexts,
  );
  return (
    <LiveRegionContext.Provider value={announce}>
      {children}
      <VisuallyHidden
        as="div"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="live-region-polite"
      >
        {texts.polite}
      </VisuallyHidden>
      <VisuallyHidden
        as="div"
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        data-testid="live-region-assertive"
      >
        {texts.assertive}
      </VisuallyHidden>
    </LiveRegionContext.Provider>
  );
}

/** Props for {@link LiveRegionScope}. */
export interface LiveRegionScopeProps {
  /**
   * Rewrites the text of every announcement made below, after a `Message` is
   * formatted. Leave it out and announcements pass through unchanged.
   */
  readonly format?: (text: string) => string;
  /** The part of the app whose announcements `format` applies to. */
  readonly children?: ReactNode;
  /** The catalogue a `Message` is worded with before `format`. The SDK's English one when left out. */
  readonly messages?: MessageCatalogue;
}

/**
 * Narrows the app-wide announcer for the part of the app below it: each
 * announcement is formatted with `format`, then goes to the same live
 * regions. A map's label is put first this way (a mounted map does it with
 * `announceThrough` and no scope). Without
 * `format`, or outside a `LiveRegionProvider`, the announcer is unchanged.
 */
export function LiveRegionScope({
  format,
  children,
  messages = ENGLISH_MESSAGES,
}: LiveRegionScopeProps) {
  const parent = useContext(LiveRegionContext);
  const catalogueRef = useLatestRef(messages);
  const formatRef = useLatestRef(format);
  const scoping = format !== undefined;
  const scoped = useMemo<Announce | null>(() => {
    if (parent === null || !scoping) {
      return parent;
    }
    return announceThrough(
      parent,
      () => catalogueRef.current,
      () => formatRef.current,
    );
  }, [parent, scoping, catalogueRef, formatRef]);
  return (
    <LiveRegionContext.Provider value={scoped}>
      {children}
    </LiveRegionContext.Provider>
  );
}

/**
 * Returns `announce(message, { priority?, keep? })`, which reads a message out
 * through the app-wide live regions. The message is text or a `Message` from
 * core, which is formatted with the active catalogue. Pass `keep` for the outcome of something
 * the person did, so a later message cannot replace it while it waits for the
 * throttle window. The function is stable between renders.
 * Outside a `LiveRegionProvider` it does nothing, and warns once in development.
 */
export function useAnnounce(): Announce {
  const announce = useContext(LiveRegionContext);
  const missing = announce === null;
  useEffect(() => {
    if (missing && isDevelopment() && !warnedMissingProvider) {
      warnedMissingProvider = true;
      console.warn("useAnnounce was called outside a LiveRegionProvider.");
    }
  }, [missing]);
  return useCallback<Announce>(
    (message, options) => (announce ?? ignore)(message, options),
    [announce],
  );
}
