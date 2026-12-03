// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { act, screen } from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { type HeldFrames, holdFrames } from "../../frameTestHarness";
import { definePrivateElements } from "../../lit/elements";
import { type MountedLeaf, mountLeaf } from "../../lit/mountLeaf";
import type { PrivateElementTags } from "../../lit/privateElements";
import { elementHost } from "./StatusMessage.css";
import type { StatusMessageElement } from "./StatusMessageElement";
import { statusMessagePart } from "./statusMessagePart";
import type { StatusMessageProps } from "./statusMessageProps";

let tags: PrivateElementTags;
let frames: HeldFrames;
const drawn: MountedLeaf<"status", StatusMessageProps>[] = [];

beforeAll(() => {
  tags = definePrivateElements();
});

beforeEach(() => {
  frames = holdFrames();
});

afterEach(() => {
  for (const message of drawn.splice(0)) {
    message.destroy();
  }
  frames.restore();
});

function draw(props: Partial<StatusMessageProps> = {}) {
  const message = mountLeaf(tags, statusMessagePart, {
    variant: "info",
    children: "Link copied",
    dismissLabel: "Dismiss",
    onDismiss: vi.fn(),
    ...props,
  });
  drawn.push(message);
  document.body.append(message.element);
  return message;
}

/** Lets the two frames pass that fill the message's live region. */
async function settled() {
  await act(async () => {
    frames.step();
    frames.step();
    await Promise.resolve();
  });
}

describe("statusMessagePart", () => {
  it("draws the message in a host that makes no box, with its test id and class", async () => {
    const message = draw({ "data-testid": "msg", className: "box" });
    await settled();

    expect(message.element.localName).toMatch(/^mapcairn-status-\d+$/);
    expect(message.element.className).toBe(elementHost);
    expect(screen.getByTestId("msg")).toHaveTextContent("Link copied");
    expect(screen.getByTestId("msg").classList.contains("box")).toBe(true);
  });

  it("names the dismiss button and calls back when it is pressed", async () => {
    const onDismiss = vi.fn();
    draw({ dismissLabel: "Maak toe", onDismiss });
    await settled();

    screen.getByRole("button", { name: "Maak toe" }).click();

    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("offers the action it is given, and follows a change of words", async () => {
    const onClick = vi.fn();
    const message = draw({ action: { label: "Undo", onClick } });
    await settled();
    screen.getByRole("button", { name: "Undo" }).click();
    expect(onClick).toHaveBeenCalledOnce();

    message.update({
      variant: "info",
      children: "Link copied again",
      dismissLabel: "Dismiss",
      onDismiss: vi.fn(),
    });
    await settled();

    expect(screen.getByText("Link copied again")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("gives focus to the stop it is given when it goes away with focus inside it", async () => {
    const focusFallback = vi.fn();
    const message = draw({ focusFallback });
    await settled();
    screen.getByRole("button", { name: "Dismiss" }).focus();

    message.destroy();
    await act(async () => {
      await Promise.resolve();
    });

    expect(focusFallback).toHaveBeenCalledOnce();
  });
});

describe("statusMessagePart.configure", () => {
  function configured(props: Partial<StatusMessageProps>) {
    const element = { autoDismissMs: 6000 } as StatusMessageElement;
    statusMessagePart.configure(element, {
      variant: "info",
      children: "Link copied",
      dismissLabel: "Dismiss",
      onDismiss: () => undefined,
      ...props,
    });
    return element;
  }

  it("hands the element the variant and the delay it is given", () => {
    const element = configured({ variant: "error", autoDismissMs: 1234 });

    expect(element.variant).toBe("error");
    expect(element.autoDismissMs).toBe(1234);
  });

  it("keeps the element's own delay when it is given none", () => {
    expect(configured({}).autoDismissMs).toBe(6000);
  });
});
