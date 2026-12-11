// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { McpIndex } from "../scripts/mcpIndex";
import type { AssetsFetcher } from "./docsIndex";

/** A fake of the Worker's static assets binding, for the Worker's tests. */
export interface FakeAssets extends AssetsFetcher {
  /** Every path asked for, in order. */
  readonly requested: string[];
  /** The origin of every request, in order. */
  readonly origins: string[];
}

/**
 * A fake ASSETS binding that answers the paths it holds and 404 for any other.
 * @param files - The body of each file, by path on the site.
 */
export function fakeAssets(
  files: Readonly<Record<string, string>>,
): FakeAssets {
  const requested: string[] = [];
  const origins: string[] = [];
  return {
    requested,
    origins,
    async fetch(request: Request): Promise<Response> {
      const { pathname, origin } = new URL(request.url);
      requested.push(pathname);
      origins.push(origin);
      const body = files[pathname];
      return body === undefined
        ? new Response("Not found", { status: 404 })
        : new Response(body);
    },
  };
}

/** A small build's index: two guides and an API member page that llms.txt does not list. */
export const SAMPLE_INDEX: McpIndex = {
  pages: [
    {
      title: "Choose a basemap",
      path: "/tasks/choose-a-basemap/",
      description: "Let people pick a basemap.",
      copy: "/tasks/choose-a-basemap.md",
      listed: true,
    },
    {
      title: "Theming",
      path: "/guides/theming/",
      description: "Change the colours of the chrome.",
      copy: "/guides/theming.md",
      listed: true,
    },
    {
      title: "BASEMAPS",
      path: "/api/core/BASEMAPS/",
      description: "Every built-in basemap.",
      copy: "/api/core/BASEMAPS.md",
      listed: false,
    },
  ],
  sections: [
    {
      page: 0,
      heading: "",
      anchor: "",
      text: "A basemap is the picture under your data.",
    },
    {
      page: 0,
      heading: "Add a picker",
      anchor: "add-a-picker",
      text: "The picker lists every basemap you offer and shows its credits.",
    },
    {
      page: 1,
      heading: "Accent",
      anchor: "accent",
      text: "The accent colour fills the controls.",
    },
    {
      page: 2,
      heading: "",
      anchor: "",
      text: "Every built-in basemap, in the order the picker shows them.",
    },
  ],
};

/** The files of the sample build, by path. */
export const SAMPLE_FILES: Readonly<Record<string, string>> = {
  "/mcp-index.json": JSON.stringify(SAMPLE_INDEX),
  "/tasks/choose-a-basemap.md": "# Choose a basemap\n\nPick one.\n",
  "/guides/theming.md": "# Theming\n\nChange the accent.\n",
  "/api/core/BASEMAPS.md": "# BASEMAPS\n\nEvery built-in basemap.\n",
};
