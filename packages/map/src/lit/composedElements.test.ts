// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { ComposedElements } from "./composedElements";
import { defineUnderFreeName, PrivateElement } from "./PrivateElement";

class Child extends PrivateElement {}

const tag = defineUnderFreeName("composed-test", Child);
const name = () => tag;

describe("ComposedElements", () => {
  it("makes an element once for a key and gives the same node while it is drawn", () => {
    const composed = new ComposedElements();
    composed.begin();
    const first = composed.take("a", name);
    const other = composed.take("b", name);
    composed.end();

    composed.begin();
    expect(composed.take("a", name)).toBe(first);
    expect(first.localName).toBe(tag);
    expect(other).not.toBe(first);
  });

  it("lets go of an element a render did not draw, so it comes back afresh", () => {
    const composed = new ComposedElements();
    composed.begin();
    const first = composed.take("a", name);
    composed.end();
    composed.begin();
    composed.end();
    composed.begin();

    expect(composed.take("a", name)).not.toBe(first);
  });

  it("gives a drawn element by its key, and nothing for one not drawn", () => {
    const composed = new ComposedElements();
    composed.begin();
    const first = composed.take("a", name);
    composed.end();

    expect(composed.get("a")).toBe(first);
    expect(composed.get("b")).toBeUndefined();
  });

  it("waits for the elements on the page, and not for one that never joined it", async () => {
    const composed = new ComposedElements();
    composed.begin();
    const joined = composed.take<Child>("a", name);
    composed.take("b", name);
    composed.end();
    document.body.append(joined);

    await composed.settled();

    expect(joined.isUpdatePending).toBe(false);
    joined.remove();
  });
});
