// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  matchPalette,
  type PaletteCommand,
  resolveText,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { PRODUCT_PATH, SOURCE_REPOSITORY_URL } from "../constants/siteConfig";
import { HOST_MESSAGES } from "../i18n/hostMessages";
import { PSEUDO_CATALOGUE, PSEUDO_TAG } from "../testing/pseudoLocale";
import { PRIVACY_HREF } from "./mapElementContent";
import { siteCommands } from "./siteCommands";

function commands() {
  const links = { goTo: vi.fn(), openTab: vi.fn() };
  return { links, list: siteCommands(links)() };
}

const byId = (list: readonly PaletteCommand[], id: string) =>
  list.find((command) => command.id === id) as PaletteCommand;

describe("the reference site's commands", () => {
  it("are the privacy policy, About and the source code, in one group", () => {
    const { list } = commands();

    expect(list.map((command) => command.id)).toEqual([
      "site.privacy",
      "site.about",
      "site.source",
    ]);
    expect(new Set(list.map((command) => command.group.id))).toEqual(
      new Set(["site"]),
    );
  });

  it("go to the privacy page and the product page in this tab, and to the source in a new one", async () => {
    const { links, list } = commands();

    await byId(list, "site.privacy").run();
    await byId(list, "site.about").run();
    await byId(list, "site.source").run();

    expect(links.goTo.mock.calls).toEqual([[PRIVACY_HREF], [PRODUCT_PATH]]);
    expect(links.openTab.mock.calls).toEqual([[SOURCE_REPOSITORY_URL]]);
  });

  it("have very short titles, and the source command says it opens GitHub, in English, and read from the host's own translations when it has them", () => {
    const { list } = commands();
    const english = createMessageCatalogue(
      "en-GB",
      EN_GB_CATALOGUE,
      EN_GB_CATALOGUE,
    );
    const hostKeys = [
      "host.about.heading",
      "host.credits.about",
      "palette.site.source",
      "palette.site.sourceDetail",
    ] as const;
    const pseudo = createMessageCatalogue(
      PSEUDO_TAG,
      PSEUDO_CATALOGUE,
      EN_GB_CATALOGUE,
      {
        definitionTexts: Object.fromEntries(
          hostKeys.map((key) => [key, `\u2039${HOST_MESSAGES[key]}\u203a`]),
        ),
      },
    );
    const titles = (messages: typeof english) =>
      list.map((command) => resolveText(messages, command.title));

    const details = (messages: typeof english) =>
      list.map((command) =>
        command.detail === undefined
          ? undefined
          : resolveText(messages, command.detail),
      );

    expect(titles(english)).toEqual([
      "Privacy policy",
      "About MapCairn",
      "Source code",
    ]);
    const pseudoTitles = titles(pseudo);
    expect(pseudoTitles).toHaveLength(3);
    titles(english).forEach((title, index) => {
      expect(pseudoTitles[index]).not.toBe(title);
    });
    expect(details(english)).toEqual([undefined, undefined, "Opens GitHub"]);
    expect(details(pseudo)?.[2]).not.toBe("Opens GitHub");
    expect(details(pseudo).slice(0, 2)).toEqual([undefined, undefined]);
    expect(resolveText(english, list[0]?.group.title ?? "")).toBe("About");
    expect(resolveText(pseudo, list[0]?.group.title ?? "")).not.toBe("About");
  });

  it("are found by the words a person types", () => {
    const { list } = commands();
    const english = createMessageCatalogue(
      "en-GB",
      EN_GB_CATALOGUE,
      EN_GB_CATALOGUE,
    );
    const found = (query: string) =>
      matchPalette(
        query,
        list.map((command) => ({
          id: command.id,
          title: resolveText(english, command.title),
          group: resolveText(english, command.group.title),
          keywords: [],
        })),
      ).map((match) => match.id);

    expect(found("privacy")).toEqual(["site.privacy"]);
    expect(found("source")).toEqual(["site.source"]);
    expect(found("about")[0]).toBe("site.about");
  });
});
