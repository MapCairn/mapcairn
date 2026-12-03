// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMessageCatalogue,
  type TourStep,
} from "@mapcairn/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  Fragment,
  type ReactNode,
  StrictMode,
  useCallback,
  useRef,
  useState,
} from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFocusTargets, type FocusTargets } from "../../chrome";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider, useMessages, usePreferences } from "../../services";
import {
  type Announce,
  LiveRegionProvider,
  LiveRegions,
  useAnnounce,
} from "../../ui/LiveRegion";
import { createLiveAnnouncer } from "../../ui/LiveRegion/liveAnnouncer";
import { TourCard, type TourCardProps, type TourCardTour } from "./TourCard";
import { elementHost } from "./TourCard.css";
import { layersOn, useControlledTour } from "./tourControllerHarness";

const STEPS: readonly TourStep[] = [
  {
    id: "layers",
    heading: "Turn on a layer",
    text: "Open Map options and turn on a layer.",
    advance: { kind: "layer-on" },
    target: "map-options",
    side: "end",
  },
  {
    id: "search",
    heading: "Find a place",
    text: "Type a place in Search.",
    advance: { kind: "surface", surface: "search" },
  },
];

const WELCOME = {
  heading: "New here?",
  text: "A short tour shows how.",
  announcement: "A short tour is available.",
};
const ENDING = { heading: "Tour finished", text: "Help can start it again." };

/** Reads what the mount reads and hands the card its catalogue, announcer and motion preference. */
function Wired(
  props: Omit<TourCardProps, "messages" | "announce" | "reducedMotion">,
) {
  return (
    <TourCard
      messages={useMessages()}
      announce={useAnnounce()}
      reducedMotion={usePreferences().reducedMotion}
      {...props}
    />
  );
}

let latestStart: () => void = () => {};

let setTourHidden: (hidden: boolean) => void = () => {};

/** Plays the chrome's part: tells the card whether its slot is hidden. */
function Harness({
  initiallyHidden,
  focus,
}: {
  initiallyHidden: boolean;
  focus: FocusTargets;
}) {
  const { controller, tour } = useControlledTour({ steps: STEPS, version: 2 });
  const [hidden, setHidden] = useState(initiallyHidden);
  setTourHidden = setHidden;
  const layers = useRef<string[]>([]);
  latestStart = controller.startTour;
  const register = useCallback(
    (button: HTMLButtonElement | null) => focus.register("map-options", button),
    [focus],
  );
  return (
    <>
      <button type="button" ref={register}>
        Map options
      </button>
      <button
        type="button"
        onClick={() => {
          layers.current.push(`layer-${layers.current.length}`);
          controller.layersChanged(layersOn(...layers.current));
        }}
      >
        Turn a layer on
      </button>
      <button type="button" onClick={controller.searchFocused}>
        Focus search
      </button>
      {tour.state.status === "off" ? null : (
        <Wired
          focus={focus}
          tour={tour}
          welcome={WELCOME}
          ending={ENDING}
          hidden={hidden}
        />
      )}
    </>
  );
}

/** Live regions that also tell `onAnnounce` each text, before the announcer's own throttle and de-duplication. */
function ListenedLiveRegions({
  onAnnounce,
  children,
}: {
  onAnnounce: (text: string) => void;
  children: ReactNode;
}) {
  const [live] = useState(createLiveAnnouncer);
  const announce = useCallback<Announce>(
    (message, options) => {
      onAnnounce(typeof message === "string" ? message : "");
      live.announce(typeof message === "string" ? message : "", options);
    },
    [live, onAnnounce],
  );
  return (
    <LiveRegions live={live} announce={announce}>
      {children}
    </LiveRegions>
  );
}

function renderTour(
  options: {
    offer?: boolean;
    persistent?: boolean;
    hidden?: boolean;
    strict?: boolean;
    /** Called with the text of every announcement made, as it is made. */
    onAnnounce?: (text: string) => void;
  } = {},
  services = createFakeServices(),
) {
  const focusMap = vi.fn();
  const focus = createFocusTargets(focusMap);
  if (options.offer === false) {
    // A visitor who answered this version is not offered the tour again.
    services.settings.set({ tourSeen: 2 });
  }
  const Mode = options.strict ? StrictMode : Fragment;
  const harness = (
    <Harness initiallyHidden={options.hidden ?? false} focus={focus} />
  );
  const view = render(
    <Mode>
      <ServicesProvider services={services}>
        {options.onAnnounce ? (
          <ListenedLiveRegions onAnnounce={options.onAnnounce}>
            {harness}
          </ListenedLiveRegions>
        ) : (
          <LiveRegionProvider messages={services.messages}>
            {harness}
          </LiveRegionProvider>
        )}
      </ServicesProvider>
    </Mode>,
  );
  return { ...view, services, focusMap, focus };
}

