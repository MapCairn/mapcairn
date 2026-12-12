// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isMessageKey } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { HOST_MESSAGES, hostMessage, hostText } from "./hostMessages";

describe("the host's messages", () => {
  it("share no key with the SDK's catalogue", () => {
    expect(Object.keys(HOST_MESSAGES).filter(isMessageKey)).toEqual([]);
  });

  it("are all non-blank text", () => {
    for (const [key, text] of Object.entries(HOST_MESSAGES)) {
      expect(text.trim(), key).not.toBe("");
    }
  });
});

/** The source of `packages/web/src`, without the tests and the record itself. */
function hostSources(): string {
  const root = join(__dirname, "..");
  return readdirSync(root, { recursive: true })
    .map(String)
    .filter(
      (file) =>
        /\.tsx?$/.test(file) &&
        !/\.test\.tsx?$/.test(file) &&
        !file.endsWith(join("i18n", "hostMessages.ts")),
    )
    .map((file) => readFileSync(join(root, file), "utf8"))
    .join("\n");
}

describe("the host's messages in use", () => {
  it("are each named by the host's source, so a message nothing shows is deleted", () => {
    const source = hostSources();
    const unused = Object.keys(HOST_MESSAGES).filter(
      (key) => !source.includes(`"${key}"`),
    );
    expect(unused).toEqual([]);
  });
});

describe("hostMessage", () => {
  it("gives the English text of a key", () => {
    expect(hostMessage("host.credits.fixTheMap")).toBe("Fix the map");
  });

  it("fills each placeholder, and leaves one with no value as written", () => {
    expect(hostMessage("privacy.contact.body", { email: "a@b.c" })).toBe(
      "For a question or concern about privacy, write to a@b.c, or open an issue on {issues}.",
    );
  });
});

describe("hostText", () => {
  it("names the key and carries its English text, for the SDK to translate or show", () => {
    expect(hostText("layer.group.fires")).toEqual({
      key: "layer.group.fires",
      text: HOST_MESSAGES["layer.group.fires"],
    });
  });
});
