// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type BasemapAttributionEntry,
  buildAttribution,
  getBasemap,
} from "@mapcairn/core";
import {
  BLOG_URL,
  DOCS_URL,
  PLAYGROUND_PATH,
  SOURCE_REPOSITORY_URL,
  STORYBOOK_URL,
} from "../constants/siteConfig";
import {
  type CaptureSubjectId,
  captureSubject,
  measuredReadout,
} from "./captureSubjects";
import { EMBED_EXAMPLE_FILES } from "./embedExampleFiles";

/*
 * The product page's words, once. The page (`ProductPage.tsx`), its Markdown
 * twin (`/index.md`), `/llms-full.txt` and the FAQ structured data are all
 * rendered from this module, so none of them can say something the others do
 * not. The page is developer-facing and English only (see
 * `scripts/copy-check/allowlist.mjs`).
 *
 * It is ordered by what an evaluator needs to decide: what it is and how to
 * try it, the playground at work, what you get, when it fits, the licence
 * and its cost, how ready it is, the mount, then the questions that remain.
 * Each thing is said once. It describes the design rather than counts or
 * plans. The facts that change with each release, the latest version and its
 * date, are read from the changelog at build time (`releaseFacts.server.ts`)
 * and shown once, in the hero, so no sentence here goes stale; the status
 * line (`STATUS_LINE`) goes when 1.0 ships.
 *
 * Links: the repository's front page from three places (the header's GitHub,
 * the hero's View on GitHub and the footer's Source code), a short named set
 * of its pages (`REPOSITORY_PAGES` in the footer, with the capability matrix,
 * the embedding walkthrough and the example app where the text needs them),
 * its own sections (the licence badge and the release line link them),
 * the GitHub Sponsors page from the cost answer (`SPONSOR_LINK`), and
 * otherwise only this site's own pages. Never an issue, a pull request or a
 * milestone, and no other page of the repository.
 */

/** A link inside a block of text. Paths starting with `/` are on this site. */
export interface InlineLink {
  readonly text: string;
  readonly href: string;
}

/** A name from the code, shown as code. */
export interface InlineCode {
  readonly code: string;
}

/** A run of text: plain words, a link or a name from the code. */
export type Inline = string | InlineLink | InlineCode;

/** One line of text made of runs. */
export type Line = readonly Inline[];

/** One thing you get: a short name and what it lets you do, always shown. */
export interface Feature {
  readonly name: string;
  readonly text: Line;
}

/** A short group of a section, with its own h3, set beside the others in a grid on a wide screen. */
export interface Group {
  readonly heading: string;
  readonly text: readonly Line[];
  /** Set when the lines are the items of a list rather than paragraphs. */
  readonly list?: true;
}

/** One item that opens to show more: a one-line summary and the detail under it. */
export interface Disclosure {
  readonly summary: string;
  readonly detail: readonly Line[];
}

/** One block of a section, in reading order. */
export type Block =
  | { readonly kind: "paragraph"; readonly text: Line }
  | { readonly kind: "list"; readonly items: readonly Line[] }
  | { readonly kind: "subheading"; readonly text: string }
  | {
      readonly kind: "code";
      readonly label: string;
      readonly language: string;
      readonly code: string;
    }
  | { readonly kind: "details"; readonly items: readonly Disclosure[] }
  | { readonly kind: "features"; readonly items: readonly Feature[] }
  | { readonly kind: "groups"; readonly items: readonly Group[] };

/** One package manager and the command that installs the SDK with it. */
export interface InstallOption {
  readonly manager: string;
  readonly command: string;
}

/** A section of the page: an h2 and its blocks. */
export interface Section {
  readonly id: string;
  readonly heading: string;
  readonly blocks: readonly Block[];
}

/** The repository's pages on GitHub, which are not its front page. */
const REPOSITORY_BLOB = `${SOURCE_REPOSITORY_URL}/blob/main`;

