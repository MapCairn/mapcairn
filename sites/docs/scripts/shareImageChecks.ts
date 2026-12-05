// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  SHARE_IMAGE_ALT,
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_URL,
  SHARE_IMAGE_WIDTH,
} from "../src/siteConfig";

/** A share image tag a page must carry, and the value it must have. */
interface ShareImageTag {
  /** The attribute that names the tag: Open Graph uses `property`, Twitter `name`. */
  readonly attribute: "property" | "name";
  readonly key: string;
  readonly value: string;
}

const SHARE_IMAGE_TAGS: readonly ShareImageTag[] = [
  { attribute: "property", key: "og:image", value: SHARE_IMAGE_URL },
  { attribute: "name", key: "twitter:image", value: SHARE_IMAGE_URL },
  {
    attribute: "property",
    key: "og:image:width",
    value: String(SHARE_IMAGE_WIDTH),
  },
  {
    attribute: "property",
    key: "og:image:height",
    value: String(SHARE_IMAGE_HEIGHT),
  },
  { attribute: "property", key: "og:image:alt", value: SHARE_IMAGE_ALT },
  { attribute: "name", key: "twitter:image:alt", value: SHARE_IMAGE_ALT },
];

/** The `content` of the first `meta` tag whose attribute has this key, or null. */
function metaContent(
  html: string,
  { attribute, key }: ShareImageTag,
): string | null {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (tag.includes(` ${attribute}="${key}"`)) {
      return /\scontent="([^"]*)"/i.exec(tag)?.[1] ?? "";
    }
  }
  return null;
}

/**
 * What is wrong with a built page's link preview tags: a missing `og:image`,
 * `twitter:image`, size or alt text, or one that differs from the shared
 * image's. A page without them is shared as a bare link.
 * @param page - The page, relative to the build folder.
 * @param html - The page.
 */
export function shareImageFindings(page: string, html: string): string[] {
  const findings: string[] = [];
  for (const tag of SHARE_IMAGE_TAGS) {
    const content = metaContent(html, tag);
    if (content === null) {
      findings.push(`${page} has no ${tag.key} tag.`);
    } else if (content !== tag.value) {
      findings.push(
        `${page}: ${tag.key} is ${content}, and should be ${tag.value}.`,
      );
    }
  }
  return findings;
}