const polite = () => screen.getByTestId("live-region-polite").textContent;
const card = () => screen.queryByRole("region", { name: /./ });

describe("TourCard", () => {
  it("offers a welcome card named by its heading that takes no focus, and announces it once", async () => {
    renderTour();
    const welcome = screen.getByRole("region", { name: "New here?" });
    expect(welcome).toHaveTextContent("A short tour shows how.");
    expect(document.activeElement).toBe(document.body);
    await waitFor(() => expect(polite()).toBe("A short tour is available."));
  });

  it("under StrictMode, whose effects run, clean up and run again, announces the welcome once and rings the control once", async () => {
    const spoken = vi.fn();
    renderTour({ strict: true, onAnnounce: spoken });
    await waitFor(() => expect(polite()).toBe("A short tour is available."));
    const control = screen.getByRole("button", { name: "Map options" });
    const scroll = vi.fn();
    control.scrollIntoView = scroll;

    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));

    expect(spoken).toHaveBeenCalledExactlyOnceWith(
      "A short tour is available.",
    );
    expect(scroll).toHaveBeenCalledOnce();
    expect(control.getAttribute("data-tour-highlight")).toBe("true");
  });

  it("shows nothing when the tour is not offered", () => {
    renderTour({ offer: false });
    expect(card()).toBeNull();
  });

  it("takes the tour: stores the version, focuses the step heading and rings its control", async () => {
    const { services } = renderTour();
    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    expect(services.settings.get().tourSeen).toBe(2);
    const heading = screen.getByRole("heading", { name: "Turn on a layer" });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText("Step 1 of 2")).toBeInTheDocument();
    expect(
      screen
        .getByRole("button", { name: "Map options" })
        .getAttribute("data-tour-highlight"),
    ).toBe("true");
  });

  it("takes the ring off the control when the card goes in the middle of a step", () => {
    renderTour();
    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    const control = screen.getByRole("button", { name: "Map options" });
    expect(control.getAttribute("data-tour-highlight")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Skip tour" }));

    expect(card()).toBeNull();
    expect(control.hasAttribute("data-tour-highlight")).toBe(false);
  });

  it("advances when the person does the step, keeping their focus and announcing the next", async () => {
    renderTour();
    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    const layer = screen.getByRole("button", { name: "Turn a layer on" });
    layer.focus();
    fireEvent.click(layer);
    expect(
      screen.getByRole("heading", { name: "Find a place" }),
    ).toBeInTheDocument();
    expect(document.activeElement).toBe(layer);
    expect(
      screen
        .getByRole("button", { name: "Map options" })
        .hasAttribute("data-tour-highlight"),
    ).toBe(false);
    await waitFor(() =>
      expect(polite()).toBe(
        "Step 2 of 2, Find a place. Type a place in Search.",
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Focus search" }));
    expect(
      screen.getByRole("heading", { name: "Tour finished" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(polite()).toBe("Tour finished."));
  });

  it("goes through every step with Next and Finish, then closes, returning focus to the map", async () => {
    const { focusMap } = renderTour();
    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Find a place" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Finish" }));
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Tour finished" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(card()).toBeNull();
    expect(focusMap).toHaveBeenCalledTimes(1);
  });

  it("skips from the welcome card and stores the version, leaving focus alone when it was elsewhere", async () => {
    const { services, focusMap } = renderTour();
    act(() => {
      screen.getByRole("button", { name: "Skip" }).click();
    });
    expect(card()).toBeNull();
    expect(services.settings.get().tourSeen).toBe(2);
    expect(focusMap).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(polite()).toBe(
        "Tour skipped. Help, in Settings, can start it again.",
      ),
    );
  });

  it("asks the catalogue for the skip announcement, by key", async () => {
    const { services } = renderTour();
    act(() => {
      screen.getByRole("button", { name: "Skip" }).click();
    });
    await waitFor(() =>
      expect(services.fakes.messages.calls).toContainEqual({
        key: "announce.tourSkipped",
        params: {},
      }),
    );
  });

  it("skips on Escape inside the card, and prevents the default so nothing else closes", async () => {
    const { focusMap } = renderTour();
    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    const notPrevented = fireEvent.keyDown(document.activeElement as Element, {
      key: "Escape",
    });
    expect(notPrevented).toBe(false);
    expect(card()).toBeNull();
    expect(focusMap).toHaveBeenCalledTimes(1);
  });

  it("closes the ending card on Escape", async () => {
    renderTour();
    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Finish" }));
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    expect(card()).toBeNull();
  });

  it("closes the welcome card, and stores the version, when the person turns a layer on unprompted", async () => {
    const { services } = renderTour();
    fireEvent.click(screen.getByRole("button", { name: "Turn a layer on" }));
    expect(card()).toBeNull();
    expect(services.settings.get().tourSeen).toBe(2);
  });

  it("keeps a focus request waiting while its slot is hidden, and focuses the heading once it shows", () => {
    renderTour({ offer: false, hidden: true });
    act(() => latestStart());
    const heading = screen.getByRole("heading", { name: "Turn on a layer" });
    expect(document.activeElement).toBe(document.body);

    act(() => setTourHidden(false));
    expect(document.activeElement).toBe(heading);
  });

  it("asks once, and does not take focus back later, after it was shown again", () => {
    renderTour({ offer: false, hidden: true });
    act(() => latestStart());
    act(() => setTourHidden(false));
    screen.getByRole("button", { name: "Map options" }).focus();
    act(() => setTourHidden(true));
    act(() => setTourHidden(false));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Map options" }),
    );
  });

  it("sends focus to the map when its slot hides while focus is inside the card", () => {
    const { focusMap } = renderTour();
    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Turn on a layer" }),
    );
    act(() => setTourHidden(true));
    expect(focusMap).toHaveBeenCalledTimes(1);
  });

  it("leaves focus alone when its slot hides while focus is elsewhere", () => {
    const { focusMap } = renderTour();
    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    screen.getByRole("button", { name: "Map options" }).focus();
    act(() => setTourHidden(true));
    expect(focusMap).not.toHaveBeenCalled();
  });

  it("restarts at the first step and focuses it, even when it was never offered", () => {
    renderTour({ offer: false });
    act(() => latestStart());
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Turn on a layer" }),
    );
  });

  it("asks the catalogue by key for its buttons, progress and step announcement", async () => {
    const messages = new FakeMessageCatalogue({
      language: "af",
      overrides: {
        "tools.tour.take": "Neem die toer",
        "tools.tour.progress": "Stap {step} van {total}",
        "tools.tour.stepAnnouncement": "{progress}, {heading}. {text}",
      },
    });
    renderTour({}, createFakeServices({ messages }));
    fireEvent.click(screen.getByRole("button", { name: "Neem die toer" }));
    expect(screen.getByText("Stap 1 van 2")).toBeInTheDocument();
    expect(messages.calls).toContainEqual({
      key: "tools.tour.progress",
      params: { step: 1, total: 2 },
    });
    fireEvent.click(screen.getByRole("button", { name: "Turn a layer on" }));
    await waitFor(() =>
      expect(polite()).toBe(
        "Stap 2 van 2, Find a place. Type a place in Search.",
      ),
    );
    expect(messages.calls).toContainEqual({
      key: "tools.tour.stepAnnouncement",
      params: {
        progress: "Stap 2 van 2",
        heading: "Find a place",
        text: "Type a place in Search.",
      },
    });
    expect(messages.calls).toContainEqual({
      key: "tools.tour.progress",
      params: { step: 2, total: 2 },
    });
  });
});

