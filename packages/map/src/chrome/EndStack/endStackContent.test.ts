// SPDX-License-Identifier: AGPL-3.0-only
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
      mapOptions: "<chrome.endStack.mapOptions>",
      measure: "<chrome.endStack.measure>",
      directions: "<chrome.endStack.directions>",
      draw: "<chrome.endStack.draw>",
      locate: "<chrome.endStack.locate>",
      settings: "<chrome.endStack.settings>",
      zoomControls: "<chrome.endStack.zoomControls>",
      zoomIn: "<chrome.endStack.zoomIn>",
      zoomOut: "<chrome.endStack.zoomOut>",
    });
  });
});
