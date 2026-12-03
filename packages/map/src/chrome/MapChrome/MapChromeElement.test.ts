// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  DEFAULT_FAKE_VIEW,
  FakeMessageCatalogue,
  type TourState,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { definePrivateElements } from "../../lit/elements";
import { mountLeaf } from "../../lit/mountLeaf";
import { endStackContent } from "../EndStack";
import { createFocusTargets } from "../focusTargets";
import { type ChromePartProps, chromePart } from "./chromePart";
import type { ChromeSession, ChromeState } from "./chromeSession";
import { createChromeSession } from "./chromeSession";
import { background } from "./MapChrome.css";

const tags = definePrivateElements();
const messages = new FakeMessageCatalogue();
const START: ChromeState = createChromeSession().getState();

/** What a session was told, in order, and the state it was last told was drawn. */
interface Recording extends ChromeSession {
  readonly calls: string[];
  readonly drawnWith: ChromeState[];
  readonly slots: Map<string, HTMLElement | null>;
}

function recordingSession(): Recording {
  const calls: string[] = [];
  const drawnWith: ChromeState[] = [];
  const slots = new Map<string, HTMLElement | null>();
  return {
    calls,
    drawnWith,
    slots,
    getState: () => START,
    subscribe: () => () => {},
    attach: () => {
      calls.push("attach");
      return () => {
        calls.push("detach");
      };
    },
    slotRef: (name) => (element) => {
      calls.push(`slot ${name} ${element ? "set" : "null"}`);
      slots.set(name, element);
    },
    update: () => {
      calls.push("update");
    },
    drawn: (state) => {
      calls.push("drawn");
      drawnWith.push(state);
    },
    setModal: (modal) => {
      calls.push(`modal ${modal}`);
    },
    publishSheetTop: () => {},
    publishSheetDetent: () => {},
    publishPanelEdge: () => {},
  };
}

const focus = createFocusTargets(() => {});

const endStack: NonNullable<ChromePartProps["endStack"]> = {
  focus,
  content: endStackContent(messages, "Map controls"),
  zoomButtons: true,
  finePointer: true,
  availableHeight: 600,
  bearing: 0,
  onResetBearing: () => {},
  mapOptionsControls: "sheet",
  onMapOptions: () => {},
  canZoomIn: true,
  canZoomOut: true,
  onZoomIn: () => {},
  onZoomOut: () => {},
};

const readout: NonNullable<ChromePartProps["bottomStart"]> = {
  messages,
  landmarkName: "Scale",
  adapter: null,
  view: DEFAULT_FAKE_VIEW,
  hostElement: null,
  reducedMotion: false,
  units: "metric",
  latlng: null,
  showZoom: true,
};

const banner = (key: string, text = key) =>
  ({
    kind: "banner",
    banner: {
      key,
      props: {
        variant: "info",
        children: text,
        dismissLabel: "Dismiss",
        onDismiss: () => {},
      },
    },
  }) as const;

function props(overrides: Partial<ChromePartProps> = {}): ChromePartProps {
  return {
    session: recordingSession(),
    state: START,
    modal: false,
    mainLandmark: true,
    tourSide: "start",
    ...overrides,
  };
}

const mounted: Array<{ destroy: () => void }> = [];

function mount(given: ChromePartProps) {
  const leaf = mountLeaf(tags, chromePart, given);
  document.body.append(leaf.element);
  mounted.push(leaf);
  return leaf;
}

afterEach(() => {
  for (const leaf of mounted.splice(0)) {
    leaf.destroy();
  }
});

const root = (element: HTMLElement) =>
  element.querySelector<HTMLElement>("[data-chrome-root]");
const slotNames = (element: HTMLElement) =>
  [...(root(element)?.children ?? [])].map(
    (child) => child.getAttribute("data-chrome") ?? child.tagName.toLowerCase(),
  );
const slot = (element: HTMLElement, name: string) =>
  root(element)?.querySelector<HTMLElement>(`:scope > [data-chrome="${name}"]`);

