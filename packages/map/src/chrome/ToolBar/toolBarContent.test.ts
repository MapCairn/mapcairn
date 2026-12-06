// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { toolBarContent } from "./toolBarContent";

describe("toolBarContent", () => {
  it("looks up each label by its key, and takes the landmark's name as given", () => {
    const { messages } = createFakeServices().fakes;

    const content = toolBarContent(
      { ...messages, language: messages.language, t: (key) => `<${key}>` },
      "Toolbar (Pine)",
    );

    expect(content).toEqual({
      landmarkName: "Toolbar (Pine)",
      layers: "<chrome.bar.layers>",
      directions: "<chrome.bar.directions>",
      draw: "<chrome.bar.draw>",
      settings: "<chrome.bar.settings>",
      commands: "<chrome.bar.commands>",
    });
  });
});
