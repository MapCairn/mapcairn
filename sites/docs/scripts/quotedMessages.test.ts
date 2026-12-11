// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  messageFragments,
  missingMessages,
  packageSources,
  quotedMessages,
} from "./quotedMessages";

const REPO = fileURLToPath(new URL("../../..", import.meta.url));

const PAGE = [
  "## Errors",
  "",
  "### `Something broke: ...`",
  "",
  "Reason `load-failed`. Not a message.",
  "",
  '### `The id "<id>" is used twice.`',
  "",
  "Also `A second one.` and `Third, with <tag> inside.`.",
  "A line with `not quoted` prose.",
  "",
  "### A heading without a message",
  "",
].join("\n");

describe("quotedMessages", () => {
  it("reads each heading that is a code span, and each code span after Also", () => {
    expect(quotedMessages(PAGE)).toEqual([
      "Something broke: ...",
      'The id "<id>" is used twice.',
      "A second one.",
      "Third, with <tag> inside.",
    ]);
  });
});

describe("messageFragments", () => {
  it("splits a message at the parts that depend on the app", () => {
    expect(messageFragments("Something broke: ...")).toEqual([
      "Something broke: ",
    ]);
    expect(messageFragments('The id "<id>" is used twice.')).toEqual([
      'The id "',
      '" is used twice.',
    ]);
  });

  it("drops a fragment too short to identify a message", () => {
    expect(messageFragments("<a> b <c>")).toEqual([]);
  });
});

describe("missingMessages", () => {
  // biome-ignore lint/suspicious/noTemplateCurlyInString: the string is source code that holds a template literal.
  const source = 'throw new Error(`The id "${id}" is used twice.`);';

  it("passes a message whose fixed parts are in the source", () => {
    expect(missingMessages(['The id "<id>" is used twice.'], source)).toEqual(
      [],
    );
  });

  it("names a message that is not in the source", () => {
    expect(missingMessages(["It stopped: its worker failed."], source)).toEqual(
      ["It stopped: its worker failed."],
    );
  });
});

describe("packageSources", () => {
  it("reads the source of each package but the host, and leaves out tests and node_modules", () => {
    const root = mkdtempSync(join(tmpdir(), "package-sources-"));
    const write = (file: string, text: string): void => {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), text);
    };
    try {
      write("packages/core/src/a.ts", "const a = 1;");
      write("packages/core/src/deep/b.tsx", "const b = 2;");
      write("packages/core/src/a.test.ts", "const test = 3;");
      write("packages/core/src/node_modules/dep/c.ts", "const nested = 4;");
      write("packages/web/src/host.ts", "const host = 5;");
      write("packages/node_modules/dep/src/d.ts", "const hoisted = 6;");
      const found = packageSources(root).split("\n").sort();
      expect(found).toEqual(["const a = 1;", "const b = 2;"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("the troubleshooting page", () => {
  const page = readFileSync(
    join(REPO, "sites/docs/docs/troubleshooting.md"),
    "utf8",
  );

  it("quotes at least the messages it is about", () => {
    expect(quotedMessages(page).length).toBeGreaterThan(10);
  });

  it("quotes only messages that are still strings in packages/*/src", () => {
    expect(missingMessages(quotedMessages(page), packageSources(REPO))).toEqual(
      [],
    );
  });
});
