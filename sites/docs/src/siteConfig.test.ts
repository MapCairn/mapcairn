// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import storybookConfig from "../../storybook/cloudflare.config";
import cloudflareConfig from "../cloudflare.config";
import {
  BASE_URL,
  HOST_ORIGIN,
  SHARE_IMAGE_ALT,
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_PATH,
  SHARE_IMAGE_URL,
  SHARE_IMAGE_WIDTH,
  SITE_ORIGIN,
  STORYBOOK_URL,
} from "./siteConfig";

const HOST_PAGE_META = readFileSync(
  new URL("../../../packages/web/src/buildPageMeta.ts", import.meta.url),
  "utf8",
);

const HOST_SITE_CONFIG = readFileSync(
  new URL("../../../packages/web/src/constants/siteConfig.ts", import.meta.url),
  "utf8",
);

describe("siteConfig", () => {
  it("names the reference site's origin, which the documentation links to by full address", () => {
    expect(HOST_SITE_CONFIG).toContain(
      `export const SITE_URL = "${HOST_ORIGIN}";`,
    );
  });

  it("names the documentation origin the reference site links to", () => {
    expect(HOST_SITE_CONFIG).toContain(
      `export const DOCS_URL = "${SITE_ORIGIN}/";`,
    );
  });

  it("names the Storybook workbench's address, which the reference site's footer links too", () => {
    expect(HOST_SITE_CONFIG).toContain(
      `export const STORYBOOK_URL = "${STORYBOOK_URL}";`,
    );
  });

  it("uses the product page's share image, at the path, size and alt text the reference site gives it", () => {
    expect(HOST_PAGE_META).toContain(`path: "${SHARE_IMAGE_PATH}"`);
    expect(HOST_PAGE_META).toContain(`alt: "${SHARE_IMAGE_ALT}"`);
    expect(SHARE_IMAGE_URL).toBe(`${HOST_ORIGIN}${SHARE_IMAGE_PATH}`);
    expect(HOST_SITE_CONFIG).toContain(
      `export const OG_IMAGE_WIDTH = ${SHARE_IMAGE_WIDTH};`,
    );
    expect(HOST_SITE_CONFIG).toContain(
      `export const OG_IMAGE_HEIGHT = ${SHARE_IMAGE_HEIGHT};`,
    );
  });

  it("serves the site at the root of its own hostname", () => {
    expect(BASE_URL).toBe("/");
    expect(new URL(SITE_ORIGIN).pathname).toBe("/");
  });

  it("is a different origin from the reference site, so no link between them is relative", () => {
    expect(new URL(SITE_ORIGIN).origin).not.toBe(new URL(HOST_ORIGIN).origin);
  });
});

const HOST_WORKER_CONFIG = readFileSync(
  new URL("../../../packages/web/cloudflare.config.ts", import.meta.url),
  "utf8",
);

describe("the host's Worker configuration", () => {
  it("is on the same compatibility date", () => {
    const { worker } = cloudflareConfig as {
      worker: { compatibilityDate: string };
    };
    expect(HOST_WORKER_CONFIG).toContain(
      `compatibilityDate = "${worker.compatibilityDate}"`,
    );
  });
});

describe("the Worker's configuration", () => {
  const { worker } = cloudflareConfig as {
    worker: {
      assets: { basePath?: string };
      triggers?: unknown;
      domains?: string[];
      workersDev: boolean;
    };
  };

  it("serves the assets from the root, as the site is built for", () => {
    expect(worker.assets.basePath).toBeUndefined();
  });

  it("owns the site's hostname as its Custom Domain, with no route", () => {
    expect(worker.domains?.[0]).toBe(new URL(SITE_ORIGIN).hostname);
    expect(worker.triggers).toBeUndefined();
  });

  it("keeps the previous .com hostname attached until a zone redirect replaces it", () => {
    expect(worker.domains).toEqual(["docs.mapcairn.org", "docs.mapcairn.com"]);
  });

  it("stays off workers.dev, as the reference site does", () => {
    expect(worker.workersDev).toBe(false);
  });
});

describe("the Storybook Worker's configuration", () => {
  const { worker } = storybookConfig as { worker: { domains?: string[] } };

  it("owns the workbench's hostname and keeps the previous .com hostname attached", () => {
    expect(worker.domains).toEqual([
      new URL(STORYBOOK_URL).hostname,
      "storybook.mapcairn.com",
    ]);
  });
});
