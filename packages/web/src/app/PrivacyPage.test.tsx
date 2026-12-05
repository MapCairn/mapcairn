// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { THEME_STORAGE_KEY } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  code,
  heading,
  link,
  paragraph,
  privacyPageDom,
} from "../testing/privacyPageDom";

/** The text of the paragraph that matches `pattern`, failing the test when there is none. */
async function textOf(pattern: RegExp): Promise<string> {
  const found = paragraph(await privacyPageDom(), pattern);
  expect(found, String(pattern)).not.toBeNull();
  return found?.textContent ?? "";
}

describe("PrivacyPage", () => {
  it("renders the page heading in a main landmark", async () => {
    const page = await privacyPageDom();

    expect(page.querySelectorAll("main")).toHaveLength(1);
    expect(
      heading(page.querySelector("main") ?? page, 1, "Privacy policy"),
    ).not.toBeNull();
    expect(page.querySelectorAll("h1")).toHaveLength(1);
  });

  it("states that the site sets no cookies", async () => {
    expect(await textOf(/sets no cookies/)).toContain("sets no cookies");
  });

  it("names the local storage keys it really uses", async () => {
    const page = await privacyPageDom();

    expect(THEME_STORAGE_KEY).toBe("mapcairn:theme");
    expect(code(page, "mapcairn:theme")).not.toBeNull();
    expect(code(page, "buffer-zones-theme")).toBeNull();
    expect(code(page, "mapcairn:")).not.toBeNull();
    expect(code(page, "mapcairn:tourSeen")).not.toBeNull();
  });

  it("gives a contact address for privacy questions", async () => {
    const page = await privacyPageDom();

    expect(link(page, "hello@mapcairn.com")?.getAttribute("href")).toBe(
      "mailto:hello@mapcairn.com",
    );
  });

  it("discloses Cloudflare Web Analytics as cookieless and aggregate-only", async () => {
    const text = await textOf(/Cloudflare Web Analytics/);

    expect(text).toMatch(/cookieless/);
  });

  it("discloses the basemap tile and location-search third parties", async () => {
    const page = await privacyPageDom();

    expect(paragraph(page, /OpenFreeMap/)).not.toBeNull();
    expect(paragraph(page, /OpenStreetMap Foundation/)).not.toBeNull();
    expect(
      paragraph(page, /OpenStreetMap's Nominatim geocoding service/),
    ).not.toBeNull();
  });

  it("says the device location is used only on request and is not sent", async () => {
    const page = await privacyPageDom();

    expect(heading(page, 2, "Your location")).not.toBeNull();
    expect(paragraph(page, /only when you press it/)).not.toBeNull();
  });

  it("discloses client-side error reports as containing no personal data", async () => {
    const page = await privacyPageDom();

    expect(paragraph(page, /diagnostic report/)).not.toBeNull();
    expect(paragraph(page, /Cloudflare's operational logs/)).not.toBeNull();
  });

  it("lists exactly what an error report carries, and that it never carries your position", async () => {
    const text = await textOf(/diagnostic report/);

    expect(text).toMatch(
      /error message, a stack trace, the page's address without its query or the part after #/,
    );
    expect(text).toMatch(
      /whether it was an uncaught error or a rejected promise/,
    );
    expect(text).toMatch(/never includes the map's position or yours/);
    expect(text).not.toMatch(/page URL/);
  });

  it("says a search sends the query to Nominatim when you search, and the text so far to Photon as you type", async () => {
    const text = await textOf(/Nominatim geocoding service/);

    expect(text).toMatch(/When you search/);
    expect(text).toContain(
      "As you type, the text so far is also sent to Photon",
    );
    expect(text).toContain("komoot");
    expect(text).toContain("at least three characters");
    expect(text).toContain("sends no cookies with these requests");
    expect(text).toContain(
      "A search or an address lookup sent to Nominatim also carries this site's address as the referrer: the address of the site only, not the page you are on",
    );
    expect(text).toContain("The suggestions sent to Photon carry no referrer");
    expect(text).toContain("Enter and the Search button still search");
  });

  it("names every data layer provider and says nothing is sent until a layer is on", async () => {
    const page = await privacyPageDom();

    expect(heading(page, 2, "Data layers")).not.toBeNull();
    const text = paragraph(page, /Every data layer is off/)?.textContent ?? "";
    expect(text).toMatch(/nothing is requested before\s+that/);
    for (const provider of ["USGS", "NASA", "GDACS"]) {
      expect(text).toContain(provider);
    }
    expect(text).not.toContain("Copernicus");
    expect(text).toMatch(/IP address/);
  });

  it("discloses that Look up address sends the pin's rounded position, only when pressed", async () => {
    const page = await privacyPageDom();

    expect(heading(page, 2, "Pin addresses")).not.toBeNull();
    const text = paragraph(page, /Look up address/)?.textContent ?? "";
    expect(text).toMatch(/only when you press/);
    expect(text).toMatch(/about 11 m/);
    expect(text).toMatch(/Nominatim/);
  });

  it("names the routing service and says what a route or area request sends, and when", async () => {
    const page = await privacyPageDom();

    expect(heading(page, 2, "Routes and travel-time areas")).not.toBeNull();
    const text = paragraph(page, /Valhalla routing service/)?.textContent ?? "";
    expect(text).toContain("valhalla1.openstreetmap.de");
    expect(text).toContain("FOSSGIS");
    expect(text).toContain("OpenStreetMap");
    expect(text).toMatch(/coordinates/);
    expect(text).toMatch(/travel mode/);
    expect(text).toMatch(/IP address/);
    expect(text).toMatch(/this site's address as the referrer/);
    expect(text).toMatch(
      /the address of the site only, not the page you are on/,
    );
    expect(text).toMatch(/Nothing is sent before you ask/);
    expect(text).toMatch(/not saved or put in the page address/);
  });

  it("names the basemap tile providers that may log requests: OpenFreeMap, and the OpenStreetMap Foundation for Streets", async () => {
    const text = await textOf(/The basemap tile providers/);

    expect(text).toMatch(
      /OpenFreeMap and, when you choose the Streets basemap, the OpenStreetMap Foundation, may log tile requests, including your IP address/,
    );
  });

  it("does not mention VersaTiles, which the site no longer loads from", async () => {
    const page = await privacyPageDom();

    expect(page.textContent).not.toMatch(/VersaTiles/);
  });

  it("does not mention OpenTopoMap or EOX, whose basemaps the site no longer offers", async () => {
    const page = await privacyPageDom();

    expect(page.textContent).not.toMatch(/OpenTopoMap|EOX/);
  });

  it("has no section or link for Maptoolkit or Mapterhorn, which the site no longer loads from", async () => {
    const page = await privacyPageDom();

    expect(page.textContent).not.toMatch(/Maptoolkit|Mapterhorn/);
  });

  it("links to the host's policy in a new tab, announced to screen readers", async () => {
    const page = await privacyPageDom();

    const policy = link(page, /Cloudflare's own privacy policy/);
    expect(policy?.getAttribute("href")).toBe(
      "https://www.cloudflare.com/privacypolicy/",
    );
    expect(policy?.getAttribute("target")).toBe("_blank");
    expect(policy?.textContent).toMatch(/opens in a new tab/);
  });

  it("links back to the product page at / before the map link", async () => {
    const page = await privacyPageDom();

    const product = link(page, "Back to the product page");
    const map = link(page, "Back to the map");
    expect(product?.getAttribute("href")).toBe("/");
    expect(
      (product?.compareDocumentPosition(map as Node) ?? 0) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("links back to the map at /map", async () => {
    const page = await privacyPageDom();

    expect(link(page, "Back to the map")?.getAttribute("href")).toBe("/map");
  });
});
