// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  chromiumExecutable,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/consumerLegs.mjs";
import {
  checkStorybook,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/storybookA11yRun.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..", "..", "..");
const EXECUTABLE: string | undefined = chromiumExecutable(ROOT);
const REQUIRE_BROWSER = process.env.MAPCAIRN_REQUIRE_BROWSER === "1";
/** CI installs Chromium before this runs and sets the variable, so a missing browser fails there instead of skipping. */
const runIt = EXECUTABLE === undefined && !REQUIRE_BROWSER ? it.skip : it;

/**
 * A stand-in for a built Storybook: an index and one `iframe.html` that draws
 * each story from its id and answers the preview's render state, as the real
 * preview does. The three stories exist only in this test and ship nowhere.
 */
const STORIES: Record<
  string,
  { markup: string; test: string; report?: string }
> = {
  "fine--page": {
    markup: `<main><h1>Fine</h1><button>Save</button></main>`,
    test: "error",
  },
  "bad--page": {
    markup: `<main><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><button></button></main>`,
    test: "error",
  },
  "noisy--page": {
    markup: `<main><h1>Noisy</h1></main>`,
    test: "error",
    report: "A story reported a fault.",
  },
  "known--page": {
    markup: `<main><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></main>`,
    test: "todo",
  },
};

const FRAME = `<!doctype html><html lang="en"><head><title>Story</title><link rel="icon" href="data:,"></head>
<body><div id="storybook-root"></div><script>
  const stories = ${JSON.stringify(STORIES)};
  const story = stories[new URLSearchParams(location.search).get("id")];
  document.getElementById("storybook-root").innerHTML = story.markup;
  if (story.report) console.error(story.report);
  window.__STORYBOOK_PREVIEW__ = {
    currentRender: { phase: "finished", story: { parameters: { a11y: { test: story.test } } } },
  };
</script></body></html>`;

let folder: string;

beforeAll(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storybook-a11y-"));
  mkdirSync(folder, { recursive: true });
  const entries = Object.fromEntries(
    Object.keys(STORIES).map((id) => [id, { type: "story", id }]),
  );
  writeFileSync(
    path.join(folder, "index.json"),
    JSON.stringify({ v: 5, entries }),
  );
  writeFileSync(path.join(folder, "iframe.html"), FRAME);
});

afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe("checkStorybook", () => {
  runIt(
    "reports the story, the rule and the node of each violation, in every variant, and passes a story without one",
    async () => {
      const lines: string[] = await checkStorybook(folder, {
        executablePath: EXECUTABLE,
      });
      expect(lines.some((line) => line.startsWith("fine--page"))).toBe(false);
      for (const variant of ["light", "dark", "dark 200%"]) {
        expect(
          lines.some((line) =>
            line.startsWith(`bad--page [${variant}] image-alt `),
          ),
          variant,
        ).toBe(true);
      }
      expect(lines.join("\n")).toMatch(
        /bad--page \[light\] button-name .*button/,
      );
    },
    120_000,
  );

  runIt(
    "fails a story that writes to console.error, in every variant, and names the message",
    async () => {
      const lines: string[] = await checkStorybook(folder, {
        executablePath: EXECUTABLE,
      });
      for (const variant of ["light", "dark", "dark 200%"]) {
        expect(
          lines.some(
            (line) =>
              line.startsWith(
                `noisy--page [${variant}] did not render cleanly`,
              ) && line.includes("A story reported a fault."),
          ),
          variant,
        ).toBe(true);
      }
    },
    120_000,
  );

  runIt(
    "leaves a story out whose panel setting is todo, because its finding is named where the story is written",
    async () => {
      const lines: string[] = await checkStorybook(folder, {
        executablePath: EXECUTABLE,
      });
      expect(lines.some((line) => line.startsWith("known--page"))).toBe(false);
    },
    120_000,
  );
});