/** The guides on the documentation site. */
const GUIDES_URL = `${DOCS_URL}guides`;

/** The documentation site's front page, which the header and footer name Docs and Documentation. */
export const DOCUMENTATION_LINK: InlineLink = {
  text: "Documentation",
  href: DOCS_URL,
};

/** What a GIS application needs and what the SDK has, partly has or lacks: the readiness text links it. */
export const CAPABILITY_MATRIX_LINK: InlineLink = {
  text: "capability matrix",
  href: `${GUIDES_URL}/capability-matrix/`,
};

/** The whole embedding app, file by file, which the page's excerpt leads to: Get started, the documentation's front page. */
export const EMBED_GUIDE_LINK: InlineLink = {
  text: "embedding walkthrough",
  href: DOCS_URL,
};

/** What changed in each release. */
export const RELEASE_NOTES_LINK: InlineLink = {
  text: "Release notes",
  href: `${SOURCE_REPOSITORY_URL}/releases`,
};

/** What Apache-2.0 means for an app that uses the SDK, in plain words. */
export const LICENCE_GUIDE_LINK: InlineLink = {
  text: "Licence guide",
  href: `${GUIDES_URL}/licence/`,
};

/** GitHub Sponsors, which the licence and cost answer links in one sentence; a plain outbound link. */
export const SPONSOR_LINK: InlineLink = {
  text: "sponsor its upkeep on GitHub",
  href: "https://github.com/sponsors/MapCairn",
};

/** How to report a vulnerability, and what the project supports. */
export const SECURITY_LINK: InlineLink = {
  text: "Security",
  href: `${REPOSITORY_BLOB}/.github/SECURITY.md`,
};

/** Where questions are asked and answered in public. */
export const DISCUSSIONS_LINK: InlineLink = {
  text: "Discussions",
  href: `${SOURCE_REPOSITORY_URL}/discussions`,
};

/** The example app that uses the SDK only through its public entry points. */
export const EXAMPLE_APP_LINK: InlineLink = {
  text: "examples/embed",
  href: `${SOURCE_REPOSITORY_URL}/tree/main/examples/embed`,
};

/**
 * The pages of the repository, other than its front page, that the footer
 * links, in its order. With the capability matrix, the embedding walkthrough
 * and the example app, which the text links, they are the whole set the page
 * may link past the front page; the tests hold it to that set, each for the
 * reason beside it in the test.
 */
export const REPOSITORY_PAGES: readonly InlineLink[] = [
  DOCUMENTATION_LINK,
  RELEASE_NOTES_LINK,
  LICENCE_GUIDE_LINK,
  SECURITY_LINK,
  DISCUSSIONS_LINK,
];

/** The Storybook workbench of the map element's interface, a quiet footer link and a line in `/llms.txt`. */
export const STORYBOOK_LINK: InlineLink = {
  text: "Storybook",
  href: STORYBOOK_URL,
};

/** The page's one filled button, in the hero: the playground. */
export const PLAYGROUND_ACTION: InlineLink = {
  text: "Try the playground",
  href: PLAYGROUND_PATH,
};

/** The repository, a quiet text link under the hero's install command. */
export const GITHUB_ACTION: InlineLink = {
  text: "View on GitHub",
  href: SOURCE_REPOSITORY_URL,
};

/** The header's links, in order: the playground, the documentation, the blog, Storybook and the repository. */
export const HEADER_LINKS: readonly InlineLink[] = [
  { text: "Playground", href: PLAYGROUND_PATH },
  { text: "Docs", href: DOCUMENTATION_LINK.href },
  { text: "Blog", href: BLOG_URL },
  { text: "Storybook", href: STORYBOOK_URL },
  { text: "GitHub", href: SOURCE_REPOSITORY_URL },
];

/**
 * What the playground's search and directions run on, and that a host should
 * not copy it for production. One sentence, so the FAQ, `/llms.txt` and the
 * guide to the reference site say it in the same words
 * (`publicServicesNote.test.ts` reads it from here).
 */