describe("the chrome element's box and root", () => {
  it("is a host with no layout box of its own, around one root that carries what the state says", () => {
    const { element } = mount(
      props({ state: { ...START, layout: "panel", hideBottom: true } }),
    );

    expect(element.className).toBe(chromePart.className);
    expect(element.shadowRoot).toBeNull();
    expect(element.children).toHaveLength(1);
    const chrome = root(element);
    expect(chrome?.getAttribute("data-testid")).toBe("map-chrome");
    expect(chrome?.getAttribute("data-layout")).toBe("panel");
    expect(chrome?.getAttribute("data-hide-bottom")).toBe("true");
    expect(chrome?.hasAttribute("style")).toBe(false);
  });

  it("draws the map's box as a main landmark, or as a plain element, as the mount chose", () => {
    const landmark = mount(props({ mainLandmark: true }));
    const plain = mount(props({ mainLandmark: false }));

    expect(landmark.element.querySelector(`main.${background}`)).not.toBeNull();
    expect(plain.element.querySelector("main")).toBeNull();
    expect(plain.element.querySelector(`div.${background}`)).not.toBeNull();
  });

  it("reads the landmark choice once, so a later change cannot take the box the map was drawn into", () => {
    const leaf = mount(props({ mainLandmark: true }));
    const box = leaf.element.querySelector("main");
    box?.append(document.createElement("canvas"));

    leaf.update(props({ mainLandmark: false }));

    expect(leaf.element.querySelector("main")).toBe(box);
    expect(box?.querySelector("canvas")).not.toBeNull();
  });

  it("gives the page its box, and leaves what the page put in it alone as it draws again", () => {
    const leaf = mount(props());
    const box = leaf.element.backgroundBox;
    expect(box).toBe(leaf.element.querySelector(`.${background}`));
    box?.append(document.createElement("canvas"));

    leaf.update(props({ modal: true }));

    expect(leaf.element.backgroundBox).toBe(box);
    expect(box?.querySelector("canvas")).not.toBeNull();
  });
});

describe("the slots", () => {
  it("draws only the slots that have something, in reading order, with the map's box between the sheet and the key", () => {
    const { element } = mount(
      props({
        endStack,
        bottomStart: readout,
        bottomCentre: [banner("tile")],
      }),
    );

    expect(slotNames(element)).toEqual([
      "end-stack",
      "main",
      "bottom-start",
      "bottom-centre",
    ]);
  });

  it("draws each slot's part as its own element, drawn at once", () => {
    const { element } = mount(
      props({ endStack, bottomCentre: [banner("tile", "Tiles failed")] }),
    );

    expect(
      slot(element, "end-stack")?.querySelector(tags.endStack),
    ).not.toBeNull();
    expect(element.querySelector(`${tags.endStack} button`)).not.toBeNull();
    expect(
      slot(element, "bottom-centre")?.querySelector(tags.status),
    ).not.toBeNull();
  });

  it("makes every part's box the class its part names", () => {
    const { element } = mount(props({ endStack }));

    expect(element.querySelector(tags.endStack)?.className).not.toBe("");
  });

  it("registers the end stack's buttons as focus targets once it has drawn, and lets them go when it goes", () => {
    const register = vi.spyOn(focus, "register");
    const leaf = mount(props({ endStack }));
    expect(focus.element("map-options")).not.toBeNull();
    expect(register).toHaveBeenCalledWith(
      "map-options",
      expect.any(HTMLElement),
    );
    register.mockClear();

    leaf.update(props());

    expect(register).toHaveBeenCalledWith("map-options", null);
  });

  it("keeps a part's element for as long as its key stays, and starts a different banner afresh", () => {
    const leaf = mount(props({ bottomCentre: [banner("tile")] }));
    const first = slot(leaf.element, "bottom-centre")?.firstElementChild;

    leaf.update(props({ bottomCentre: [banner("tile", "Again")] }));
    expect(slot(leaf.element, "bottom-centre")?.firstElementChild).toBe(first);

    leaf.update(props({ bottomCentre: [banner("basemap")] }));
    expect(slot(leaf.element, "bottom-centre")?.firstElementChild).not.toBe(
      first,
    );
  });
});

describe("inert", () => {
  it("makes every slot but the sheet inert while the sheet is modal", () => {
    const { element } = mount(
      props({ modal: true, endStack, bottomStart: readout }),
    );

    expect(slot(element, "end-stack")?.hasAttribute("inert")).toBe(true);
    expect(slot(element, "bottom-start")?.hasAttribute("inert")).toBe(true);
    expect(element.querySelector(`.${background}`)?.hasAttribute("inert")).toBe(
      true,
    );
  });

  it("leaves everything operable while the sheet is not modal", () => {
    const { element } = mount(props({ endStack }));

    expect(slot(element, "end-stack")?.hasAttribute("inert")).toBe(false);
  });
});

