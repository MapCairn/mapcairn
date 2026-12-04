// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  browserPolicy,
  STYLE_ORIGIN,
} from "../../../../scripts/release/browserLeg.mjs";
import { BASEMAPS, DEFAULT_BASEMAP_ID } from "../basemaps/basemaps";
import {
  fencedBlocks,
  headingAnchors,
  LICENCE_DUTY,
  namedImports,
  relativeLinks,
} from "./markdownSupport";
import { isPublicExport, type ReadReport } from "./publicApiReports";

/**
 * Keeps `README.md` true to the repository: its embedding example must import
 * only names the public entry points export (read from their API reports, which
 * `npm run api:check` keeps current), pass components only props their props
 * interface declares, and compile as an outside app would write it, and every
 * relative link must name a file or directory that exists. The README also
 * names no issue or pull request, so it stays true as they close.
 */

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);
const README = readFileSync(path.join(REPO, "README.md"), "utf8");

/** Reads a file of the repository, for the API reports. */
const readApiReport: ReadReport = (file) => {
  const full = path.join(REPO, file);
  return existsSync(full) ? readFileSync(full, "utf8") : undefined;
};
const EXAMPLE_SOURCE = "examples/embed/src";

/** The umbrella's subpath for the MapLibre adapter, which `examples/embed` leaves on the fakes. */
const ADAPTER_SUBPATH = "@mapcairn/sdk/adapter-maplibre";

/** The line that gives a Vite project the types of its `?worker&url` and CSS imports. */
const VITE_TYPES_LINE = '/// <reference types="vite/client" />';

/** The TypeScript compiler's entry file, from the repository's own install. */
const TSC = "node_modules/typescript/bin/tsc";

/**
 * Compiles a code block as an app outside the repository would, and returns
 * the compiler's error lines (none when it type-checks). The block sits in a
 * scratch folder whose `node_modules` is the repository's, so each `@mapcairn`
 * import resolves through the package's own `exports`, to the source behind
 * the `@mapcairn/source` condition. The scratch project declares nothing a
 * Vite app gets from `vite/client` (a `?worker&url` import, a plain CSS
 * import): the source brings it with its own `/// <reference types="vite/client" />`
 * line, as a user's file does, so a source without the line fails as it
 * would for a user. The `jsx` option is for the SDK's own source, which is
 * `.tsx` behind that condition; the snippet itself has no JSX.
 *
 * @param repo Absolute path of the repository root.
 * @param source The TypeScript to compile, as one module.
 */
