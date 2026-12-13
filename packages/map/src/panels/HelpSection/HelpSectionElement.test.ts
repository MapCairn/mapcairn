// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  DRAW_KEY_HELP,
  FakeMessageCatalogue,
  MAP_KEY_HELP,
  resolveText,
} from "@mapcairn/core";
import { screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import type { HelpSectionElement } from "./HelpSectionElement";
import type { HelpAbout } from "./helpAbout";
import { type HelpContentOptions, helpContent } from "./helpContent";

const tags = definePrivateElements();
const english = new FakeMessageCatalogue();
const words = (text: string) => resolveText(english, text);

const ALL: HelpContentOptions = {
  finePointer: true,
  hasSearch: true,
  shortcuts: {},
};

interface HelpProperties {
  readonly options?: Partial<HelpContentOptions>;
  readonly headingLevel?: 2 | 3 | 4 | 5 | 6;
  readonly about?: HelpAbout;
}

let made = 0;

async function mountHelp(
  properties: HelpProperties = {},
): Promise<HelpSectionElement> {
  made += 1;
  const element = document.createElement(tags.help) as HelpSectionElement;
  element.headingId = `help-heading-${made}`;
  element.headingLevel = properties.headingLevel ?? 3;
  element.content = helpContent(english, { ...ALL, ...properties.options });
  element.about = properties.about;
  return mountElement(element);
}

const about: HelpAbout = {
  heading: "About this map",
  text: "Open source, released under a licence.",
  link: { href: "https://example.org/source", label: "Read the source" },
};

const aboutBlock = () => within(screen.getByTestId("help-about"));

describe("the private help element", () => {
  afterEach(unmountElements);

  it("is a region named Help, drawn in the light DOM, with its test id on the section", async () => {
    const element = await mountHelp();

    const region = screen.getByRole("region", { name: "Help" });
    expect(region).toBe(screen.getByTestId("sheet-section-help"));
    expect(region.parentElement).toBe(element);
    expect(element.shadowRoot).toBeNull();
    expect(element.hasAttribute("style")).toBe(false);
  });

  it("names the region by an h3 that script can focus but the tab key skips", async () => {
    const element = await mountHelp();

    const heading = screen.getByRole("heading", { name: "Help", level: 3 });
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(element.heading).toBe(heading);
    heading.focus();
    expect(document.activeElement).toBe(heading);
  });

  it("finds its heading by its id, and has none before it has drawn or when the id is not on it", async () => {
    const undrawn = document.createElement(tags.help) as HelpSectionElement;
    expect(undrawn.heading).toBeNull();

    const element = await mountHelp();
    element.headingId = "somewhere-else";
    // Not yet drawn again: no heading carries the new id.
    expect(element.heading).toBeNull();
    await element.updateComplete;

    expect(element.heading?.id).toBe("somewhere-else");
  });

  it("draws its subheadings one level below the heading", async () => {
    await mountHelp();

    expect(
      screen.getByRole("heading", { name: "Keyboard", level: 4 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Accessibility", level: 4 }),
    ).toBeInTheDocument();
  });

  it.each([
    [2, 3],
    [4, 5],
    [6, 6],
  ] as const)(
    "puts the heading at h%i and the subheadings at h%i",
    async (level, below) => {
      await mountHelp({ headingLevel: level });

      expect(
        screen.getByRole("heading", { name: "Help", level }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Keyboard", level: below }),
      ).toBeInTheDocument();
    },
  );

  it("draws the heading again at a new level when the parent changes it", async () => {
    const element = await mountHelp({ headingLevel: 3 });

    element.headingLevel = 4;
    await element.updateComplete;

    expect(screen.getByRole("heading", { name: "Help", level: 4 })).toBe(
      element.heading,
    );
    expect(
      screen.queryByRole("heading", { name: "Help", level: 3 }),
    ).toBeNull();
  });

  it("lists every shortcut as a term and its description, in the order of the map's keys", async () => {
    await mountHelp();

    const keyboard = within(screen.getByTestId("help-keyboard"));
    expect(
      keyboard.getAllByRole("term").map((term) => term.textContent),
    ).toEqual(MAP_KEY_HELP.map((entry) => words(entry.keys)));
    expect(
      keyboard
        .getAllByRole("definition")
        .map((definition) => definition.textContent),
    ).toEqual(MAP_KEY_HELP.map((entry) => words(entry.description)));
  });

  it("lists the drawing shortcuts, in order, in a subsection of their own", async () => {
    await mountHelp();

    const drawing = within(screen.getByTestId("help-drawing"));
    expect(
      screen.getByRole("heading", { name: "Drawing", level: 4 }),
    ).toBeInTheDocument();
    expect(
      drawing.getAllByRole("term").map((term) => term.textContent),
    ).toEqual(DRAW_KEY_HELP.map((entry) => words(entry.keys)));
    expect(
      drawing
        .getAllByRole("definition")
        .map((definition) => definition.textContent),
    ).toEqual(DRAW_KEY_HELP.map((entry) => words(entry.description)));
  });

  it("keeps the arrow keys in the Keyboard subsection and lists the rotation shortcuts", async () => {
    await mountHelp();

    expect(
      within(screen.getByTestId("help-keyboard")).getByText("Arrow keys"),
    ).toBeInTheDocument();
    expect(screen.getByText("Rotate")).toBeInTheDocument();
    expect(screen.getByText("Home or 0")).toBeInTheDocument();
  });

  it("draws only the topics its content has, and says nothing of a keyboard on a touch screen", async () => {
    await mountHelp({
      options: { finePointer: false, hasSearch: false },
    });

    expect(screen.queryByTestId("help-keyboard")).toBeNull();
    expect(screen.queryByTestId("help-drawing")).toBeNull();
    expect(screen.queryByTestId("help-search")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Keyboard" })).toBeNull();
    expect(screen.queryByRole("term")).toBeNull();
    expect(screen.queryByText(/keyboard shortcuts/i)).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Accessibility" }),
    ).toBeInTheDocument();
  });

  it("says that search takes coordinates as well as place names, and that they stay on the device", async () => {
    await mountHelp();

    const search = screen.getByTestId("help-search");
    expect(
      screen.getByRole("heading", { name: "Search", level: 4 }),
    ).toBeInTheDocument();
    expect(search).toHaveTextContent("a place name or coordinates");
    expect(search).toHaveTextContent("26.2041° S, 28.0473° E");
    expect(search).toHaveTextContent(/UTM/);
    expect(search).toHaveTextContent(/MGRS/);
    expect(search).toHaveTextContent("then press Enter");
    expect(search).toHaveTextContent("read on your device, not sent");
  });

  it("has no button: Help only says things", async () => {
    await mountHelp();

    expect(screen.queryByRole("button")).toBeNull();
  });

  describe("the host's About block", () => {
    it("shows the host's heading, text and a link that opens in a new tab", async () => {
      await mountHelp({ about });

      expect(
        aboutBlock().getByRole("heading", { name: "About this map", level: 4 }),
      ).toBeInTheDocument();
      expect(aboutBlock().getByText(about.text)).toBeInTheDocument();
      const link = aboutBlock().getByRole("link", {
        name: "Read the source (opens in a new tab)",
      });
      expect(link).toHaveAttribute("href", about.link.href);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    });

    it("sits below the other topics", async () => {
      await mountHelp({ about });

      const headings = within(screen.getByTestId("sheet-section-help"))
        .getAllByRole("heading", { level: 4 })
        .map((heading) => heading.textContent);
      expect(headings.at(-1)).toBe("About this map");
      expect(headings).toContain("Accessibility");
    });

    it("is absent when the host passes none, and goes when it is taken away", async () => {
      const element = await mountHelp({ about });
      expect(screen.getByTestId("help-about")).toBeInTheDocument();

      element.about = undefined;
      await element.updateComplete;

      expect(screen.queryByTestId("help-about")).toBeNull();
      expect(screen.queryByRole("link")).toBeNull();
    });

    it.each([
      ["a javascript: address", "javascript:alert(1)"],
      ["a data: address", "data:text/html,hello"],
      ["a relative address", "/source"],
      ["a malformed address", "http://"],
      ["an empty address", ""],
    ])("shows the heading and text but no link for %s", async (_name, href) => {
      await mountHelp({
        about: { ...about, link: { ...about.link, href } },
      });

      expect(aboutBlock().getByText(about.text)).toBeInTheDocument();
      expect(aboutBlock().queryByRole("link")).toBeNull();
    });

    it("links an http address as well as an https one", async () => {
      await mountHelp({
        about: {
          ...about,
          link: { ...about.link, href: "http://example.org/" },
        },
      });

      expect(aboutBlock().getByRole("link")).toHaveAttribute(
        "href",
        "http://example.org/",
      );
    });

    describe("the link to the host's own page", () => {
      const home = { href: "/", label: "About this project" };

      it("comes first, in the same tab, with no new-tab note", async () => {
        await mountHelp({ about: { ...about, homeLink: home } });

        const links = aboutBlock().getAllByRole("link");
        expect(links.map((link) => link.textContent)).toEqual([
          "About this project",
          "Read the source (opens in a new tab)",
        ]);
        expect(links[0]).toHaveAttribute("href", "/");
        expect(links[0]).not.toHaveAttribute("target");
      });

      it.each([
        ["a path on the site", "/about"],
        ["an https address", "https://example.org/about"],
      ])("takes %s", async (_name, href) => {
        await mountHelp({
          about: { ...about, homeLink: { ...home, href } },
        });

        expect(
          aboutBlock().getByRole("link", { name: "About this project" }),
        ).toHaveAttribute("href", href);
      });

      it.each([
        ["a javascript: address", "javascript:alert(1)"],
        ["an address on another site with no scheme", "//example.org/"],
        ["a backslash the browser reads as a second slash", "/\\example.org/x"],
        ["a relative address that is not a path", "about"],
        ["an empty address", ""],
      ])("is left out for %s", async (_name, href) => {
        await mountHelp({
          about: { ...about, homeLink: { ...home, href } },
        });

        expect(
          aboutBlock().queryByRole("link", { name: "About this project" }),
        ).toBeNull();
      });
    });
  });

  describe("the host's further links", () => {
    const docs = { href: "https://docs.example.org/", label: "Documentation" };
    const links = [docs, { href: "/blog", label: "Blog" }];

    it("draws one link for each, in order, between the own-page link and the link out, in the same tab", async () => {
      await mountHelp({
        about: {
          ...about,
          homeLink: { href: "/", label: "About this project" },
          links,
        },
      });

      const drawn = aboutBlock().getAllByRole("link");
      expect(drawn.map((anchor) => anchor.textContent)).toEqual([
        "About this project",
        "Documentation",
        "Blog",
        "Read the source (opens in a new tab)",
      ]);
      expect(drawn[1]).toHaveAttribute("href", "https://docs.example.org/");
      expect(drawn[2]).toHaveAttribute("href", "/blog");
      expect(drawn[1]).not.toHaveAttribute("target");
      expect(drawn[2]).not.toHaveAttribute("target");
    });

    it("leaves the block as it was when there are none", async () => {
      await mountHelp({ about: { ...about, links: [] } });

      expect(
        aboutBlock()
          .getAllByRole("link")
          .map((anchor) => anchor.textContent),
      ).toEqual(["Read the source (opens in a new tab)"]);
    });

    it("draws real anchors that no tabindex takes out of the keyboard order", async () => {
      await mountHelp({ about: { ...about, links } });

      for (const name of ["Documentation", "Blog"]) {
        const anchor = aboutBlock().getByRole("link", { name });
        expect(anchor.tagName).toBe("A");
        expect(anchor.getAttribute("tabindex")).toBeNull();
      }
    });

    it.each([
      ["a javascript: address", "javascript:alert(1)"],
      ["an address on another site with no scheme", "//example.org/"],
      ["a backslash the browser reads as a second slash", "/\\example.org/x"],
      ["a relative address that is not a path", "docs"],
      ["an empty address", ""],
    ])(
      "leaves out a link with %s and keeps the others",
      async (_name, href) => {
        await mountHelp({
          about: { ...about, links: [{ href, label: "Bad" }, docs] },
        });

        expect(aboutBlock().queryByRole("link", { name: "Bad" })).toBeNull();
        expect(
          aboutBlock().getByRole("link", { name: "Documentation" }),
        ).toBeInTheDocument();
      },
    );
  });

  it("states the accessibility aim and holds no link or address of its own", async () => {
    await mountHelp();

    const region = screen.getByTestId("sheet-section-help");
    const text =
      "MapCairn aims for WCAG 2.2 AA. Every gesture also has a button or keyboard shortcut.";
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(region.querySelector("a")).toBeNull();
    expect(region.textContent).not.toMatch(/@/);
  });
});
