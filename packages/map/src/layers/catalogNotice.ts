// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceCatalogChange,
  type CatalogState,
  describeLayersLoadFailed,
  describeLayersLoading,
  describeLayersRefreshFailed,
  type Message,
} from "@mapcairn/core";
import type { AnnouncePriority } from "../ui/LiveRegion";
import type { Reconciled } from "./catalogReconcile";
import { catalogView, hidesSection } from "./catalogView";

/** The `ready` member of a catalog state. */
type ReadyState = Extract<CatalogState, { status: "ready" }>;

/** What a transition of the catalog says aloud, and how urgently. */
export interface CatalogMessage {
  readonly message: Message;
  readonly priority: AnnouncePriority;
  /**
   * Whether a later message must not replace it (the announcer's `keep`).
   * True for the outcome of a discrete change, such as a list arriving or a
   * load failing; false for "Loading layers", a state a later message may
   * replace.
   */
  readonly keep: boolean;
}

/** What {@link catalogNotice} reads. */
export interface CatalogNoticeInputs {
  /** The state last taken in: none before the first one. */
  readonly previous: CatalogState | null;
  /** The state the catalog holds now. */
  readonly next: CatalogState;
  /** How many layers the link names that no list has answered for yet. */
  readonly linkWaiting: number;
  /** Whether the catalog was not ready at mount, so its list arrives later. */
  readonly awaited: boolean;
  /** What {@link reconcile} worked out for a new list, or null when the list is the one already taken in. */
  readonly change: Reconciled | null;
}

const politely = (message: Message): CatalogMessage => ({
  message,
  priority: "polite",
  keep: true,
});

const assertively = (message: Message): CatalogMessage => ({
  message,
  priority: "assertive",
  keep: true,
});

/** "Loading layers": a state, not an outcome, so a later message may replace it. */
const loadingMessage = (): CatalogMessage => ({
  message: describeLayersLoading(),
  priority: "polite",
  keep: false,
});

/**
 * What a ready state says. A failed refresh is its own assertive message,
 * unless the section is hidden (see `hidesSection`), which has no list to say
 * was kept. Anything else is one composed polite message (see
 * `announceCatalogChange` for its order). The first list is not an update,
 * so "Layers updated" waits for a list that follows one; the skipped count is
 * said each time it changes to a count above zero, the first list included.
 */
function readyNotice({
  previous,
  next,
  awaited,
  change,
}: CatalogNoticeInputs & {
  readonly next: ReadyState;
}): CatalogMessage | null {
  const before = previous?.status === "ready" ? previous : null;
  if (next.refresh === "failed") {
    const hidden = hidesSection(catalogView(next, awaited), next.layers.length);
    return before?.refresh === "failed" || hidden
      ? null
      : assertively(describeLayersRefreshFailed());
  }
  const skipped = next.skipped.length;
  const message = announceCatalogChange({
    turnedOff: change?.switchedOff.map(({ name }) => name) ?? [],
    linkUnavailable: awaited ? (change?.linkMissing ?? 0) : 0,
    skipped: skipped === (before?.skipped.length ?? 0) ? 0 : skipped,
    added: before ? (change?.added.length ?? 0) : 0,
    removed: before ? (change?.removed.length ?? 0) : 0,
    empty: awaited && before === null && next.layers.length === 0,
  });
  return message === null ? null : politely(message);
}

/**
 * The one message a catalog transition makes, or null for silence. Each
 * state is said once, when it is entered: "Loading layers" only while a layer
 * named by the link is waiting, a failed load or refresh assertively and on
 * its own, and a new list as one composed message. Pure, so a session can keep
 * it in its state and say it once from an effect.
 */
export function catalogNotice(
  inputs: CatalogNoticeInputs,
): CatalogMessage | null {
  const { previous, next, linkWaiting } = inputs;
  switch (next.status) {
    case "loading":
      return previous?.status !== "loading" && linkWaiting > 0
        ? loadingMessage()
        : null;
    case "failed":
      return previous?.status === "failed"
        ? null
        : assertively(describeLayersLoadFailed());
    case "ready":
      return readyNotice({ ...inputs, next });
  }
}
