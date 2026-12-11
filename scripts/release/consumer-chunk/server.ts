// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  chromeSkeletonCopy,
  chromeSkeletonHtml,
  createFakeServices,
} from "@mapcairn/sdk";

/** The page's markup as a server draws it: the skeleton of the controls, on the SDK's fakes. */
export function render(): string {
  return chromeSkeletonHtml({
    copy: chromeSkeletonCopy(createFakeServices().messages),
    tools: ["search", "locate"],
  });
}
