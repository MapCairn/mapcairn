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
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  readmeLinkFindings,
  readmeLinks,
  SITE_HOME,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/readmeLinksCheck.mjs";
import {
  SDK_PACKAGES,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/sdkPackages.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

interface Finding {
  file: string;
  line: number;
  target: string;
  reason: string;
}

/**
 * A small tree of files, held in place of the disk: the READMEs the check
 * reads and the files and pages its links point at.
 */
function findings(files: Record<string, string>): Finding[] {
  const readmes = Object.fromEntries(
    Object.entries(files).filter(([file]) => file.endsWith("README.md")),
  );
  return readmeLinkFindings({
    readmes,
    exists: (file: string) => files[file] !== undefined,
    readText: (file: string) => files[file],
  }) as Finding[];
}

const REPOSITORY = "https://github.com/MapCairn/mapcairn";

describe("readmeLinkFindings", () => {
  it("reports a link to a repository file the tree does not hold", () => {
    const target = `${REPOSITORY}/blob/main/docs/guides/removed.md`;
    const found = findings({
      "packages/core/README.md": `Read [the guide](${target}).`,
    });
    expect(found).toEqual([
      {
        file: "packages/core/README.md",
        line: 1,
        target,
        reason: expect.stringMatching(/no such file/),
      },
    ]);
  });

  it("reports a link to a repository folder the tree does not hold", () => {
    const target = `${REPOSITORY}/tree/main/examples/gone`;
    const found = findings({
      "packages/core/README.md": `Read [the example](${target}).`,
    });
    expect(found[0]?.reason).toMatch(/no such folder/);
  });

  it("reports a heading anchor that no heading of the repository file gives", () => {
    const target = `${REPOSITORY}/blob/main/DESIGN.md#gone`;
    const found = findings({
      "packages/core/README.md": `Read [the design](${target}).`,
      "DESIGN.md": "# Design system\n\n## The tokens\n",
    });
    expect(found[0]?.reason).toMatch(/#gone matches no heading/);
  });

  it("checks a folder link's anchor against the folder's README", () => {
    const found = findings({
      "packages/sdk/README.md": `[a](${REPOSITORY}/tree/main/packages/core#set-up) [b](${REPOSITORY}/tree/main/packages/core#gone)`,
      "packages/core": "",
      "packages/core/README.md": "## Set up\n",
    });
    expect(found).toHaveLength(1);
    expect(found[0]?.target).toContain("#gone");
  });

  it("reports a relative link, which npm's README page cannot follow", () => {
    const found = findings({
      "packages/core/README.md": "The [license](../../LICENSE) text.",
    });
    expect(found[0]?.reason).toMatch(/relative link/);
  });

  it("reports a link to the retired documentation host", () => {
    const found = findings({
      "packages/core/README.md":
        "[Translate](https://mapcairn.timothybrits.co.za/docs/retired-guide.md) the SDK.",
    });
    expect(found[0]?.reason).toMatch(/retired/);
  });

  it("reports a documentation-site link that no page of the site holds", () => {
    const found = findings({
      "packages/core/README.md":
        "[The guide](https://docs.mapcairn.org/guides/removed-guide/) says how.",
    });
    expect(found[0]?.reason).toMatch(/no page at \/guides\/removed-guide\//);
  });

  it("checks a documentation-site link's anchor against the page's headings", () => {
    const found = findings({
      "packages/core/README.md":
        "[Extending](https://docs.mapcairn.org/guides/extending/#gone) the SDK.",
      "sites/docs/docs/guides/extending.md": "# Extending\n\n## Add a layer\n",
    });
    expect(found[0]?.reason).toMatch(/#gone matches no heading/);
  });

  it("reports a same-page anchor that no heading of the README gives, and accepts one a heading gives", () => {
    const readme = "# Core\n\n## Set up\n\n[Back](#set-up) [Up](#gone)";
    const found = findings({ "packages/core/README.md": readme });
    expect(found).toHaveLength(1);
    expect(found[0]?.target).toBe("#gone");
  });

  it("accepts the addresses it cannot hold against the tree", () => {
    const found = findings({
      "packages/core/README.md": [
        `[Source](${REPOSITORY})`,
        `[Questions](${REPOSITORY}/discussions)`,
        "[Bugs](https://github.com/MapCairn/mapcairn/issues)",
        "[Releases](https://github.com/MapCairn/mapcairn/releases)",
        "[npm](https://www.npmjs.com/package/@mapcairn/core)",
        "[Version](https://img.shields.io/npm/v/@mapcairn/core)",
        "[Write to us](mailto:hello@mapcairn.org)",
        "[The app](https://mapcairn.org/map)",
      ].join("\n"),
    });
    expect(found).toEqual([]);
  });

  it("accepts a healthy README", () => {
    const found = findings({
      "packages/core/README.md": [
        "# Core",
        "",
        "## Set up",
        "",
        `[License](${REPOSITORY}/blob/main/packages/core/LICENSE)`,
        `[Design](${REPOSITORY}/blob/main/DESIGN.md#the-tokens)`,
        `[Package](${REPOSITORY}/tree/main/packages/core)`,
        `[Extending](https://docs.mapcairn.org/guides/extending/#add-a-layer)`,
        "[Home](https://docs.mapcairn.org/#install)",
        "[Tokens](https://docs.mapcairn.org/design/visual-tokens/)",
        "[Back](#set-up)",
      ].join("\n"),
      "packages/core/LICENSE": "license text",
      "packages/core": "",
      "DESIGN.md": "# Design\n\n## The tokens\n",
      "sites/docs/docs/guides/extending.md": "# Extending\n\n## Add a layer\n",
      "sites/docs/docs/get-started.md":
        "---\ntitle: Get started\nslug: /\n---\n\n# Get started\n\n## Install\n",
      "sites/docs/docs/design/visual-tokens.md": "# Tokens\n",
    });
    expect(found).toEqual([]);
  });

  it("reports the address of a page's file when its front matter serves it somewhere else", () => {
    const found = findings({
      "packages/core/README.md":
        "[Get started](https://docs.mapcairn.org/get-started/)",
      "sites/docs/docs/get-started.md": "---\nslug: /\n---\n\n# Get started\n",
    });
    expect(found.map(({ reason }) => reason)).toEqual([
      "no page at /get-started/: its file is served at /",
    ]);
  });

  it("reads no link inside a fenced code block", () => {
    const readme = [
      "```bash",
      `npm install # see [the guide](${REPOSITORY}/blob/main/gone.md)`,
      "```",
    ].join("\n");
    expect(findings({ "packages/core/README.md": readme })).toEqual([]);
  });

  it("reports a reference definition that does not resolve", () => {
    const readme = [
      "Use [the license][license].",
      "",
      "[license]: https://github.com/MapCairn/mapcairn/blob/main/gone.md",
    ].join("\n");
    const found = findings({ "packages/core/README.md": readme });
    expect(found[0]?.line).toBe(3);
  });

  it("reports an address that is not a readable URL", () => {
    const found = findings({
      "packages/core/README.md": "[x](https://)",
    });
    expect(found[0]?.reason).toMatch(/not a readable URL/);
  });

  it("reports the line each link sits on", () => {
    const readme = [
      "first",
      "",
      "[a](#gone)",
      "```",
      "[b](#also-gone)",
      "```",
      "[c](#also-gone)",
    ].join("\n");
    const found = findings({ "packages/core/README.md": readme });
    expect(found.map(({ line, target }) => `${line} ${target}`)).toEqual([
      "3 #gone",
      "7 #also-gone",
    ]);
  });
});

describe("the working tree", () => {
  it("has package README links that all resolve", () => {
    expect(readmeLinks(REPO)).toEqual([]);
  });

  it("resolves the site's root address to the page that declares slug: /", () => {
    const home = readFileSync(path.join(REPO, SITE_HOME), "utf8");
    const frontMatter = home.slice(0, home.indexOf("---", 4));
    expect(frontMatter).toMatch(/^slug: \/$/m);
  });

  it("reads a link's target that is a folder as nothing, so its anchor matches no heading", () => {
    const root = mkdtempSync(path.join(tmpdir(), "readme-links-"));
    try {
      for (const name of SDK_PACKAGES as readonly string[]) {
        mkdirSync(path.join(root, "packages", name), { recursive: true });
        writeFileSync(
          path.join(root, "packages", name, "README.md"),
          name === "core"
            ? "[x](https://github.com/MapCairn/mapcairn/blob/main/bundle#top)"
            : "empty\n",
        );
      }
      mkdirSync(path.join(root, "bundle"));
      expect(readmeLinks(root)).toEqual([
        {
          file: "packages/core/README.md",
          line: 1,
          target: "https://github.com/MapCairn/mapcairn/blob/main/bundle#top",
          reason: "#top matches no heading",
        },
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
