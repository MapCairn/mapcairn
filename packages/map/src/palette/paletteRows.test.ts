// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  type PaletteCommand,
  type PaletteGroup,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  activeIdAfter,
  pageActiveId,
  paletteGroupsOf,
  rowIdsOf,
  stepActiveId,
} from "./paletteRows";

const messages = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);

const TOOLS: PaletteGroup = { id: "tools", title: "Tools", order: 0 };
const STYLE: PaletteGroup = { id: "style", title: "Map style", order: 1 };

function command(
  id: string,
  title: string,
  extra: Partial<PaletteCommand> = {},
): PaletteCommand {
  return { id, title, group: TOOLS, run: () => undefined, ...extra };
}

describe("paletteGroupsOf", () => {
  it("lists every command under its group, in the order given, for an empty query", () => {
    const groups = paletteGroupsOf(
      [
        command("a", "Open Layers"),
        command("b", "Light", { group: STYLE }),
        command("c", "Open Settings"),
      ],
      messages,
      "",
    );
    expect(
      groups.map((group) => [group.title, group.rows.map((row) => row.id)]),
    ).toEqual([
      ["Tools", ["a", "c"]],
      ["Map style", ["b"]],
    ]);
  });

  it("filters and ranks by the query within a group, and drops a group left empty", () => {
    const groups = paletteGroupsOf(
      [
        command("base", "Base layer"),
        command("layers", "Layers"),
        command("light", "Light", { group: STYLE }),
      ],
      messages,
      "lay",
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]?.rows.map((row) => row.id)).toEqual(["layers", "base"]);
  });

  it("keeps two groups with the same title apart, each with its own rows", () => {
    const first: PaletteGroup = { id: "one", title: "Same", order: 0 };
    const second: PaletteGroup = { id: "two", title: "Same", order: 1 };
    const groups = paletteGroupsOf(
      [
        command("a", "Alpha", { group: first }),
        command("b", "Beta", { group: second }),
        command("c", "Gamma", { group: first }),
      ],
      messages,
      "",
    );
    expect(groups.map((group) => group.rows.map((row) => row.id))).toEqual([
      ["a", "c"],
      ["b"],
    ]);
  });

  it("words a message key in the language in use, and leaves a plain string as it is", () => {
    const [group] = paletteGroupsOf(
      [
        command("a", "palette.title", {
          group: { id: "g", title: "palette.input.label", order: 0 },
        }),
      ],
      messages,
      "",
    );
    expect(group?.title).toBe("Find a place or a command");
    expect(group?.rows[0]?.title).toBe("Commands");
  });

  it("carries a command's detail and the reason it cannot run", () => {
    const [group] = paletteGroupsOf(
      [
        command("a", "Locate me", {
          detail: "On",
          unavailableReason: () => "Location is not available here.",
        }),
        command("b", "Open Layers", { unavailableReason: () => undefined }),
      ],
      messages,
      "",
    );
    expect(group?.rows[0]).toMatchObject({
      detail: "On",
      reason: "Location is not available here.",
    });
    expect(group?.rows[1]?.reason).toBeUndefined();
  });

  it("matches the group's title and a keyword", () => {
    const groups = paletteGroupsOf(
      [
        command("a", "Open Layers", { keywords: ["stack"] }),
        command("b", "Light", { group: STYLE }),
      ],
      messages,
      "style",
    );
    expect(groups.flatMap((group) => group.rows.map((row) => row.id))).toEqual([
      "b",
    ]);
    expect(
      paletteGroupsOf(
        [command("a", "Open Layers", { keywords: ["stack"] })],
        messages,
        "stack",
      ),
    ).toHaveLength(1);
  });
});

describe("the active row", () => {
  const groups = paletteGroupsOf(
    [command("a", "Alpha"), command("b", "Beta"), command("c", "Gamma")],
    messages,
    "",
  );
  const ids = rowIdsOf(groups);

  it("lists the row ids in display order", () => {
    expect(ids).toEqual(["a", "b", "c"]);
  });

  it("starts at the first row, and nowhere when there are none", () => {
    expect(activeIdAfter(undefined, ids)).toBe("a");
    expect(activeIdAfter(undefined, [])).toBeUndefined();
  });

  it("stays on its row when the list changes around it, by id and not by place", () => {
    expect(activeIdAfter("b", ["z", "a", "b"])).toBe("b");
  });

  it("falls back to the first row when its row has gone", () => {
    expect(activeIdAfter("b", ["z", "a"])).toBe("z");
  });

  it("steps by one with the arrows, wrapping at the ends", () => {
    expect(stepActiveId("a", ids, 1)).toBe("b");
    expect(stepActiveId("c", ids, 1)).toBe("a");
    expect(stepActiveId("a", ids, -1)).toBe("c");
    expect(stepActiveId(undefined, ids, 1)).toBe("a");
    expect(stepActiveId(undefined, ids, -1)).toBe("c");
  });

  it("steps by a page without wrapping, stopping at the ends", () => {
    expect(pageActiveId("a", ids, 5)).toBe("c");
    expect(pageActiveId("c", ids, -5)).toBe("a");
    expect(pageActiveId("a", ids, 1)).toBe("b");
    expect(pageActiveId(undefined, ids, 2)).toBe("b");
    expect(pageActiveId(undefined, ids, -2)).toBe("b");
  });

  it("has nowhere to step with no rows", () => {
    expect(stepActiveId(undefined, [], 1)).toBeUndefined();
    expect(pageActiveId(undefined, [], 1)).toBeUndefined();
  });
});
