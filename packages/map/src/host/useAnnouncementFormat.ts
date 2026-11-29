// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useMemo } from "react";
import { useMessages } from "../services";

/**
 * How a map's label starts what it announces (`host.map.announcement`), or
 * `undefined` for a map with no label, which announces its messages as they are.
 * For `LiveRegionScope`'s `format`.
 */
export function useAnnouncementFormat(
  label: string | undefined,
): ((text: string) => string) | undefined {
  const { t } = useMessages();
  return useMemo(
    () =>
      label === undefined || label === ""
        ? undefined
        : (text: string) => t("host.map.announcement", { label, text }),
    [t, label],
  );
}