export const PUBLIC_SERVICES_NOTE =
  "The playground's search and directions use public community services (Nominatim for search and the FOSSGIS Valhalla server for directions) that are not meant for other sites' production traffic, so a site of your own should supply its own providers.";

/** The umbrella package's page on npm. */
export const NPM_PACKAGE_URL = "https://www.npmjs.com/package/@mapcairn/sdk";

/** The package's page on npm, a quiet link in the hero beside the repository and in `/index.md` and `/llms.txt`. */
export const NPM_ACTION: InlineLink = {
  text: "View on npm",
  href: NPM_PACKAGE_URL,
};

/** The page title, for the tab, search results and link previews. */
export const PRODUCT_TITLE =
  "MapCairn | Open-source SDK for accessible map applications";

/**
 * The brand's tagline, just above the h1 and right after it in the Markdown
 * copies. A brand moment, so it is here and never in the map's chrome.
 */
export const TAGLINE = "Mark the way.";

/** The page's one h1: what MapCairn makes, and what it is built on, so an evaluator knows at once whether it fits. */
export const HEADLINE = "An accessible map element for MapLibre";

/** The sentence under the h1: what MapCairn is and what it gives you. */
export const LEDE: Line = [
  "MapCairn is an open-source SDK for maps: the interface around a MapLibre map, as one standard custom element that works in any framework or none, with search, measuring, drawing and a layers panel, for the search and routing services you choose.",
];

/** What a cairn is, under the lede: the name explained in one sentence. The documentation site's introduction carries the same words. */
export const CAIRN_LINE: Line = [
  "A cairn is a pile of stones that walkers add to, marking the way for whoever comes next.",
];

/** One badge: its words and, for the licence, the section it leads to. */
export interface Badge {
  readonly text: string;
  readonly href?: string;
}

/** The id of the section on the licence and its cost, which the licence badge links. */
export const LICENCE_ID = "licence";

/** The id of the section on how ready the SDK is, which the hero's release line links. */
export const READINESS_ID = "readiness";

/**
 * The hero's three badges, plain text drawn by the page's own CSS (no image,
 * so no request to another site). Accessibility is a target the project
 * tests against, so the badge says "Targets", as the text does. The licence
 * badge links the licence section.
 */
export const BADGES: readonly Badge[] = [
  { text: "Targets WCAG 2.2 AA" },
  { text: "Apache-2.0", href: `#${LICENCE_ID}` },
  { text: "MapLibre GL JS" },
];

/** The accessible name of the list of badges. */
export const BADGES_LABEL = "At a glance";

/** The umbrella package and its one peer, as every package manager is asked to add them. */
const INSTALL_PACKAGES = "@mapcairn/sdk maplibre-gl";

/**
 * The install command the page leads with: the umbrella package and its one
 * peer, from npm's default tag, the same line as the README's. With the names
 * of the package managers in `INSTALL_OPTIONS`, it is the one place the page
 * names npm.
 */
export const INSTALL_COMMAND = `npm install ${INSTALL_PACKAGES}`;

/** The install command for each package manager, npm first. */
export const INSTALL_OPTIONS: readonly InstallOption[] = [
  { manager: "npm", command: INSTALL_COMMAND },
  { manager: "pnpm", command: `pnpm add ${INSTALL_PACKAGES}` },
  { manager: "yarn", command: `yarn add ${INSTALL_PACKAGES}` },
  { manager: "bun", command: `bun add ${INSTALL_PACKAGES}` },
];

/** What the command adds and what the SDK needs, from the umbrella package's `peerDependencies`; a test keeps the two in step. */
export const INSTALL_REQUIREMENTS: Line = [
  "It adds the SDK and its one peer. Needs ",
  { code: "maplibre-gl" },
  " 6.21 or later and a bundler that handles CSS imports (tried with Vite).",
];

