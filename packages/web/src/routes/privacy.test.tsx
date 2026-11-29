// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
} from "@mapcairn/core";
import { render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { HostProvider } from "../host/HostProvider";
import { AF_CATALOGUE } from "../i18n/af";
import PrivacyRoute, { handle, links, meta } from "./privacy";

describe("privacy route title", () => {
  it("names the catalogue key its tab title follows the language through", () => {
    expect(handle).toEqual({ titleKey: "privacy.title", brand: "last" });
  });
});

describe("privacy route page", () => {
  afterEach(() => {
    document.title = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
  });

  it("shows the policy and keeps the document's language and title in the host's language, without the SDK's providers", () => {
    const Stub = createRoutesStub([
      {
        path: "/privacy",
        handle,
        Component: () => (
          <HostProvider
            services={createFakeServices({
              messages: createMessageCatalogue(
                "af",
                AF_CATALOGUE,
                EN_GB_CATALOGUE,
              ),
            })}
          >
            <PrivacyRoute />
          </HostProvider>
        ),
      },
    ]);
    render(<Stub initialEntries={["/privacy"]} />);

    expect(
      screen.getByRole("heading", { name: "Privaatheidsbeleid", level: 1 }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("af");
    expect(document.title).toBe("Privaatheidsbeleid | MapCairn");
    expect(screen.queryByTestId("live-region-polite")).toBeNull();
  });
});

describe("privacy route links", () => {
  it("sets a canonical link to /privacy", () => {
    const rels = links();

    expect(rels).toContainEqual({
      rel: "canonical",
      href: "https://mapcairn.com/privacy",
    });
  });
});

describe("privacy route meta", () => {
  it("sets its own title and description rather than the root route's", () => {
    const tags = meta({} as never);

    expect(tags).toContainEqual({ title: "Privacy policy | MapCairn" });
    expect(tags).toContainEqual(
      expect.objectContaining({
        name: "description",
        content: expect.stringContaining("privacy policy"),
      }),
    );
  });

  it("derives its Open Graph/JSON-LD tags from its own URL and title, not the root route's", () => {
    const tags = meta({} as never);

    expect(tags).toContainEqual({
      property: "og:url",
      content: "https://mapcairn.com/privacy",
    });
    expect(tags).toContainEqual({
      property: "og:title",
      content: "Privacy policy | MapCairn",
    });

    const jsonLdTag = tags?.find((tag) => "script:ld+json" in tag) as
      | { "script:ld+json": { "@graph": Record<string, unknown>[] } }
      | undefined;
    expect(jsonLdTag?.["script:ld+json"]["@graph"]).toContainEqual(
      expect.objectContaining({
        "@type": "WebPage",
        name: "Privacy policy | MapCairn",
        url: "https://mapcairn.com/privacy",
      }),
    );
  });

  it("still carries the site-wide Open Graph tags shared with every route", () => {
    const tags = meta({} as never);

    expect(tags).toContainEqual({ property: "og:type", content: "website" });
    expect(tags).toContainEqual(
      expect.objectContaining({ name: "twitter:card" }),
    );
  });
});
