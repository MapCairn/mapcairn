// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { SidebarEntry } from "./scripts/docChecks";

/** The sidebar entry for the API reference, which `scripts/generateApi.ts` writes. */
const API_SIDEBAR_FILE = fileURLToPath(
  new URL("./docs/api/_sidebar.json", import.meta.url),
);

/**
 * Reads the generated API reference's sidebar. A missing file stops the build
 * with the command that writes it, instead of leaving the reference out.
 */
function apiSidebar(): SidebarEntry {
  if (!existsSync(API_SIDEBAR_FILE)) {
    throw new Error(
      'docs/api/_sidebar.json is missing. Run "pnpm --filter @mapcairn/docs run generate" to write the API reference.',
    );
  }
  return JSON.parse(readFileSync(API_SIDEBAR_FILE, "utf8")) as SidebarEntry;
}

/** The sidebar entry for the changelog, which `scripts/generateChangelog.ts` writes. */
const CHANGELOG_SIDEBAR_FILE = fileURLToPath(
  new URL("./docs/changelog/_sidebar.json", import.meta.url),
);

/** Reads the changelog's sidebar entry. A missing file stops the build with the command that writes it. */
function changelogSidebar(): SidebarEntry {
  if (!existsSync(CHANGELOG_SIDEBAR_FILE)) {
    throw new Error(
      'docs/changelog/_sidebar.json is missing. Run "pnpm --filter @mapcairn/docs run generate" to write the changelog.',
    );
  }
  return JSON.parse(
    readFileSync(CHANGELOG_SIDEBAR_FILE, "utf8"),
  ) as SidebarEntry;
}

/** The sidebar entries for the pages built from `ARCHITECTURE.md` and `DESIGN.md`, which `scripts/generateRepositoryDocs.ts` writes. */
const GENERATED_SIDEBAR_FILE = fileURLToPath(
  new URL("./docs/generated/_sidebar.json", import.meta.url),
);

/** Reads the sidebar entries of the generated repository pages. A missing file stops the build with the command that writes it. */
function generatedSidebar(): SidebarEntry[] {
  if (!existsSync(GENERATED_SIDEBAR_FILE)) {
    throw new Error(
      'docs/generated/_sidebar.json is missing. Run "pnpm --filter @mapcairn/docs run generate" to write the Architecture and Design system pages.',
    );
  }
  return JSON.parse(
    readFileSync(GENERATED_SIDEBAR_FILE, "utf8"),
  ) as SidebarEntry[];
}

/**
 * The documentation's one sidebar. Every page in `docs/` must be listed
 * here: `scripts/verifyBuild.ts` and `scripts/docChecks.test.ts` fail the
 * build on a page that is not. The API reference's part is written from the
 * packages' API models.
 */
export const sidebar: SidebarEntry[] = [
  "get-started",
  {
    type: "category",
    label: "Tasks",
    items: [
      "tasks/choose-a-basemap",
      "tasks/add-a-layer",
      "tasks/draw-shapes",
      "tasks/theme-the-interface",
      "tasks/follow-the-system-theme",
      "tasks/translate-the-interface",
      "tasks/host-on-a-server-rendered-page",
    ],
  },
  {
    type: "category",
    label: "Build an app",
    items: [
      "guides/embed-a-map",
      "guides/without-react",
      "guides/browser-route",
      "guides/blazor",
      "guides/extending",
      "guides/theming",
      "guides/layer-definitions",
      "guides/add-a-language",
      "guides/translate-the-sdk",
      "guides/content-security-policy",
      "guides/serving-layers",
      "guides/serving-from-iis",
    ],
  },
  {
    type: "category",
    label: "Reference",
    items: [
      "guides/public-api",
      "guides/migrate-to-the-element",
      "guides/supported-versions",
      "guides/capability-matrix",
      "guides/performance",
      "guides/machine-readable-data",
      "guides/use-the-docs-from-a-coding-agent",
      "troubleshooting",
    ],
  },
  apiSidebar(),
  {
    type: "category",
    label: "Architecture and design",
    items: [
      ...generatedSidebar(),
      "design-visual",
      "design-governance",
      "brand",
    ],
  },
  {
    type: "category",
    label: "About the project",
    items: [
      "guides/using-the-reference-site",
      "guides/add-to-the-reference-site",
      "guides/how-the-reference-site-is-built",
      "guides/licence",
      "roadmap",
    ],
  },
  changelogSidebar(),
];

/** The sidebars Docusaurus reads. */
export default { docs: sidebar };
