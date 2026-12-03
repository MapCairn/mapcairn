// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";

afterEach(destroyMounted);

/** Every id inside `element`. */
function idsIn(element: HTMLElement): readonly string[] {
  return [...element.querySelectorAll<HTMLElement>("[id]")].map(({ id }) => id);
}

/** The map prefixes (`mc…-`) that the ids inside `element` start with. */
function prefixesIn(element: HTMLElement): ReadonlySet<string> {
  return new Set(
    idsIn(element).flatMap((id) => /^mc[a-z0-9]+-/.exec(id) ?? []),
  );
}

describe("the ids of two maps on one page", () => {
  it("never match, and every aria reference stays inside its own map", async () => {
    const tools = harness();
    const first = container();
    const second = container();
    await drawn(
      mountOn(first, tools, { tools: ["map-options"], label: "One" }),
    );
    await drawn(
      mountOn(second, tools, { tools: ["map-options"], label: "Two" }),
    );
    (await button(first, "Map options")).click();
    (await button(second, "Map options")).click();

    const firstIds = idsIn(first);
    const secondIds = idsIn(second);

    expect(firstIds.length).toBeGreaterThan(0);
    expect(secondIds.length).toBeGreaterThan(0);
    expect(firstIds.filter((id) => secondIds.includes(id))).toEqual([]);
    for (const element of [first, second]) {
      const own = new Set(idsIn(element));
      const references = [
        ...element.querySelectorAll<HTMLElement>(
          "[aria-describedby],[aria-labelledby],[aria-controls]",
        ),
      ].flatMap((node) =>
        [
          node.getAttribute("aria-describedby"),
          node.getAttribute("aria-labelledby"),
          node.getAttribute("aria-controls"),
        ].flatMap((value) => (value ? value.split(" ") : [])),
      );
      expect(references.filter((id) => !own.has(id))).toEqual([]);
    }
  });

  it("each start with the prefix of their own map, whoever made the id", async () => {
    const tools = harness();
    const first = container();
    const second = container();
    await drawn(
      mountOn(first, tools, { tools: ["map-options"], label: "One" }),
    );
    await drawn(
      mountOn(second, tools, { tools: ["map-options"], label: "Two" }),
    );
    (await button(first, "Map options")).click();
    (await button(second, "Map options")).click();

    const firstPrefixes = prefixesIn(first);
    const secondPrefixes = prefixesIn(second);

    expect(firstPrefixes.size).toBe(1);
    expect(secondPrefixes.size).toBe(1);
    expect([...firstPrefixes][0]).not.toBe([...secondPrefixes][0]);
  });
});
