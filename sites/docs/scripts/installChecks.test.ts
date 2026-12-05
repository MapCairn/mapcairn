// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { installedPackages, installFindings } from "./installChecks";
import { extractSnippets } from "./snippets";

/** A page with one install line and one checked snippet. */
function page(install: string | null, snippet: string): string {
  return [
    "---",
    "title: A page",
    "---",
    "",
    ...(install === null ? [] : ["```bash", install, "```", ""]),
    "```ts check",
    snippet,
    "```",
    "",
  ].join("\n");
}

function findings(markdown: string): string[] {
  return installFindings(
    "guides/page.md",
    markdown,
    extractSnippets("guides/page.md", markdown),
  );
}

describe("installedPackages", () => {
  it("reads the MapCairn packages an install line names", () => {
    expect(
      installedPackages(
        "```bash\nnpm install @mapcairn/core @mapcairn/theme maplibre-gl\n```\n",
      ),
    ).toEqual(new Set(["@mapcairn/core", "@mapcairn/theme"]));
  });

  it("reads pnpm, yarn and bun, with a version or a flag", () => {
    for (const command of [
      "pnpm add @mapcairn/sdk@0.3.0",
      "yarn add @mapcairn/sdk",
      "bun add @mapcairn/sdk --omit=peer",
    ]) {
      expect(installedPackages(`\`\`\`bash\n${command}\n\`\`\`\n`)).toEqual(
        new Set(["@mapcairn/sdk"]),
      );
    }
  });

  it("holds a page with no install line to the umbrella", () => {
    expect(installedPackages("# A page\n")).toEqual(new Set(["@mapcairn/sdk"]));
  });

  it("does not read an install command in prose", () => {
    expect(
      installedPackages("Run `npm install @mapcairn/core` in a folder.\n"),
    ).toEqual(new Set(["@mapcairn/sdk"]));
  });
});

describe("installFindings", () => {
  it("fails a snippet that imports a package its page does not install", () => {
    expect(
      findings(
        page(
          "npm install @mapcairn/sdk",
          'import type { TourStep } from "@mapcairn/core";',
        ),
      ),
    ).toEqual([
      "guides/page.md:10 imports @mapcairn/core, which the page does not install.",
    ]);
  });

  it("passes an import of a package the install line names", () => {
    expect(
      findings(
        page(
          "npm install @mapcairn/core @mapcairn/theme @mapcairn/adapter-maplibre maplibre-gl",
          'import { createMapLibreMapAdapter } from "@mapcairn/adapter-maplibre";\nimport type { Bounds } from "@mapcairn/core";',
        ),
      ),
    ).toEqual([]);
  });

  it("reads a package's subpath as the package the page installs", () => {
    expect(
      findings(
        page(
          "npm install @mapcairn/sdk",
          'import { runSearchProviderContract } from "@mapcairn/sdk/core/contracts";\nimport "@mapcairn/sdk/styles.css";',
        ),
      ),
    ).toEqual([]);
  });

  it("holds a page with no install line to the umbrella", () => {
    expect(
      findings(page(null, 'import type { MapElement } from "@mapcairn/sdk";')),
    ).toEqual([]);
    expect(
      findings(page(null, 'import type { TourStep } from "@mapcairn/core";')),
    ).toEqual([
      "guides/page.md:6 imports @mapcairn/core, which the page does not install.",
    ]);
  });

  it("ignores a block that is not checked", () => {
    const markdown = [
      "```bash",
      "npm install @mapcairn/sdk",
      "```",
      "",
      "```ts no-check",
      'import type { TourStep } from "@mapcairn/core";',
      "```",
      "",
    ].join("\n");
    expect(findings(markdown)).toEqual([]);
  });

  it("reports a package once in a snippet, on the line of its first import", () => {
    expect(
      findings(
        page(
          "npm install @mapcairn/sdk",
          'import type { TourStep } from "@mapcairn/core";\nimport type { MapStore } from "@mapcairn/core";',
        ),
      ),
    ).toEqual([
      "guides/page.md:10 imports @mapcairn/core, which the page does not install.",
    ]);
  });

  it("reads an import spread over several lines, and a dynamic import", () => {
    expect(
      findings(
        page(
          "npm install @mapcairn/sdk",
          'import {\n  type TourStep,\n} from "@mapcairn/core";\nconst core = await import("@mapcairn/core");',
        ),
      ),
    ).toEqual([
      "guides/page.md:12 imports @mapcairn/core, which the page does not install.",
    ]);
  });
});
