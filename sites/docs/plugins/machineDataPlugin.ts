// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { LoadContext, Plugin } from "@docusaurus/types";
import {
  API_FILE,
  apiJson,
  CATALOG_FILE_NAME,
  type CatalogData,
  headingsOf,
  PAGES_FILE,
  type PageHeading,
  pagesJson,
} from "../scripts/machineData";
import type { CopyContext, DocPage } from "../scripts/markdownCopies";
import { SDK_VERSION } from "../scripts/sdkVersion";
import { readSitePages } from "./markdownCopiesPlugin";

/**
 * Reads what the API generator left for the build.
 * @param file - The catalog file.
 */
export function readCatalogData(file: string): CatalogData {
  if (!existsSync(file)) {
    throw new Error(
      `${file} is missing. Run "pnpm --filter @mapcairn/docs run generate" to write the API reference.`,
    );
  }
  const data = JSON.parse(readFileSync(file, "utf8")) as Partial<CatalogData>;
  if (!Array.isArray(data.packages) || !Array.isArray(data.entries)) {
    throw new Error(`${file} is not a catalog: it needs packages and entries.`);
  }
  return data as CatalogData;
}

/**
 * Writes `pages.json` and `api.json` into a finished build. Both are static
 * files made from the sources the build already holds: the page manifest from
 * the sidebar's pages and their built headings, the API catalog from the
 * model the API pages are written from.
 * @param outDir - The build folder.
 * @param pages - Every page, in sidebar order.
 * @param catalog - The API generator's data.
 * @param context - The site's origin, base path and version.
 */
export function writeMachineData(
  outDir: string,
  pages: readonly DocPage[],
  catalog: CatalogData,
  context: CopyContext,
): void {
  const headings = new Map<string, PageHeading[]>(
    pages.map((page) => [
      page.permalink,
      headingsOf(
        readFileSync(
          join(outDir, page.permalink.slice(1), "index.html"),
          "utf8",
        ),
      ),
    ]),
  );
  writeFileSync(
    join(outDir, PAGES_FILE),
    JSON.stringify(pagesJson(pages, headings, catalog.packages, context)),
  );
  writeFileSync(
    join(outDir, API_FILE),
    JSON.stringify(apiJson(catalog.entries, catalog.packages, context)),
  );
}

/** The Docusaurus plugin that runs {@link writeMachineData} after the build. */
export default function machineDataPlugin({
  siteDir,
  siteConfig,
}: LoadContext): Plugin {
  return {
    name: "mapcairn-machine-data",
    postBuild({ outDir }) {
      writeMachineData(
        outDir,
        readSitePages(siteDir),
        readCatalogData(join(siteDir, "docs", "api", CATALOG_FILE_NAME)),
        {
          origin: siteConfig.url,
          baseUrl: siteConfig.baseUrl,
          version: SDK_VERSION,
          title: siteConfig.title,
          tagline: siteConfig.tagline,
        },
      );
    },
  };
}
