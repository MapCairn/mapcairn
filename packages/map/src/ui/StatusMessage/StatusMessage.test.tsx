// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import {
  act,
  fireEvent,
  render as renderBare,
  screen,
} from "@testing-library/react";
import {
  type ReactElement,
  Suspense,
  startTransition,
  use,
  useRef,
  useState,
} from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type HeldFrames, holdFrames } from "../../frameTestHarness";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider } from "../../services";
import { StatusMessage } from "./StatusMessage";
import { elementHost } from "./StatusMessage.css";
import { StatusMessageFocusProvider } from "./StatusMessageFocus";

function render(ui: ReactElement, services = createFakeServices()) {
  const view = renderBare(
    <ServicesProvider services={services}>{ui}</ServicesProvider>,
  );
  return {
    ...view,
    rerender: (next: ReactElement) =>
      view.rerender(
        <ServicesProvider services={services}>{next}</ServicesProvider>,
      ),
  };
}

let frames: HeldFrames;

/**
 * Lets the two frames pass that fill the message's live region. The elements
 * are loaded before each test, so no timer is needed and a fake clock does
 * not move.
 */
async function drawn(text: string) {
  await act(async () => {
    frames.step();
    frames.step();
    await Promise.resolve();
  });
  expect(screen.getByText(text)).toBeTruthy();
}

beforeEach(async () => {
  await privateElements.define();
  frames = holdFrames();
});

afterEach(() => {
  frames.restore();
});

const button = (name: string) => screen.getByRole("button", { name });

describe("StatusMessage", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("draws the private element, whose own box has no layout, and nothing until the elements have arrived", async () => {
    const state = vi
      .spyOn(privateElements, "state")
      .mockReturnValue({ status: "loading" });
    const { rerender } = render(
      <StatusMessage variant="info" onDismiss={vi.fn()} data-testid="msg">
        Link copied
      </StatusMessage>,
    );
    expect(screen.queryByTestId("msg")).toBeNull();

    state.mockRestore();
    rerender(
      <StatusMessage variant="info" onDismiss={vi.fn()} data-testid="msg">
        Link copied
      </StatusMessage>,
    );
    await drawn("Link copied");
    const host = screen.getByTestId("msg").parentElement;
    expect(host?.localName).toMatch(/^mapcairn-status-\d+$/);
    expect(host?.className).toBe(elementHost);
  });

  it("is a polite status for info and success, and an alert for errors", async () => {
    const { rerender } = render(
      <StatusMessage variant="info" onDismiss={vi.fn()}>
        Link copied
      </StatusMessage>,
    );
    await drawn("Link copied");
    expect(screen.getByRole("status").textContent).toBe("Link copied");
    rerender(
      <StatusMessage variant="error" onDismiss={vi.fn()}>
        Tiles failed to load
      </StatusMessage>,
    );
    await drawn("Tiles failed to load");
    expect(screen.getByRole("alert").textContent).toBe("Tiles failed to load");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("draws the action only when it is given, and runs it without dismissing", async () => {
    const onDismiss = vi.fn();
    const onClick = vi.fn();
    const { rerender } = render(
      <StatusMessage variant="error" onDismiss={onDismiss}>
        Failed
      </StatusMessage>,
    );
    await drawn("Failed");
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    rerender(
      <StatusMessage
        variant="error"
        onDismiss={onDismiss}
        action={{ label: "Retry", onClick }}
      >
        Failed
      </StatusMessage>,
    );
    fireEvent.click(button("Retry"));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.click(button("Dismiss"));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("puts its class and test id on the message's box", async () => {
    render(
      <StatusMessage
        variant="info"
        onDismiss={vi.fn()}
        className="extra"
        data-testid="msg"
      >
        Hello
      </StatusMessage>,
    );
    await drawn("Hello");
    expect(screen.getByTestId("msg").classList.contains("extra")).toBe(true);
    expect(screen.getByTestId("msg").hasAttribute("data-status-message")).toBe(
      true,
    );
  });

  it("accepts a translated dismiss label", async () => {
    render(
      <StatusMessage variant="info" onDismiss={vi.fn()} dismissLabel="Maak toe">
        Hallo
      </StatusMessage>,
    );
    await drawn("Hallo");
    expect(button("Maak toe")).toBeTruthy();
  });

  it("hands on how long it stays, never under 6 seconds", async () => {
    const quick = vi.fn();
    const slow = vi.fn();
    render(
      <>
        <StatusMessage variant="info" onDismiss={quick} autoDismissMs={1000}>
          Quick
        </StatusMessage>
        <StatusMessage variant="info" onDismiss={slow} autoDismissMs={10000}>
          Slow
        </StatusMessage>
      </>,
    );
    await drawn("Slow");
    act(() => vi.advanceTimersByTime(5999));
    expect(quick).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(quick).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(3999));
    expect(slow).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(slow).toHaveBeenCalledTimes(1);
  });

  it("calls the latest onDismiss and holds no timer once it unmounts", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender, unmount } = render(
      <StatusMessage variant="info" onDismiss={first}>
        Hello
      </StatusMessage>,
    );
    await drawn("Hello");
    rerender(
      <StatusMessage variant="info" onDismiss={second}>
        Hello
      </StatusMessage>,
    );
    act(() => vi.advanceTimersByTime(6000));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);

    rerender(
      <StatusMessage key="again" variant="info" onDismiss={first}>
        Other
      </StatusMessage>,
    );
    await drawn("Other");
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps the onDismiss that was committed when a render with another one is thrown away", async () => {
    const committed = vi.fn();
    const discarded = vi.fn();
    let propose: (next: () => void) => void = () => {};
    let abandon: () => void = () => {};

    function Harness() {
      const [onDismiss, setOnDismiss] = useState<() => void>(() => committed);
      const [abandoned, setAbandoned] = useState(false);
      propose = (next) => setOnDismiss(() => next);
      abandon = () => setAbandoned(true);
      return (
        <>
          <StatusMessage variant="info" onDismiss={onDismiss}>
            Hello
          </StatusMessage>
          <Suspender suspended={abandoned} />
        </>
      );
    }
    function Suspender({ suspended }: { suspended: boolean }) {
      if (suspended) {
        use(new Promise<never>(() => {}));
      }
      return null;
    }

    render(
      <Suspense fallback={null}>
        <Harness />
      </Suspense>,
    );
    await drawn("Hello");
    await act(async () => {
      startTransition(() => {
        propose(discarded);
        abandon();
      });
    });
    act(() => vi.advanceTimersByTime(6000));

    expect(discarded).not.toHaveBeenCalled();
    expect(committed).toHaveBeenCalledTimes(1);
  });
});

