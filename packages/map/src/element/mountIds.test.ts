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

/** The prefix of a map, with the underscore React puts before its own ids. */
const PREFIXED = /^_?(mc[a-z0-9]+-)/;

/** An id React made with the root's `identifierPrefix`. */
const MADE_BY_REACT = /^_mc[a-z0-9]+-r_[a-z0-9]+_$/;

/** Every id inside `element`. */
function idsIn(element: HTMLElement): readonly string[] {
  return [...element.querySelectorAll<HTMLElement>("[id]")].map(({ id }) => id);
}

/** The map prefixes the ids inside `element` start with. An id with none counts as `""`. */
function prefixesIn(element: HTMLElement): ReadonlySet<string> {
  return new Set(idsIn(element).map((id) => PREFIXED.exec(id)?.[1] ?? ""));
}

/** Draws a map with its Map options sheet open, so the sheet's ids exist. */
async function drawWithSheet(label: string): Promise<HTMLElement> {
  const element = container();
  await drawn(mountOn(element, harness(), { tools: ["map-options"], label }));
  (await button(element, "Map options")).click();
  return element;
}

describe("the ids of two maps on one page", () => {
  it("never match, and every aria reference stays inside its own map", async () => {
    const first = await drawWithSheet("One");
    const second = await drawWithSheet("Two");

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
    const first = await drawWithSheet("One");
    const second = await drawWithSheet("Two");

    const firstPrefixes = prefixesIn(first);
    const secondPrefixes = prefixesIn(second);

    expect(firstPrefixes.size).toBe(1);
    expect(secondPrefixes.size).toBe(1);
    expect([...firstPrefixes][0]).not.toBe([...secondPrefixes][0]);
    expect(firstPrefixes.has("")).toBe(false);
    expect(secondPrefixes.has("")).toBe(false);
  });

  it("include ids that React made, with the prefix of their own map", async () => {
    const first = await drawWithSheet("One");
    const second = await drawWithSheet("Two");

    expect(idsIn(first).filter((id) => MADE_BY_REACT.test(id))).not.toEqual([]);
    expect(idsIn(second).filter((id) => MADE_BY_REACT.test(id))).not.toEqual(
      [],
    );
  });
});

describe("the ids of a map drawn again in the same element", () => {
  it("are new, so nothing the page kept from the first map points at the second", async () => {
    const element = container();
    const first = mountOn(element, harness(), {
      tools: ["map-options"],
      label: "One",
    });
    await drawn(first);
    await button(element, "Map options");
    const before = prefixesIn(element);
    first.destroy();

    await drawn(
      mountOn(element, harness(), { tools: ["map-options"], label: "One" }),
    );
    await button(element, "Map options");
    const after = prefixesIn(element);

    expect(before.size).toBe(1);
    expect(after.size).toBe(1);
    expect([...after][0]).not.toBe([...before][0]);
  });
});