/** The accessible name of the region that holds one manager's command. */
export function installCommandLabel(manager: string): string {
  return `Install command for ${manager}`;
}

/** What a copy button names when it copies one manager's command, in its name and its announcements. */
export function installCopyLabel(manager: string): string {
  return `${manager} install command`;
}

/** The group's accessible name, the install block's label. */
export const INSTALL_GROUP_LABEL = "Package manager";

/** The copy button's name before the thing it copies, and what it announces. */
export const COPY_CODE = {
  idle: "Copy code",
  copied: "Copied",
  failed: "Copy failed",
  /** What is announced when a file copied, naming the file. */
  copiedMessage: (file: string) => `Code copied, ${file}`,
  /** What is announced when a file did not copy, naming it and saying what to do instead. */
  failedMessage: (file: string) =>
    `Could not copy ${file}. Select the code and copy it manually.`,
} as const;

/**
 * The words one copyable block carries for `COPY_CODE_SCRIPT`, as the JSON in
 * its `data-copy` attribute: the copy button's name in each state, naming
 * what it copies, and what is announced after a copy and after a failed one.
 */
export function copyMessages(label: string): string {
  return JSON.stringify({
    idle: `${COPY_CODE.idle}, ${label}`,
    copied: `${COPY_CODE.copied}, ${label}`,
    failed: `${COPY_CODE.failed}, ${label}`,
    said: COPY_CODE.copiedMessage(label),
    failedSaid: COPY_CODE.failedMessage(label),
  });
}

/** The release line's words around the version and its date, and the link to how ready it is. */
export const RELEASE_TEXT = {
  /** The line, with the version and the day written out. */
  line: (version: string, date: string) =>
    `The latest release is ${version}, released on ${date}.`,
  /** The link after it, to the readiness section. */
  readiness: { text: "How ready it is", href: `#${READINESS_ID}` },
} as const;

/** One line of project status, which opens the readiness section. */
export const STATUS_LINE =
  "It is before version 1.0 and not stable: a minor release can change the public API, and each release's notes say what to change.";

/** A line as plain text: the words of its links and names, with no markup. */
export function lineToText(line: Line): string {
  return line
    .map((run) => {
      if (typeof run === "string") {
        return run;
      }
      return "code" in run ? run.code : run.text;
    })
    .join("");
}

/** The id of the section that holds the questions. */
export const QUESTIONS_ID = "questions";

/** The page's questions and answers as plain text, for its FAQ structured data. */
export function faqEntries(): { question: string; answer: string }[] {
  return SECTIONS.filter((section) => section.id === QUESTIONS_ID)
    .flatMap((section) => section.blocks)
    .filter((block) => block.kind === "details")
    .flatMap((block) => block.items)
    .map(({ summary, detail }) => ({
      question: summary,
      answer: detail.map(lineToText).join(" "),
    }));
}

/** The words of one picture. */
export interface PlateText {
  /** What the picture shows, apart from its theme and basemap: the start of its alt text and what `/index.md` says in its place. */
  readonly description: string;
  /** The line under the picture, before its basemaps and credits. */
  readonly caption: string;
}

/**
 * The words of each picture, which are captures of the running playground
 * (`captureSubjects.ts`). The capture script checks the length each picture
 * measures against the subject's `readout`, so what the description says is
 * what the picture shows. The two are one view at two sizes: the narrow one
 * on a phone, the wide one from the tablet width.
 */
export const PLATES: Readonly<Record<CaptureSubjectId, PlateText>> = {
  hero: {
    description: `The MapCairn playground over Cape Town with a line of ${measuredReadout("hero")} drawn from Newlands to Sybrand Park with the Draw tool, its length in the Draw panel.`,
    caption:
      "Screenshot of the playground, drawing a line across Cape Town. The Try the playground button above opens the real thing.",
  },
  heroWide: {
    description: `The MapCairn playground over Cape Town on a wide screen with a line of ${measuredReadout("heroWide")} drawn from Newlands to Sybrand Park with the Draw tool, its length in the Draw panel, the toolbar's Layers, Directions, Draw and Settings buttons, and the search box with its Commands button.`,
    caption:
      "Screenshot of the playground, drawing a line across Cape Town. The Try the playground button above opens the real thing.",
  },
};