describe("TourCard element", () => {
  it("draws the private element, whose own box has no layout, around the region", () => {
    renderTour();

    const region = screen.getByRole("region", { name: "New here?" });
    const host = region.parentElement as HTMLElement & { content?: unknown };
    expect(host.localName).toMatch(/^mapcairn-tour-\d+$/);
    expect(host.className).toBe(elementHost);
    expect(region).toHaveAttribute("data-testid", "tour-card");
  });

  it("draws nothing until the private elements have arrived, then draws", () => {
    const state = vi
      .spyOn(privateElements, "state")
      .mockReturnValue({ status: "loading" });
    const view = renderTour();

    expect(card()).toBeNull();

    state.mockRestore();
    view.rerender(
      <ServicesProvider services={view.services}>
        <LiveRegionProvider messages={view.services.messages}>
          <Harness initiallyHidden={false} focus={view.focus} />
        </LiveRegionProvider>
      </ServicesProvider>,
    );
    expect(screen.getByRole("region", { name: "New here?" })).toBeTruthy();
  });

  it("hands the element the same words again when nothing they depend on changed", () => {
    const view = renderTour();
    const host = screen.getByRole("region").parentElement as HTMLElement & {
      content: unknown;
    };
    const before = host.content;

    view.rerender(
      <ServicesProvider services={view.services}>
        <LiveRegionProvider messages={view.services.messages}>
          <Harness initiallyHidden={false} focus={view.focus} />
        </LiveRegionProvider>
      </ServicesProvider>,
    );

    expect(host.content).toBe(before);
  });

  it("skips when Escape is pressed on the welcome card's button, leaving focus alone", () => {
    const { services, focusMap } = renderTour();
    const notPrevented = fireEvent.keyDown(
      screen.getByRole("button", { name: "Take the tour" }),
      { key: "Escape" },
    );
    expect(notPrevented).toBe(false);
    expect(card()).toBeNull();
    expect(services.settings.get().tourSeen).toBe(2);
    expect(focusMap).not.toHaveBeenCalled();
  });

  it("goes back to the map when the card is closed from the button that has focus", () => {
    const { focusMap } = renderTour();
    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    const skip = screen.getByRole("button", { name: "Skip tour" });
    skip.focus();
    fireEvent.click(skip);
    expect(card()).toBeNull();
    expect(focusMap).toHaveBeenCalledTimes(1);
  });

  it("closes the ending with Close, which says nothing about a skipped tour", async () => {
    const { services } = renderTour();
    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Finish" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(card()).toBeNull();
    expect(services.fakes.messages.calls).not.toContainEqual({
      key: "announce.tourSkipped",
      params: {},
    });
  });

  it("leaves focus alone when its slot hides and there is no card to hold it", () => {
    const { focusMap } = renderTour({ offer: false, hidden: false });
    act(() => setTourHidden(true));
    expect(card()).toBeNull();
    expect(focusMap).not.toHaveBeenCalled();
  });

  it("holds a request for focus while the card is not drawn yet, and takes none", () => {
    const state = vi
      .spyOn(privateElements, "state")
      .mockReturnValue({ status: "loading" });
    renderTour({ offer: false });
    act(() => latestStart());
    expect(card()).toBeNull();
    expect(document.activeElement).toBe(document.body);
    state.mockRestore();
  });

  describe("scrolling a step's control into view", () => {
    const original = HTMLElement.prototype.scrollIntoView;
    afterEach(() => {
      HTMLElement.prototype.scrollIntoView = original;
    });

    it("scrolls smoothly by default", () => {
      const scrolled = vi.fn();
      HTMLElement.prototype.scrollIntoView = scrolled;
      renderTour();
      fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
      expect(scrolled).toHaveBeenCalledExactlyOnceWith({
        block: "nearest",
        behavior: "smooth",
      });
      expect(scrolled.mock.contexts[0]).toBe(
        screen.getByRole("button", { name: "Map options" }),
      );
    });

    it("jumps when the person asks for less motion", () => {
      const scrolled = vi.fn();
      HTMLElement.prototype.scrollIntoView = scrolled;
      const services = createFakeServices();
      services.fakes.preferences.set({ reducedMotion: true });
      renderTour({}, services);
      fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
      expect(scrolled).toHaveBeenCalledExactlyOnceWith({
        block: "nearest",
        behavior: "auto",
      });
    });
  });

  describe("with only the properties it is given", () => {
    const tourAt = (state: TourCardTour["state"]): TourCardTour => ({
      state,
      step: state.status === "running" ? (STEPS[0] as TourStep) : null,
      focusRequest: 0,
      start: vi.fn(),
      next: vi.fn(),
      skip: vi.fn(),
      close: vi.fn(),
    });
    const keyedWelcome = {
      ...WELCOME,
      heading: "app.tour.welcome.heading",
      announcement: "app.tour.welcome.announcement",
    };
    const messages = new FakeMessageCatalogue({
      overrides: {
        "app.tour.welcome.heading": "Nuut hier?",
        "app.tour.welcome.announcement": "Daar is 'n toer.",
      },
    });

    it("words the card and announces the welcome with the catalogue and announcer it is given", async () => {
      const announce = vi.fn();
      render(
        <TourCard
          messages={messages}
          announce={announce}
          reducedMotion={false}
          focus={createFocusTargets(vi.fn())}
          tour={tourAt({ status: "welcome", step: 0 })}
          welcome={keyedWelcome}
          ending={ENDING}
          hidden={false}
        />,
      );

      expect(
        await screen.findByRole("region", { name: "Nuut hier?" }),
      ).toBeTruthy();
      expect(announce).toHaveBeenCalledExactlyOnceWith("Daar is 'n toer.");
    });

    it("jumps to a step's control when told the person wants less motion", async () => {
      const scrolled = vi.fn();
      HTMLElement.prototype.scrollIntoView = scrolled;
      const focus = createFocusTargets(vi.fn());
      const control = document.body.appendChild(
        document.createElement("button"),
      );
      focus.register("map-options", control);
      render(
        <TourCard
          messages={messages}
          announce={vi.fn()}
          reducedMotion
          focus={focus}
          tour={tourAt({ status: "running", step: 0, steps: 2 })}
          welcome={keyedWelcome}
          ending={ENDING}
          hidden={false}
        />,
      );

      await screen.findByRole("heading", { name: "Turn on a layer" });
      expect(scrolled).toHaveBeenCalledExactlyOnceWith({
        block: "nearest",
        behavior: "auto",
      });
      control.remove();
    });
  });

  it("keeps the heading node, with focus on it, from one step to the next", () => {
    renderTour();
    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    const heading = screen.getByRole("heading", { name: "Turn on a layer" });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByRole("heading", { name: "Find a place" })).toBe(heading);
    expect(document.activeElement).toBe(heading);
  });
});

