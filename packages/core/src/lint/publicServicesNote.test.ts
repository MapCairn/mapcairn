// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

function read(file: string): string {
  return readFileSync(path.join(REPO, file), "utf8");
}

/** The reference site's note on its public services, read as text so a guide cannot drift from it. */
function publicServicesNote(): string {
  const source = read("packages/web/src/product/productContent.ts");
  const match = /export const PUBLIC_SERVICES_NOTE =\s*"([^"]+)"/.exec(source);
  expect(
    match,
    "PUBLIC_SERVICES_NOTE is a plain string constant",
  ).not.toBeNull();
  return match?.[1] ?? "";
}

describe("the note on the reference site's public services", () => {
  it("is in the guide to the reference site, word for word", () => {
    expect(
      read("sites/docs/docs/guides/using-the-reference-site.md"),
    ).toContain(publicServicesNote());
  });
});

describe("Get started", () => {
  const guide = read("sites/docs/docs/get-started.md");

  it("points its next steps to writing a real search provider", () => {
    expect(guide).toContain("guides/extending.md#write-a-search-provider");
  });

  it("says the reference site's search is a demo service", () => {
    expect(guide).toContain("using-the-reference-site.md");
  });
});

describe("the section on using the public services", () => {
  const guide = read("sites/docs/docs/guides/extending.md");
  const heading = "## Use the public services responsibly";
  const start = guide.indexOf(heading);
  const section = start === -1 ? "" : guide.slice(start).split(/\n## /)[0];

  it("is in Extend the SDK", () => {
    expect(start, "extending.md has the section").toBeGreaterThan(-1);
  });

  it.each([
    "https://operations.osmfoundation.org/policies/nominatim/",
    "https://operations.osmfoundation.org/policies/tiles/",
    "https://fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen",
    "https://photon.komoot.io",
  ])("links the policy at %s", (url) => {
    expect(section).toContain(url);
  });

  it("points at the host adapters as reference code", () => {
    expect(section).toContain("packages/web/src/adapters");
  });

  it("says autocomplete must not be built on Nominatim", () => {
    expect(section).toMatch(/auto-?complete/i);
  });

  it("is linked from the routing and suggestion steps", () => {
    const anchor = "#use-the-public-services-responsibly";
    expect(
      read("sites/docs/docs/guides/add-to-the-reference-site.md"),
    ).toContain(anchor);
    expect(guide.split(anchor).length - 1).toBeGreaterThanOrEqual(2);
  });
});
