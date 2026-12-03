// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { StatusMessageElement } from "../ui/StatusMessage/StatusMessageElement";
import { definePrivateElements } from "./elements";
import type { LeafPart } from "./leafPart";
import { mountLeaf } from "./mountLeaf";
import type { PrivateElementTags } from "./privateElements";

let tags: PrivateElementTags;

beforeAll(() => {
  tags = definePrivateElements();
});

interface Props {
  readonly label: string;
}

const configure = vi.fn((element: StatusMessageElement, { label }: Props) => {
  element.variant = "info";
  element.text = "Saved";
  element.dismissLabel = label;
  element.onDismiss = () => undefined;
});

const part: LeafPart<"status", Props> = {
  element: "status",
  className: "message-box",
  configure,
};

describe("mountLeaf", () => {
  it("makes the part's element with its class, set from the props and drawn at once", () => {
    const leaf = mountLeaf(tags, part, { label: "Close" });

    expect(leaf.element.tagName.toLowerCase()).toBe(tags.status);
    expect(leaf.element).toHaveClass("message-box");
    expect(
      leaf.element.querySelector("button")?.getAttribute("aria-label"),
    ).toBe("Close");
  });

  it("sets the same element again from new props", () => {
    const leaf = mountLeaf(tags, part, { label: "Close" });
    const element = leaf.element;

    leaf.update({ label: "Dismiss" });

    expect(leaf.element).toBe(element);
    expect(element.querySelector("button")?.getAttribute("aria-label")).toBe(
      "Dismiss",
    );
  });

  it("takes its element out of the page when it is destroyed", () => {
    const leaf = mountLeaf(tags, part, { label: "Close" });
    document.body.append(leaf.element);

    leaf.destroy();

    expect(leaf.element.isConnected).toBe(false);
  });
});
