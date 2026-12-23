// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalog } from "@mapcairn/core";

/**
 * How a map's label starts what it announces (`host.map.announcement`), or
 * `undefined` for a map with no label, which announces its messages as they are.
 */
export function announcementFormat(
  label: string | undefined,
  messages: MessageCatalog,
): ((text: string) => string) | undefined {
  if (label === undefined || label === "") {
    return undefined;
  }
  return (text) => messages.t("host.map.announcement", { label, text });
}