function typeCheckSnippet(repo: string, source: string): string[] {
  const scratch = mkdtempSync(path.join(tmpdir(), "mapcairn-snippet-"));
  try {
    symlinkSync(
      path.join(repo, "node_modules"),
      path.join(scratch, "node_modules"),
      "junction",
    );
    mkdirSync(path.join(scratch, "src"));
    writeFileSync(path.join(scratch, "src", "snippet.ts"), source);
    writeFileSync(
      path.join(scratch, "tsconfig.json"),
      JSON.stringify({
        extends: path.join(repo, "tsconfig.base.json"),
        compilerOptions: { noEmit: true, types: [], jsx: "react-jsx" },
        files: ["src/snippet.ts"],
      }),
    );
    try {
      execFileSync(process.execPath, [path.join(repo, TSC), "-p", scratch], {
        encoding: "utf8",
        stdio: "pipe",
      });
      return [];
    } catch (error) {
      const { stdout } = error as { readonly stdout: string };
      return stdout.split("\n").filter((line) => line.trim() !== "");
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** Each compile reads the whole SDK source and the engine's types, which can pass vitest's 5 s default on a loaded machine. */
const COMPILE_TIMEOUT_MS = 60_000;

describe("README.md", () => {
  /** The embedding example is the `ts` block that starts with Vite's types line; the README has other `ts` blocks, such as a layer. */
  const snippets = fencedBlocks(README, "ts").filter((block) =>
    block.startsWith(VITE_TYPES_LINE),
  );

  it("has one embedding example, in a ts block, and no tsx block", () => {
    expect(snippets).toHaveLength(1);
    expect(fencedBlocks(README, "tsx")).toEqual([]);
  });

  it("starts the app from Vite's vanilla-ts template, which needs no framework", () => {
    expect(README).toContain("--template vanilla-ts");
    expect(README).not.toContain("react-ts");
  });

  const snippet = snippets[0] ?? "";

  it("imports only names the entry point it imports them from exports, as its API report says", () => {
    const imports = namedImports(snippet);
    expect(imports.length).toBeGreaterThan(0);
    const missing = imports
      .filter(
        ({ specifier, imported }) =>
          specifier.startsWith("@mapcairn/") &&
          !isPublicExport(readApiReport, specifier, imported),
      )
      .map(({ specifier, imported }) => `${imported} from ${specifier}`);
    expect(missing).toEqual([]);
  });

  it("leads with a standard custom element that works in any framework or none", () => {
    const intro = README.slice(
      README.indexOf("**MapCairn is an open-source"),
      README.indexOf("This repository also holds the playground"),
    );
    expect(intro).toContain("one standard custom element, `<mapcairn-map>`");
    expect(intro).toContain("any framework or none");
    expect(intro).toContain("anywhere HTML and JavaScript run");
  });

  it("shows a plain HTML page before the bundler app, with no script of its own and the files the guide copies", () => {
    const heading = "## Use the element in a plain HTML page";
    const start = README.indexOf(heading);
    const end = README.indexOf("\n## ", start + 1);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBe(README.indexOf("\n## Embed a map"));
    const section = README.slice(start, end);
    const [page = ""] = fencedBlocks(section, "html");
    expect(page).toContain('src="/mapcairn/browser-element.js"');
    expect(page).toMatch(/<mapcairn-map [^>]*><\/mapcairn-map>/);
    expect(page).not.toMatch(/<script(?![^>]*\bsrc=)/);
    const [copy = ""] = fencedBlocks(section, "bash").filter((block) =>
      block.startsWith("mkdir"),
    );
    const guide = readFileSync(
      path.join(REPO, "sites/docs/docs/guides/browser-route.md"),
      "utf8",
    );
    for (const file of ["browser.css", "browser.js", "browser-*.js"]) {
      expect(copy).toContain(`node_modules/@mapcairn/sdk/dist/${file}`);
      expect(guide).toContain(`node_modules/@mapcairn/sdk/dist/${file}`);
    }
  });

  it("names the browser-route guide by its title in every link to it", () => {
    const guide = readFileSync(
      path.join(REPO, "sites/docs/docs/guides/browser-route.md"),
      "utf8",
    );
    const title = /^title: (.+)$/m.exec(guide)?.[1];
    const names = [
      ...README.matchAll(
        /\[([^\]]+)\]\(https:\/\/docs\.mapcairn\.com\/guides\/browser-route\/\)/g,
      ),
    ].map((match) => match[1]);
    expect(names.length).toBeGreaterThan(0);
    expect(names.every((name) => name === title)).toBe(true);
  });

  it("does not frame a framework as the only one that works, or claim a check that is not made", () => {
    const text = README.replace(/^```[\s\S]*?^```/gm, "");
    expect(text).not.toMatch(/Vue|Svelte|Angular/);
    expect(text).not.toMatch(/only (?:works|supports)/i);
  });

  it("links the umbrella package's page on npm in the text, beside the install line", () => {
    const text = README.replace(/^\[!\[.*$/gm, "");
    expect(text).toContain("](https://www.npmjs.com/package/@mapcairn/sdk)");
  });

  it("shows the umbrella's install and import before the example, using only names the example imports", () => {
    const install = fencedBlocks(README, "bash").filter((block) =>
      block.startsWith("npm install @mapcairn/sdk"),
    );
    expect(install).toEqual(["npm install @mapcairn/sdk maplibre-gl\n"]);
    expect(README.indexOf(install[0] ?? "")).toBeLessThan(
      README.indexOf(snippet),
    );
    expect(README).toContain("`maplibre-gl` is a required peer");
  });

  it("is one whole main.ts: the Vite types line first, the umbrella only, and the real adapter with its worker URL", () => {
    expect(snippet.startsWith(`${VITE_TYPES_LINE}\n`)).toBe(true);
    expect(
      namedImports(snippet).every(
        ({ specifier }) =>
          !specifier.startsWith("@mapcairn/") ||
          specifier === "@mapcairn/sdk" ||
          specifier === ADAPTER_SUBPATH,
      ),
    ).toBe(true);
    expect(snippet).toContain("createMapLibreMapAdapter");
    expect(snippet).toContain("loadWorkerUrl");
    expect(snippet).toContain(
      "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url",
    );
    expect(snippet).toContain('document.getElementById("root")');
  });

  it("shows the page and its style sheet that main.ts names, with a height and no margin", () => {
    const html =
      fencedBlocks(README, "html").find((block) =>
        block.includes('id="root"'),
      ) ?? "";
    const css =
      fencedBlocks(README, "css").find((block) => block.includes("#root")) ??
      "";
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain('src="/src/main.ts"');
    expect(html).toContain('name="viewport"');
    expect(snippet).toContain('import "./page.css";');
    expect(css).toMatch(/html,\s*body,\s*#root\s*{[^}]*height:\s*100%/);
    expect(css).toMatch(/html,\s*body,\s*#root\s*{[^}]*margin:\s*0/);
    expect(README.indexOf(html)).toBeLessThan(README.indexOf(snippet));
    expect(README.indexOf(css)).toBeLessThan(README.indexOf(snippet));
  });

  describe("plain HTML page", () => {
    const heading = "\n## Use the element in a plain HTML page\n";
    const start = README.indexOf(heading);
    const section = README.slice(start, README.indexOf("\n## ", start + 1));
    const [page = ""] = fencedBlocks(section, "html");

    it("comes before the bundler example and the install line before both", () => {
      expect(start).toBeGreaterThan(
        README.indexOf("npm install @mapcairn/sdk"),
      );
      expect(start).toBeLessThan(README.indexOf("\n## Embed a map"));
    });

    it("loads the files that the browser entry points build, and no script of its own", () => {
      expect(page).toContain('href="/mapcairn/browser.css"');
      expect(page).toContain('src="/mapcairn/browser-element.js"');
      expect(page).not.toMatch(/<script(?![^>]*\bsrc=)/);
      expect(section).toContain("browser-*.js");
      const exampleElement = readFileSync(
        path.join(REPO, "examples/browser/element.html"),
        "utf8",
      );
      expect(exampleElement).toContain("./mapcairn/browser.css");
      expect(exampleElement).toContain("./mapcairn/browser-element.js");
    });

    it("writes only attributes and tools the element takes", () => {
      const tag = /<mapcairn-map\s([^>]*)>/.exec(page)?.[1] ?? "";
      const attributes = [...tag.matchAll(/([a-z-]+)="/g)].map(
        (match) => match[1],
      );
      expect(attributes.length).toBeGreaterThan(0);
      const element = readFileSync(
        path.join(REPO, "packages/sdk/README.md"),
        "utf8",
      );
      for (const attribute of attributes) {
        expect(element, attribute).toContain(`\`${attribute}\``);
      }
      const tools = /tools="([^"]*)"/.exec(tag)?.[1]?.split(" ") ?? [];
      expect(tools.length).toBeGreaterThan(0);
      for (const tool of tools) {
        expect(["measure", "settings"], tool).toContain(tool);
      }
    });

    it("gives the map a height and says the files are not in 0.2.0", () => {
      const [css = ""] = fencedBlocks(section, "css");
      expect(css).toMatch(/mapcairn-map\s*{[^}]*height:\s*100%/);
      expect(section).toContain("not in `0.2.0` or any earlier release");
    });
  });

  it(
    "type-checks a snippet the way an outside app would, and reports a wrong option",
    () => {
      expect(
        typeCheckSnippet(
          REPO,
          'import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";\nexport const adapter = createMapLibreMapAdapter({ workerUrl: "/w.mjs" });\n',
        ).join("\n"),
      ).toContain("workerUrl");
    },
    COMPILE_TIMEOUT_MS,
  );

  it(
    "shows a main.ts that type-checks as an outside app would write it, with its own Vite types line",
    () => {
      expect(typeCheckSnippet(REPO, snippet)).toEqual([]);
    },
    COMPILE_TIMEOUT_MS,
  );

  it(
    "fails the same main.ts without the Vite types line, on the worker URL and the CSS import",
    () => {
      const errors = typeCheckSnippet(
        REPO,
        snippet.replace(`${VITE_TYPES_LINE}\n`, ""),
      ).join("\n");
      expect(errors).toContain("TS2307");
      expect(errors).toContain("TS2882");
    },
    COMPILE_TIMEOUT_MS,
  );

  it("says what the real map asks of a host: the other bundlers, the policy and the privacy default", () => {
    const section = README.slice(README.indexOf("## Embed a map"));
    expect(section).toContain(
      "docs.mapcairn.com/guides/content-security-policy/",
    );
    expect(section).toContain(
      "docs.mapcairn.com/guides/extending/#show-a-real-map",
    );
    expect(section).toMatch(/makes no request until/);
    expect(section).toContain("builds this page's blocks as written");
    expect(section).not.toContain("not yet shipped");
  });

  it("says which bundler and browser were tried, and links the guide for the other bundlers", () => {
    const section = README.slice(README.indexOf("## Embed a map"));
    expect(section).toContain("other bundlers and browsers are not tried");
    expect(section).toContain(
      "docs.mapcairn.com/guides/extending/#show-a-real-map",
    );
  });

  it("names the default basemap's origin, the directives it needs and the harmless build warning", () => {
    const section = README.slice(README.indexOf("## Embed a map"));
    const basemap = BASEMAPS.find(({ id }) => id === DEFAULT_BASEMAP_ID);
    expect(basemap?.source.kind).toBe("vector");
    const origin = new URL(
      basemap?.source.kind === "vector" ? basemap.source.styleUrl : "",
    ).origin;
    expect(section).toContain(`\`${origin}\``);
    expect(section).toContain("`connect-src`");
    expect(section).toContain("`img-src`");
    expect(section).toContain(`\`${VITE_TYPES_LINE}\``);
    expect(section).toContain("TS2307");
    expect(section).toContain("TS2882");
    expect(section).toContain("search shows sample results");
    expect(section).toContain("The basemap shown follows the theme");
  });

  it("gives one policy line whose directives are the ones the consumer check's browser leg runs under", () => {
    const [policy = ""] = fencedBlocks(README, "text");
    const basemap = BASEMAPS.find(({ id }) => id === DEFAULT_BASEMAP_ID);
    const origin = new URL(
      basemap?.source.kind === "vector" ? basemap.source.styleUrl : "",
    ).origin;
    const tested = browserPolicy().replaceAll(STYLE_ORIGIN, origin);
    const directives = policy.trim().split("; ");
    expect(directives).toContain(`img-src 'self' data: blob: ${origin}`);
    expect(directives).toContain(`connect-src 'self' ${origin}`);
    expect(directives).toContain("worker-src 'self' blob:");
    expect(directives.length).toBeGreaterThan(5);
    expect(
      directives.filter((directive) => !tested.split("; ").includes(directive)),
    ).toEqual([]);
  });

  it("imports the SDK's stylesheet, then the page's own, as examples/embed's main.tsx imports its two", () => {
    const stylesheets = [
      ...snippet.matchAll(/^import\s+"([^"]+\.css)";/gm),
    ].map((match) => match[1]);
    expect(stylesheets).toEqual(["@mapcairn/sdk/styles.css", "./page.css"]);
    const main = readFileSync(
      path.join(REPO, EXAMPLE_SOURCE, "main.tsx"),
      "utf8",
    );
    expect(main).toContain('import "./page.css";');
  });

  it("leaves the basemap to the element's theme default, and says what a fixed basemap does", () => {
    expect(snippet).not.toContain('setAttribute("basemap"');
    expect(README).toContain("To show one basemap in every theme");
  });

  it("links only to files and directories that exist", () => {
    const links = relativeLinks(README);
    expect(links.length).toBeGreaterThan(0);
    const broken = links.filter(
      (target) => !existsSync(path.join(REPO, target)),
    );
    expect(broken).toEqual([]);
  });

  it("does not list a host's own colours as missing, and says what is still missing", () => {
    expect(README).not.toContain("your own colours and font with contrast");
    expect(README).toContain(
      "your own font with `0.2.0` or an earlier release, colours beyond the 14 interface roles",
    );
  });

  it("describes the licence as allowing commercial use and offering the source, not publishing it", () => {
    const section = README.slice(README.indexOf("\n## Licence"));
    expect(section).toContain("AGPL-3.0-only");
    expect(section).toContain(
      "an open-source licence that allows commercial use",
    );
    expect(section).toContain(LICENCE_DUTY);
    expect(section).not.toMatch(/publish the corresponding source/);
    expect(section).toContain("(https://docs.mapcairn.com/guides/licence/)");
    const start = README.indexOf("## When MapCairn fits");
    const fits = README.slice(start, README.indexOf("\n## ", start + 1));
    expect(fits).not.toMatch(/can publish its source/);
    expect(fits).toContain("to the people who use it");
  });

  it("names the licence AGPL-3.0-only as the manifests do, in the badge and in the other documents that state it", () => {
    expect(README).toContain("[![Licence: AGPL-3.0-only]");
    for (const doc of [".github/CONTRIBUTING.md", ".github/GOVERNANCE.md"]) {
      const text = readFileSync(path.join(REPO, doc), "utf8");
      expect(
        text.replace("the AGPL-3.0 or another OSI-approved licence", ""),
        doc,
      ).not.toMatch(/AGPL-3\.0(?!-only)/);
    }
    const contributing = readFileSync(
      path.join(REPO, ".github/CONTRIBUTING.md"),
      "utf8",
    );
    expect(contributing).toContain(
      "(https://docs.mapcairn.com/guides/licence/)",
    );
    expect(contributing).not.toMatch(/may agree other licence terms/);
  });

  it("shows the GitHub Release and the npm version badges with the others, each linking to its page", () => {
    const badges = README.slice(
      README.indexOf("# MapCairn"),
      README.indexOf("**MapCairn is an open-source"),
    );
    expect(badges).toContain(
      "[![GitHub Release](https://img.shields.io/github/v/release/MapCairn/mapcairn)](https://github.com/MapCairn/mapcairn/releases)",
    );
    expect(badges).toContain(
      "[![npm version](https://img.shields.io/npm/v/@mapcairn/sdk)](https://www.npmjs.com/package/@mapcairn/sdk)",
    );
    expect(badges).toContain("[![CI]");
    expect(badges).toContain("[![Licence: AGPL-3.0-only]");
  });

  it("shows the install command under the intro, before the screenshot, with the requirements and a link to Embed a map beside it", () => {
    const intro = README.indexOf("This repository also holds the playground");
    const install = README.indexOf("npm install @mapcairn/sdk maplibre-gl");
    const screenshot = README.indexOf("docs/images/playground-light.png");
    expect(intro).toBeGreaterThan(-1);
    expect(install).toBeGreaterThan(intro);
    expect(install).toBeLessThan(screenshot);
    const beside = README.slice(install, screenshot);
    for (const requirement of [
      "`maplibre-gl` 6.18 or later",
      "Vite",
      "`bundler`, `node16` or `nodenext`",
      "(#embed-a-map)",
    ]) {
      expect(beside, requirement).toContain(requirement);
    }
  });

  it("names the requirements as the SDK's manifest and README state them", () => {
    const manifest = JSON.parse(
      readFileSync(path.join(REPO, "packages/sdk/package.json"), "utf8"),
    ) as { readonly peerDependencies: Record<string, string> };
    expect(manifest.peerDependencies["maplibre-gl"]).toBe("^6.18.0");
  });

  it.each(["packages/sdk/package.json", "packages/map/package.json"])(
    "states no React install, because %s declares no React peer",
    (file) => {
      const { peerDependencies } = JSON.parse(
        readFileSync(path.join(REPO, file), "utf8"),
      ) as { readonly peerDependencies: Record<string, string> };
      expect(peerDependencies.react).toBeUndefined();
      expect(peerDependencies["react-dom"]).toBeUndefined();
    },
  );

  it("calls the repository checkout steps what they are, not a quick start", () => {
    expect(README).toContain("\n## Run the playground from source\n");
    expect(README).not.toMatch(/quick start/i);
  });

  it("links to headings of its own that exist", () => {
    const anchors = headingAnchors(README);
    const missing = [...README.matchAll(/\]\(#([^)\s]+)\)/g)]
      .map((match) => match[1] ?? "")
      .filter((anchor) => !anchors.includes(anchor));
    expect(missing).toEqual([]);
  });

  it("says where to ask a question and where to report a problem", () => {
    const section = README.slice(
      README.indexOf("## Contributing, security and conduct"),
    );
    expect(section).toContain(
      "https://github.com/MapCairn/mapcairn/discussions",
    );
    expect(section).toContain("https://github.com/MapCairn/mapcairn/issues");
    expect(section).toContain("SECURITY.md");
  });

  it("names no issue or pull request, so it stays true as they close", () => {
    const prose = README.replace(/^```[\s\S]*?^```/gm, "");
    const references = prose.match(
      /\/(?:issues|pull)\/\d+|(?<![\w/&])#\d+(?![\w-])/g,
    );
    expect(references).toBeNull();
  });
});
