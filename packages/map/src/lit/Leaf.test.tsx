// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { act, render, screen } from "@testing-library/react";
import { createRef, useLayoutEffect, useRef } from "react";
import { beforeAll, describe, expect, expectTypeOf, it, vi } from "vitest";
import type { StatusMessageElement } from "../ui/StatusMessage/StatusMessageElement";
import { definePrivateElements } from "./elements";
import { Leaf } from "./Leaf";
import type { DefinitionState } from "./lazyDefinition";
import type { LeafElements, LeafPart } from "./leafPart";
import type { PrivateElementTags } from "./privateElements";

/** What the mocked hook says the private elements are doing. */
const loading = vi.hoisted(() => ({
  state: { status: "loading" } as DefinitionState<PrivateElementTags>,
}));

vi.mock("./usePrivateElements", () => ({
  useLoadedPrivateElements: () => loading.state,
}));

let tags: PrivateElementTags;

beforeAll(() => {
  tags = definePrivateElements();
});

/** What the part below sets its element from: the name of the dismiss button, which the element draws at once. */
interface Props {
  readonly label: string;
}

const configure = vi.fn((element: StatusMessageElement, { label }: Props) => {
  element.variant = "info";
  element.text = "Saved";
  element.dismissLabel = label;
  element.onDismiss = () => undefined;
});

const message: LeafPart<"status", Props> = {
  element: "status",
  className: "message-box",
  configure,
};

const arrive = () => {
  loading.state = { status: "ready", value: tags };
};
const dismiss = (label: string) => screen.getByRole("button", { name: label });

describe("Leaf", () => {
  it("draws nothing, and sets nothing, while the elements load, then the element once they arrive", () => {
    loading.state = { status: "loading" };
    configure.mockClear();
    const view = render(<Leaf part={message} props={{ label: "Close" }} />);
    expect(view.container).toBeEmptyDOMElement();
    expect(configure).not.toHaveBeenCalled();

    arrive();
    view.rerender(<Leaf part={message} props={{ label: "Close" }} />);

    expect(view.container.firstElementChild).toHaveClass("message-box");
    expect(dismiss("Close")).toBeVisible();
  });

  it("sets the element from the new props on the next commit", () => {
    arrive();
    const view = render(<Leaf part={message} props={{ label: "Close" }} />);

    view.rerender(<Leaf part={message} props={{ label: "Dismiss" }} />);

    expect(dismiss("Dismiss")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("has the element drawn before the parent's own layout effects run", () => {
    arrive();
    const seen: (string | null)[] = [];
    function Parent() {
      const box = useRef<HTMLDivElement>(null);
      useLayoutEffect(() => {
        seen.push(
          box.current?.querySelector("button")?.getAttribute("aria-label") ??
            null,
        );
      });
      return (
        <div ref={box}>
          <Leaf part={message} props={{ label: "Close" }} />
        </div>
      );
    }

    render(<Parent />);

    expect(seen[0]).toBe("Close");
  });

  it("hands its ref the element, and clears it when it goes", () => {
    arrive();
    const elementRef = createRef<StatusMessageElement>();
    const view = render(
      <Leaf
        part={message}
        props={{ label: "Close" }}
        elementRef={elementRef}
      />,
    );

    expect(elementRef.current).toBe(view.container.firstElementChild);
    view.unmount();
    expect(elementRef.current).toBeNull();
  });

  it("calls a callback ref with the element once it has drawn", () => {
    arrive();
    const drawn: (boolean | null)[] = [];
    const elementRef = (element: StatusMessageElement | null) => {
      drawn.push(
        element === null ? null : element.querySelector("button") !== null,
      );
    };

    render(
      <Leaf
        part={message}
        props={{ label: "Close" }}
        elementRef={elementRef}
      />,
    );

    expect(drawn.at(-1)).toBe(true);
  });

  it("draws a new element when it is drawn again after unmounting", () => {
    arrive();
    const first = render(<Leaf part={message} props={{ label: "Close" }} />);
    const before = first.container.firstElementChild;
    first.unmount();

    const second = render(<Leaf part={message} props={{ label: "Close" }} />);

    expect(second.container.firstElementChild).not.toBe(before);
    expect(dismiss("Close")).toBeVisible();
  });

  it("draws nothing again if the elements go back to loading", () => {
    arrive();
    const view = render(<Leaf part={message} props={{ label: "Close" }} />);
    loading.state = { status: "loading" };

    act(() =>
      view.rerender(<Leaf part={message} props={{ label: "Close" }} />),
    );

    expect(view.container).toBeEmptyDOMElement();
  });
});

describe("LeafPart", () => {
  it("gives configure the class of the element its key names", () => {
    expectTypeOf<
      Parameters<LeafPart<"status", null>["configure"]>[0]
    >().toEqualTypeOf<LeafElements["status"]>();
  });

  it("does not let a part set another element's properties", () => {
    const wrong: LeafPart<"status", null> = {
      // @ts-expect-error the part is typed as the status message's, so another element's key is refused
      element: "readout",
      configure() {},
    };
    expect(wrong.element).toBe("readout");
  });
});