describe("TourCard keyed words", () => {
  const KEYED_STEPS: readonly TourStep[] = [
    {
      id: "search",
      heading: "app.tour.search.heading",
      text: "app.tour.search.text",
      advance: { kind: "surface", surface: "search" },
    },
    {
      id: "plain",
      heading: "A plain heading",
      text: "A plain text.",
      advance: { kind: "layer-on" },
    },
  ];

  const focus = createFocusTargets(vi.fn());
  function KeyedHarness() {
    const { controller, tour } = useControlledTour({
      steps: KEYED_STEPS,
      version: 3,
    });
    return (
      <>
        <button type="button" onClick={controller.searchFocused}>
          Focus search
        </button>
        <Wired
          focus={focus}
          tour={tour}
          welcome={{
            heading: "app.tour.welcome.heading",
            text: "app.tour.welcome.text",
            announcement: "app.tour.welcome.announcement",
          }}
          ending={{
            heading: "app.tour.ending.heading",
            text: "Plain ending text.",
          }}
          hidden={false}
        />
      </>
    );
  }

  it("looks the welcome, the steps, their announcement and the ending up by key, and shows plain words as written", async () => {
    const messages = new FakeMessageCatalogue({
      overrides: {
        "app.tour.welcome.heading": "Nuut hier?",
        "app.tour.welcome.text": "Die toer wys hoe.",
        "app.tour.welcome.announcement": "Daar is 'n toer.",
        "app.tour.search.heading": "Vind 'n plek",
        "app.tour.search.text": "Tik in Soek.",
        "app.tour.ending.heading": "Toer klaar",
      },
    });
    render(
      <ServicesProvider services={createFakeServices({ messages })}>
        <LiveRegionProvider messages={messages}>
          <KeyedHarness />
        </LiveRegionProvider>
      </ServicesProvider>,
    );
    expect(
      screen.getByRole("region", { name: "Nuut hier?" }),
    ).toHaveTextContent("Die toer wys hoe.");
    await waitFor(() => expect(polite()).toBe("Daar is 'n toer."));
    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    expect(
      screen.getByRole("heading", { name: "Vind 'n plek" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Tik in Soek.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(
      screen.getByRole("heading", { name: "A plain heading" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Finish" }));
    expect(
      screen.getByRole("heading", { name: "Toer klaar" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Plain ending text.")).toBeInTheDocument();
  });

  it("announces the next keyed step in the language when a step is done", async () => {
    const messages = new FakeMessageCatalogue({
      overrides: {
        "app.tour.search.heading": "Vind 'n plek",
        "app.tour.search.text": "Tik in Soek.",
      },
    });
    function Reverse() {
      const { controller } = useControlledTour({
        steps: [KEYED_STEPS[1] as TourStep, KEYED_STEPS[0] as TourStep],
        version: 3,
      });
      return (
        <>
          <button
            type="button"
            onClick={() => controller.layersChanged(layersOn("layer"))}
          >
            Turn a layer on
          </button>
          <button type="button" onClick={controller.startTour}>
            Start
          </button>
        </>
      );
    }
    render(
      <ServicesProvider services={createFakeServices({ messages })}>
        <LiveRegionProvider messages={messages}>
          <Reverse />
        </LiveRegionProvider>
      </ServicesProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    fireEvent.click(screen.getByRole("button", { name: "Turn a layer on" }));
    await waitFor(() =>
      expect(polite()).toBe("Step 2 of 2, Vind 'n plek. Tik in Soek."),
    );
  });
});
