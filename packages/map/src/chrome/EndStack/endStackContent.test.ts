// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { endStackContent } from "./endStackContent";

describe("endStackContent", () => {
  it("looks up every name by its key, and takes the landmark's name as given", () => {
    const { messages } = createFakeServices().fakes;

    const content = endStackContent(
      {
        ...messages,
        language: messages.language,
        t: (key: string) => `<${key}>`,
      },
      "Map tools (Pine)",
    );

    expect(content).toEqual({
      landmarkName: "Map tools (Pine)",
      resetBearing: "<chrome.endStack.resetBearing>",
      controls: "<chrome.endStack.controls>",
      measure: "<chrome.endStack.measure>",
      locate: "<chrome.endStack.locate>",
      zoomControls: "<chrome.endStack.zoomControls>",
      zoomIn: "<chrome.endStack.zoomIn>",
      zoomOut: "<chrome.endStack.zoomOut>",
    });
  });
});