/** The picture the page shows on a phone, and the one it shows from the tablet width: the same view at two sizes. */
export const DEMO_PLATES = { narrow: "hero", wide: "heroWide" } as const;

/** The alt text of a picture: a screenshot, and what it shows. Only one theme's image is ever drawn, so it says nothing of the theme. */
export function plateAlt(id: CaptureSubjectId): string {
  return `Screenshot: ${PLATES[id].description}`;
}

/**
 * The credits that go with a picture: those the map itself shows for each
 * basemap it is drawn over, from the basemap's definition in the SDK, so they
 * cannot differ from the playground's own. Each credit appears once.
 */
export function plateCredits(
  id: CaptureSubjectId,
): readonly BasemapAttributionEntry[] {
  const credits = Object.values(captureSubject(id).basemaps).flatMap(
    (basemapId) => {
      const basemap = getBasemap(basemapId);
      if (basemap === undefined) {
        throw new Error(`No basemap ${basemapId}.`);
      }
      return buildAttribution(basemap);
    },
  );
  return credits.filter(
    (credit, index) =>
      credits.findIndex((other) => other.text === credit.text) === index,
  );
}

/** What leads the credits under a picture. */
export const PLATE_CREDITS_LEAD = "Map credits:";

/** The credits of a picture as plain words, for `/index.md` and `/llms-full.txt`. */
export function plateCreditsText(id: CaptureSubjectId): string {
  return `${PLATE_CREDITS_LEAD} ${plateCredits(id)
    .map((credit) => credit.text)
    .join(", ")}.`;
}

/** The README's whole app, whose mount the page shows. */
const MAIN_FILE =
  EMBED_EXAMPLE_FILES.find((file) => file.name === "src/main.ts")?.code ?? "";

/**
 * The lines of a source from the one that starts with `start` to the first
 * closing brace at the start of a line, so an excerpt is cut from the real file
 * and cannot differ from it.
 */
export function excerptOf(source: string, start: string): string {
  const lines = source.split("\n");
  const first = lines.findIndex((line) => line.startsWith(start));
  const last = lines.findIndex((line, index) => index > first && line === "}");
  if (first < 0 || last < 0) {
    throw new Error(`No block starting with "${start}" to cut.`);
  }
  return lines.slice(first, last + 1).join("\n");
}

/** The mount the page shows: the README's `createMap`, a `<mapcairn-map>` element with a starting view, the search tool and services that draw the real map, cut from its `main.ts`. */
export const EMBED_EXCERPT = excerptOf(MAIN_FILE, "function createMap()");

