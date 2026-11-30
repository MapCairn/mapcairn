// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { exportContent } from "./exportContent";

describe("exportContent", () => {
  it("looks each word up by its own key", () => {
    const messages = new FakeMessageCatalogue({
      overrides: {
        "panels.export.title": "title-word",
        "panels.export.description": "description-word",
        "panels.export.save": "save-word",
        "panels.export.error": "error-word",
      },
    });

    expect(exportContent(messages)).toEqual({
      title: "title-word",
      description: "description-word",
      save: "save-word",
      error: "error-word",
    });
  });

  it("asks the catalogue for those four keys and no others", () => {
    const messages = new FakeMessageCatalogue();

    exportContent(messages);

    expect(messages.calls.map((call) => call.key)).toEqual([
      "panels.export.title",
      "panels.export.description",
      "panels.export.save",
      "panels.export.error",
    ]);
  });

  it("speaks English by default", () => {
    expect(exportContent(new FakeMessageCatalogue()).title).toBe("Save image");
  });
});
