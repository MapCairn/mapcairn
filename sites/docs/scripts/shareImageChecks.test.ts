// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  SHARE_IMAGE_ALT,
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_URL,
  SHARE_IMAGE_WIDTH,
} from "../src/siteConfig";
import { shareImageFindings } from "./shareImageChecks";

/** The head tags of a page that has a complete share image, as the framework writes them. */
const COMPLETE = [
  `<meta data-rh="true" property="og:image" content="${SHARE_IMAGE_URL}">`,
  `<meta data-rh="true" name="twitter:image" content="${SHARE_IMAGE_URL}">`,
  `<meta data-rh="true" property="og:image:width" content="${SHARE_IMAGE_WIDTH}">`,
  `<meta data-rh="true" property="og:image:height" content="${SHARE_IMAGE_HEIGHT}">`,
  `<meta data-rh="true" property="og:image:alt" content="${SHARE_IMAGE_ALT}">`,
  `<meta data-rh="true" name="twitter:image:alt" content="${SHARE_IMAGE_ALT}">`,
].join("");

describe("shareImageFindings", () => {
  it("passes a page with the image, its size and its alt text for both Open Graph and Twitter", () => {
    expect(shareImageFindings("index.html", COMPLETE)).toEqual([]);
  });

  it.each([
    ["og:image", 'property="og:image"'],
    ["twitter:image", 'name="twitter:image"'],
    ["og:image:width", 'property="og:image:width"'],
    ["og:image:height", 'property="og:image:height"'],
    ["og:image:alt", 'property="og:image:alt"'],
    ["twitter:image:alt", 'name="twitter:image:alt"'],
  ])("reports a page that has no %s", (key, marker) => {
    const html = COMPLETE.split("<meta")
      .filter((tag) => tag !== "" && !tag.includes(` ${marker} `))
      .map((tag) => `<meta${tag}`)
      .join("");
    expect(shareImageFindings("guides/x/index.html", html)).toEqual([
      `guides/x/index.html has no ${key} tag.`,
    ]);
  });

  it("reports an image that is not the shared one", () => {
    const html = COMPLETE.replaceAll(
      SHARE_IMAGE_URL,
      "https://docs.mapcairn.com/other.png",
    );
    expect(shareImageFindings("index.html", html).join("\n")).toContain(
      `og:image is https://docs.mapcairn.com/other.png, and should be ${SHARE_IMAGE_URL}`,
    );
  });

  it("reports a page whose alt text or size differs from the shared image's", () => {
    const html = COMPLETE.replace(SHARE_IMAGE_ALT, "A map").replace(
      `content="${SHARE_IMAGE_WIDTH}"`,
      'content="100"',
    );
    const findings = shareImageFindings("index.html", html).join("\n");
    expect(findings).toContain("og:image:alt");
    expect(findings).toContain("og:image:width");
  });
});