/** The page's sections, in reading order. */
export const SECTIONS: readonly Section[] = [
  {
    id: "what-you-get",
    heading: "What you get",
    blocks: [
      {
        kind: "features",
        items: [
          {
            name: "Accessible by default",
            text: [
              "WCAG 2.2 AA is the target in the light and the dark theme. Every gesture has a keyboard or single-tap equivalent, the map pans and zooms from the keyboard, screen readers are told what changes, and automated accessibility checks run on every pull request.",
            ],
          },
          {
            name: "Private by design",
            text: [
              "It asks for nothing until a person does: the basemap's tiles when the map shows, a layer when it is turned on, a search when it is submitted. The one exception is search suggestions, which a host may turn on and which send the text typed so far. No accounts and no tracking.",
            ],
          },
          {
            name: "The whole interface, not just the map",
            text: [
              "Search, measuring, drawing and editing shapes, directions through a routing service you choose, a layers panel, saving the map as an image and links that share what is on the map, in a light and a dark theme.",
            ],
          },
          {
            name: "Your own providers, without forking",
            text: [
              "Use your own search, routing and tiles without forking the interface: each service it talks to can be replaced. In-memory stand-ins for every service let you test the interface without WebGL or a network.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "fit",
    heading: "When it fits, and when it does not",
    blocks: [
      {
        kind: "groups",
        items: [
          {
            heading: "It fits a team that",
            list: true,
            text: [
              [
                "wants a ready-made, accessible map interface as one standard custom element;",
              ],
              [
                "shows open data that the browser fetches straight from its provider, only when asked;",
              ],
              ["wants to test its map interface without WebGL;"],
              [
                "needs the interface in its own language and can supply the words, which come from a message catalogue the host provides;",
              ],
              [
                "needs right-to-left languages: the layout mirrors, and plurals, lists, numbers and units follow the language.",
              ],
            ],
          },
          {
            heading: "It does not fit if you need",
            list: true,
            text: [
              ["a hosted service, a dataset or a GIS analysis engine;"],
              ["a map engine other than MapLibre GL JS;"],
              [
                "a prebuilt bundle for pages with no build step: releases 0.2.0 and earlier have none;",
              ],
              [
                "a bundler other than Vite or webpack that is checked with it: the consumer check builds with those two;",
              ],
              [
                "translations or fonts in the box: the SDK ships British English, and the host supplies the words for any other language and a font for a script that IBM Plex Sans does not cover;",
              ],
              [
                "more than one maintainer behind it: the project has one volunteer maintainer.",
              ],
            ],
          },
        ],
      },
    ],
  },
  {
    id: LICENCE_ID,
    heading: "Licence and cost",
    blocks: [
      {
        kind: "groups",
        items: [
          {
            heading: "What Apache-2.0 asks of your app",
            text: [
              [
                "MapCairn is Apache-2.0, an open-source licence that allows commercial use: you may use it, change it, sell a product built on it and charge for services that run it.",
              ],
              [
                "You do not have to publish or offer the source of your app. If you pass the SDK on, with or without changes, include a copy of the licence and the NOTICE file, keep its notices and say which files you changed.",
              ],
              [
                "The ",
                { text: "licence guide", href: LICENCE_GUIDE_LINK.href },
                " says it in plain words, with examples. It is not legal advice.",
              ],
            ],
          },
          {
            heading: "What it costs",
            text: [
              ["The SDK costs nothing to install or use."],
              [
                "The services a map uses, such as tiles, search and routing, are yours to choose, and each provider has its own terms.",
              ],
              [
                "The SDK's production dependencies are all permissively licensed, and the project's checks fail if one is not.",
              ],
              [
                "If your team ships a product on MapCairn, ",
                SPONSOR_LINK,
                ". Sponsoring buys no features, priority or access.",
              ],
            ],
          },
        ],
      },
    ],
  },
  {
    id: READINESS_ID,
    heading: "How ready it is",
    blocks: [
      { kind: "paragraph", text: [STATUS_LINE] },
      {
        kind: "groups",
        items: [
          {
            heading: "Where it runs",
            text: [
              [
                "The reference site runs on it in production, and every change passes the project's unit, browser and accessibility tests before it is merged.",
              ],
            ],
          },
          {
            heading: "What has been tried",
            text: [
              [
                "The published packages are drawn in Chromium in a plain HTML page and a plain Vite app, and a Vite app that draws the element from React 19 is built and tested. The consumer check builds with Vite and webpack. The reference site's browser tests run in Chromium and WebKit.",
              ],
            ],
          },
          {
            heading: "What it lacks",
            text: [
              [
                "Releases 0.2.0 and earlier have no prebuilt bundle for pages with no build step, and the project has one volunteer maintainer. The ",
                {
                  text: "capability matrix",
                  href: CAPABILITY_MATRIX_LINK.href,
                },
                " lists what the SDK has, partly has and lacks.",
              ],
            ],
          },
        ],
      },
    ],
  },
  {
    id: "embed",
    heading: "Embed a map",
    blocks: [
      {
        kind: "paragraph",
        text: [
          "The install command adds ",
          { code: "@mapcairn/sdk" },
          " and its peers. A whole Vite app is three files: ",
          { code: "index.html" },
          ", a short style sheet that gives the map a height, and ",
          { code: "src/main.ts" },
          ". This part of ",
          { code: "src/main.ts" },
          " creates the map: a ",
          { code: "<mapcairn-map>" },
          " element with a starting view, a search box and services that draw the real map.",
        ],
      },
      {
        kind: "code",
        label: "src/main.ts, an excerpt",
        language: "ts",
        code: EMBED_EXCERPT,
      },
      {
        kind: "paragraph",
        text: [
          "Search and the rest of the interface run on in-memory stand-ins until you add adapters, and the map asks a public tile provider for its tiles once it mounts, so choose the basemap whose terms and privacy you accept.",
        ],
      },
      {
        kind: "paragraph",
        text: [
          "The ",
          { text: "embedding walkthrough", href: EMBED_GUIDE_LINK.href },
          " has all three files, what each part does and the Content Security Policy the page needs. ",
          { text: "examples/embed", href: EXAMPLE_APP_LINK.href },
          " is a fuller app that uses the SDK only through its public entry points.",
        ],
      },
    ],
  },
  {
    id: QUESTIONS_ID,
    heading: "Questions",
    blocks: [
      {
        kind: "details",
        items: [
          {
            summary: "Which packages does it install?",
            detail: [
              [
                "One, ",
                { code: "@mapcairn/sdk" },
                ", which re-exports the packages below; the MapLibre adapter is at the subpath ",
                { code: "@mapcairn/sdk/adapter-maplibre" },
                ". Each is also published on its own, as the advanced option for a host that wants fewer dependencies.",
              ],
              [
                { code: "@mapcairn/core" },
                ": the port interfaces, pure logic, basemap definitions, fakes and contract suites. No React and no browser globals.",
              ],
              [
                { code: "@mapcairn/map" },
                ": the map interface behind one element, ",
                { code: "<mapcairn-map>" },
                ", from the chrome, the sheet and its panels to the tools.",
              ],
              [
                { code: "@mapcairn/theme" },
                ": the typed design tokens and their contrast calculations.",
              ],
              [
                { code: "@mapcairn/adapter-maplibre" },
                ": the MapLibre GL JS map adapter. It is the only part that imports a map engine, and the umbrella's root never does.",
              ],
            ],
          },
          {
            summary: "Which frameworks does it work with?",
            detail: [
              [
                "It is one standard custom element, so it works in any framework or none, anywhere HTML and JavaScript run: a page sets properties on it and listens to its events.",
              ],
              [
                "A plain HTML page and a plain Vite app are drawn in Chromium, and a Vite app that draws it from React 19 is built and tested. An app with a build needs a bundler that handles CSS imports: the styles are compiled stylesheets, so no style plugin is needed. The map engine is MapLibre GL JS, reached through an adapter.",
              ],
            ],
          },
          {
            summary: "What does the playground use?",
            detail: [
              [
                "The playground is the reference site, built from these packages. Its search, directions and data layers are this site's adapters and definitions. " +
                  PUBLIC_SERVICES_NOTE,
              ],
              [
                "It counts page views with Cloudflare Web Analytics, which is cookieless, and its browser contacts the map tile providers, the search and routing services when you use them, and a layer's provider when you turn it on, as ",
                { text: "its privacy policy", href: "/privacy" },
                " lists.",
              ],
              [
                "Your app supplies its own providers. The SDK ships the interface, the MapLibre adapter and in-memory fakes.",
              ],
            ],
          },
        ],
      },
    ],
  },
];