describe("StatusMessage message catalogue", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks for the dismiss name by key", async () => {
    const services = createFakeServices();
    render(
      <StatusMessage variant="error" onDismiss={vi.fn()}>
        Failed
      </StatusMessage>,
      services,
    );
    await drawn("Failed");
    expect(services.fakes.messages.calls).toContainEqual({
      key: "ui.dismiss",
      params: {},
    });
  });

  it("falls back to the SDK's English for its buttons without a services provider", async () => {
    renderBare(
      <StatusMessage variant="error" onDismiss={vi.fn()}>
        Failed
      </StatusMessage>,
    );
    await drawn("Failed");
    expect(button("Dismiss")).toBeTruthy();
  });
});

describe("StatusMessage focus when it goes away", () => {
  /** Shows the message until its Dismiss or its action is used, as a banner does. */
  function Host() {
    const [shown, setShown] = useState(true);
    const mapRef = useRef<HTMLButtonElement>(null);
    return (
      <StatusMessageFocusProvider fallback={() => mapRef.current?.focus()}>
        <button type="button">Before</button>
        <button type="button" ref={mapRef}>
          Map
        </button>
        {shown ? (
          <StatusMessage
            variant="error"
            onDismiss={() => setShown(false)}
            action={{ label: "Retry", onClick: () => setShown(false) }}
          >
            Failed
          </StatusMessage>
        ) : null}
      </StatusMessageFocusProvider>
    );
  }

  it("returns focus to the element focus came from after Dismiss or an action", async () => {
    const view = render(<Host />);
    await drawn("Failed");
    button("Before").focus();
    button("Dismiss").focus();
    fireEvent.click(button("Dismiss"));
    await Promise.resolve();
    expect(document.activeElement).toBe(button("Before"));

    view.unmount();
    render(<Host />);
    await drawn("Failed");
    button("Before").focus();
    button("Retry").focus();
    fireEvent.click(button("Retry"));
    await Promise.resolve();
    expect(document.activeElement).toBe(button("Before"));
  });

  it("falls back to the map when focus came from nowhere", async () => {
    render(<Host />);
    await drawn("Failed");
    button("Dismiss").focus();
    fireEvent.click(button("Dismiss"));
    await Promise.resolve();
    expect(document.activeElement).toBe(button("Map"));
  });

  it("leaves focus alone when it was not inside the message", async () => {
    render(<Host />);
    await drawn("Failed");
    button("Retry").focus();
    button("Before").focus();
    fireEvent.click(button("Dismiss"));
    await Promise.resolve();
    expect(document.activeElement).toBe(button("Before"));
  });
});

describe("StatusMessage focus target", () => {
  function Banner({ onDismiss }: { onDismiss: () => void }) {
    return (
      <StatusMessage variant="error" onDismiss={onDismiss}>
        Failed
      </StatusMessage>
    );
  }

  /** A message that unmounts on Dismiss, the way a banner does. */
  function Closing() {
    const [shown, setShown] = useState(true);
    return shown ? <Banner onDismiss={() => setShown(false)} /> : null;
  }

  it("ignores a data-map-host element when no target is supplied", async () => {
    render(
      <>
        <button type="button" data-map-host="">
          Map
        </button>
        <Closing />
      </>,
    );
    await drawn("Failed");
    button("Dismiss").focus();
    fireEvent.click(button("Dismiss"));
    await Promise.resolve();
    expect(document.activeElement).toBe(document.body);
  });

  it("goes to the nearest supplied target, and only to that one", async () => {
    const first = vi.fn();
    const second = vi.fn();
    render(
      <>
        <StatusMessageFocusProvider fallback={first}>
          <button type="button">One</button>
        </StatusMessageFocusProvider>
        <StatusMessageFocusProvider fallback={second}>
          <Closing />
        </StatusMessageFocusProvider>
      </>,
    );
    await drawn("Failed");
    button("Dismiss").focus();
    fireEvent.click(button("Dismiss"));
    await Promise.resolve();
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it("uses the latest target without re-subscribing", async () => {
    const early = vi.fn();
    const late = vi.fn();
    const tree = (fallback: () => void) => (
      <StatusMessageFocusProvider fallback={fallback}>
        <Closing />
      </StatusMessageFocusProvider>
    );
    const view = render(tree(early));
    await drawn("Failed");
    view.rerender(tree(late));
    button("Dismiss").focus();
    fireEvent.click(button("Dismiss"));
    await Promise.resolve();
    expect(late).toHaveBeenCalledTimes(1);
    expect(early).not.toHaveBeenCalled();
  });
});