describe("what the element tells the session", () => {
  it("hands over each slot, then attaches, then measures, then says what it drew, then says whether it is modal", () => {
    const session = recordingSession();
    mount(props({ session, endStack, bottomStart: readout, modal: true }));

    expect(session.calls).toEqual([
      "slot end-stack set",
      "slot bottom-start set",
      "attach",
      "update",
      "drawn",
      "modal true",
    ]);
  });

  it("says it drew the state it drew, not a later one", () => {
    const session = recordingSession();
    const leaf = mount(props({ session }));
    const next = { ...START, width: 400 };

    leaf.update(props({ session, state: next }));

    expect(session.drawnWith).toEqual([START, next]);
    expect(
      leaf.element
        .querySelector("[data-chrome-root]")
        ?.getAttribute("data-layout"),
    ).toBe(next.layout);
  });

  it("measures again for a new layout, and not for the same one", () => {
    const session = recordingSession();
    const leaf = mount(props({ session }));
    session.calls.length = 0;

    leaf.update(props({ session }));
    expect(session.calls).not.toContain("update");

    leaf.update(props({ session, state: { ...START, layout: "panel" } }));
    expect(session.calls).toContain("update");
  });

  it("says a change of modality once, and nothing for the same one", () => {
    const session = recordingSession();
    const leaf = mount(props({ session }));
    session.calls.length = 0;

    leaf.update(props({ session }));
    leaf.update(props({ session, modal: true }));

    expect(session.calls.filter((call) => call.startsWith("modal"))).toEqual([
      "modal true",
    ]);
  });

  it("hands a slot over once, measures when one comes or goes, and says it is gone once", () => {
    const session = recordingSession();
    const leaf = mount(props({ session, endStack }));
    session.calls.length = 0;

    leaf.update(props({ session, endStack: { ...endStack } }));
    expect(session.calls.filter((call) => call.startsWith("slot"))).toEqual([]);

    leaf.update(props({ session }));
    expect(session.calls.filter((call) => call.startsWith("slot"))).toEqual([
      "slot end-stack null",
    ]);
    expect(session.calls).toContain("update");

    leaf.update(props({ session }));
    expect(
      session.calls.filter((call) => call.startsWith("slot")),
    ).toHaveLength(1);
  });

  it("lets the session go when it leaves the page, and attaches again when it comes back", () => {
    const session = recordingSession();
    const leaf = mount(props({ session }));
    session.calls.length = 0;

    leaf.element.remove();
    expect(session.calls).toEqual(["detach"]);

    document.body.append(leaf.element);
    leaf.element.flush();
    expect(session.calls).toEqual(["detach", "attach", "update", "drawn"]);
  });
});

describe("the tour card", () => {
  const welcome: TourState = { status: "welcome", step: 0 } as TourState;
  const tourProps = (hidden: boolean, restore = vi.fn()) => ({
    messages,
    announce: vi.fn(),
    reducedMotion: false,
    focus: { ...focus, restore },
    tour: {
      state: welcome,
      step: null,
      focusRequest: 0,
      start: () => {},
      next: () => {},
      skip: () => {},
      close: () => {},
    },
    welcome: {
      heading: "New here?",
      text: "A short tour shows how.",
      announcement: "A short tour is available.",
    },
    ending: { heading: "Finished", text: "Help can start it again." },
    hidden,
  });

  it("draws the card in its own slot, on the side the tour names", () => {
    const { element } = mount(
      props({ tour: tourProps(false), tourSide: "end" }),
    );

    const card = slot(element, "tour");
    expect(card?.getAttribute("data-side")).toBe("end");
    expect(card?.textContent).toContain("New here?");
  });

  it("gives focus up before the card's slot is made inert, while focus is still inside it", () => {
    const leaf = mount(props({ tour: tourProps(false) }));
    const heading = leaf.element.querySelector<HTMLElement>("h2, h3");
    heading?.setAttribute("tabindex", "-1");
    heading?.focus();
    let inertWhenAsked: boolean | null = null;
    const restore = vi.fn(() => {
      inertWhenAsked =
        slot(leaf.element, "tour")?.hasAttribute("inert") ?? null;
    });

    leaf.update(
      props({
        tour: tourProps(true, restore),
        state: { ...START, tourHidden: true },
      }),
    );

    expect(restore).toHaveBeenCalledExactlyOnceWith(null);
    expect(inertWhenAsked).toBe(false);
    expect(slot(leaf.element, "tour")?.hasAttribute("inert")).toBe(true);
  });

  it("speaks the welcome once however often the chrome draws again", () => {
    const announce = vi.fn();
    const given = { ...tourProps(false), announce };
    const leaf = mount(props({ tour: given }));

    leaf.update(props({ tour: given }));
    leaf.update(props({ tour: { ...given } }));

    expect(announce).toHaveBeenCalledExactlyOnceWith(
      "A short tour is available.",
    );
  });
});

describe("the sheet's pin card", () => {
  it("has nothing to focus while there is no sheet", () => {
    const { element } = mount(props());

    expect(() => element.focusPinCard()).not.toThrow();
  });
});

describe("two copies of the package", () => {
  it("draw each chrome's parts as the elements of its own copy", async () => {
    vi.resetModules();
    const second = (await import("../../lit/elements")).definePrivateElements();
    expect(second.chrome).not.toBe(tags.chrome);

    const { mountLeaf: mountSecond } = await import("../../lit/mountLeaf");
    const { chromePart: partSecond } = await import("./chromePart");
    const other = mountSecond(second, partSecond, props({ endStack }));
    document.body.append(other.element);
    mounted.push(other);
    const first = mount(props({ endStack }));

    expect(first.element.querySelectorAll(tags.endStack)).toHaveLength(1);
    expect(first.element.querySelectorAll(second.endStack)).toHaveLength(0);
    expect(other.element.querySelectorAll(second.endStack)).toHaveLength(1);
    expect(other.element.querySelectorAll(tags.endStack)).toHaveLength(0);
  });
});
