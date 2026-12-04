// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import { useMemo } from "react";
import { useMessages } from "../services";

/**
 * How a map's label starts what it announces (`host.map.announcement`), or
 * `undefined` for a map with no label, which announces its messages as they are.
 */
export function announcementFormat(
  label: string | undefined,
  messages: MessageCatalogue,
): ((text: string) => string) | undefined {
  if (label === undefined || label === "") {
    return undefined;
  }
  return (text) => messages.t("host.map.announcement", { label, text });
}

/** {@link announcementFormat} for the active catalogue, for `LiveRegionScope`'s `format`. */
export function useAnnouncementFormat(
  label: string | undefined,
): ((text: string) => string) | undefined {
  const messages = useMessages();
  return useMemo(() => announcementFormat(label, messages), [messages, label]);
}
