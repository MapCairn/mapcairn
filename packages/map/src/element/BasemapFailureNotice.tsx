// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { type MessageCatalogue, resolveText } from "@mapcairn/core";
import type { BasemapFailureView } from "../controller/types";
import { StatusMessage, type StatusMessageProps } from "../ui";

/** Props for {@link BasemapFailureNotice}. */
export interface BasemapFailureNoticeProps
  extends Pick<StatusMessageProps, "focusFallback"> {
  readonly failure: BasemapFailureView;
  /** The words, from the catalogue the map uses. */
  readonly messages: MessageCatalogue;
  /** Goes back to the basemap the map kept. Dismissing the notice does the same. */
  readonly onGoBack: () => void;
}

/**
 * Says that a basemap could not be drawn, or that its provider is down, and
 * offers to use the previous basemap, which the map kept. When there was
 * nothing else to draw it only says so. Dismissing it goes back too, so the
 * picker always matches the map. It is an alert, so it is spoken once.
 */
export function BasemapFailureNotice({
  failure,
  messages,
  onGoBack,
  focusFallback,
}: BasemapFailureNoticeProps) {
  const { t } = messages;
  return (
    <StatusMessage
      variant="error"
      dismissLabel={t("ui.dismiss", {})}
      focusFallback={focusFallback}
      data-testid="basemap-error"
      action={
        failure.stayed
          ? undefined
          : {
              label: t("app.banner.usePreviousBasemap", {}),
              onClick: onGoBack,
            }
      }
      onDismiss={onGoBack}
    >
      {failure.unavailable
        ? t("app.banner.basemapUnavailable", {
            name: resolveText(messages, failure.name),
          })
        : t("app.banner.basemapFailed", {})}
    </StatusMessage>
  );
}
