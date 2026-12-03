// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Leaf } from "./Leaf";
import type { LeafPart } from "./leafPart";

vi.mock("./usePrivateElements", () => ({
  useLoadedPrivateElements: () => ({ status: "loading" }),
}));

const configure = vi.fn();
const part: LeafPart<never, null> = { element: "segmented", configure };

describe("Leaf while the private elements load", () => {
  it("draws nothing and sets nothing until they have arrived", () => {
    const { container } = render(<Leaf part={part} props={null} />);

    expect(container).toBeEmptyDOMElement();
    expect(configure).not.toHaveBeenCalled();
  });
});
