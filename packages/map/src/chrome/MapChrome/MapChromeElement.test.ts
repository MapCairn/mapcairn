// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { TourState, TourStep } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { definePrivateElements } from "../../lit/elements";
import { mountLeaf } from "../../lit/mountLeaf";
import type { DrawToolbarElement } from "../../tools/DrawToolbar/DrawToolbarElement";
import type { SearchPillElement } from "../../tools/SearchPill/SearchPillElement";
import { tourCardPart } from "../../tools/Tour/tourCardPart";
import { endStackPart } from "../EndStack/endStackPart";
import type { SheetElement } from "../Sheet/SheetElement";
import {
  banner,
  bar,
  drawUse,
  endStack,
  everyPart,
  focus,
  measureUse,
  readout,
  recordingSession,
  START,
  sheet,
  tourProps,
} from "./chromeElementTestHarness";
import { type ChromePartProps, chromePart } from "./chromePart";
import { background } from "./MapChrome.css";
import type { MapChromeElement } from "./MapChromeElement";

const tags = definePrivateElements();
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
  vi.restoreAllMocks();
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

  it("draws the bar's slot after the end stack in the sheet layout, so Tab reaches the end stack first", () => {
    const { element } = mount(
      props({ bar, endStack, state: { ...START, layout: "sheet" } }),
    );

    expect(slotNames(element)).toEqual(["end-stack", "main", "bar"]);
    expect(slot(element, "bar")?.querySelector(tags.toolBar)).not.toBeNull();
    expect(element.querySelector(`${tags.toolBar} button`)).not.toBeNull();
  });

  it("draws the bar's slot before the end stack's in the panel layout, right after the search pill", () => {
    const { element } = mount(
      props({ bar, endStack, state: { ...START, layout: "panel" } }),
    );

    expect(slotNames(element)).toEqual(["bar", "end-stack", "main"]);
  });

  it("registers the bar's buttons as focus targets once it has drawn, and lets them go when it goes", () => {
    const leaf = mount(props({ bar }));
    for (const name of [
      "map-options",
      "directions",
      "draw",
      "settings",
    ] as const) {
      expect(focus.element(name)).not.toBeNull();
    }

    leaf.update(props({ bar: undefined }));

    for (const name of [
      "map-options",
      "directions",
      "draw",
      "settings",
    ] as const) {
      expect(focus.element(name)).toBeNull();
    }
  });

  describe("where the bar gives way", () => {
    const covered = (element: HTMLElement) =>
      slot(element, "bar")?.getAttribute("data-covered");
    const open = { ...sheet, open: true };

    it("shows the bar while no sheet is open and no toolbar is up", () => {
      const { element } = mount(
        props({ bar, sheet: { ...sheet, open: false } }),
      );

      expect(covered(element)).toBe("false");
    });

    it("gives its place to an open sheet in the sheet layout, and not in the panel layout", () => {
      const sheetLayout = mount(
        props({ bar, sheet: open, state: { ...START, layout: "sheet" } }),
      );
      expect(covered(sheetLayout.element)).toBe("true");

      const panelLayout = mount(
        props({ bar, sheet: open, state: { ...START, layout: "panel" } }),
      );
      expect(covered(panelLayout.element)).toBe("false");
    });

    it("gives its place to the drawing toolbar in the sheet layout, and not in the panel layout", () => {
      const sheetLayout = mount(
        props({
          bar,
          bottomCentre: [drawUse],
          state: { ...START, layout: "sheet" },
        }),
      );
      expect(covered(sheetLayout.element)).toBe("true");

      const panelLayout = mount(
        props({
          bar,
          bottomCentre: [drawUse],
          state: { ...START, layout: "panel" },
        }),
      );
      expect(covered(panelLayout.element)).toBe("false");
    });

    it("gives its place to the measure toolbar in the sheet layout too", () => {
      const { element } = mount(
        props({
          bar,
          bottomCentre: [measureUse],
          state: { ...START, layout: "sheet" },
        }),
      );
      expect(covered(element)).toBe("true");
    });

    it("takes a row of the grid only while it shows along the bottom edge", () => {
      const rowOf = (given: Partial<ChromePartProps>) =>
        root(mount(props(given)).element)?.getAttribute("data-bar");
      const shown = { bar, sheet: { ...sheet, open: false } };

      expect(rowOf({ ...shown, state: { ...START, layout: "sheet" } })).toBe(
        "true",
      );
      expect(rowOf({ ...shown, state: { ...START, layout: "panel" } })).toBe(
        "false",
      );
      expect(
        rowOf({ bar, sheet: open, state: { ...START, layout: "sheet" } }),
      ).toBe("false");
      expect(rowOf({ state: { ...START, layout: "sheet" } })).toBe("false");
    });

    it("stays for a banner, which rides above it", () => {
      const { element } = mount(props({ bar, bottomCentre: [banner("tile")] }));

      expect(covered(element)).toBe("false");
    });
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

    expect(element.querySelector(tags.endStack)?.className).toBe(
      endStackPart.className,
    );
    expect(endStackPart.className).toBeTruthy();
  });

  it("registers the end stack's buttons as focus targets once it has drawn, and lets them go when it goes", () => {
    const register = vi.spyOn(focus, "register");
    const leaf = mount(props({ endStack }));
    expect(focus.element("measure")).not.toBeNull();
    expect(register).toHaveBeenCalledWith("measure", expect.any(HTMLElement));
    register.mockClear();

    leaf.update(props());

    expect(register).toHaveBeenCalledWith("measure", null);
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

describe("when the bar gives way to the bottom row", () => {
  const crowded = { ...START, layout: "panel" as const, barCrowded: true };

  it("marks the bar's slot crowded and inert, and not otherwise", () => {
    const { element } = mount(props({ bar, state: crowded }));
    expect(slot(element, "bar")?.getAttribute("data-crowded")).toBe("true");
    expect(slot(element, "bar")?.hasAttribute("inert")).toBe(true);

    const room = mount(
      props({ bar, state: { ...crowded, barCrowded: false } }),
    ).element;
    expect(slot(room, "bar")?.getAttribute("data-crowded")).toBe("false");
    expect(slot(room, "bar")?.hasAttribute("inert")).toBe(false);
  });

  it("gives focus up to the search field before the slot is made inert, while focus is inside the bar", () => {
    const leaf = mount(
      props({ bar, state: { ...crowded, barCrowded: false } }),
    );
    leaf.element
      .querySelector<HTMLButtonElement>(`${tags.toolBar} button`)
      ?.focus();
    let inertWhenAsked: boolean | null = null;
    const restore = vi.fn(() => {
      inertWhenAsked = slot(leaf.element, "bar")?.hasAttribute("inert") ?? null;
    });

    leaf.update(
      props({ bar: { ...bar, focus: { ...focus, restore } }, state: crowded }),
    );

    expect(restore).toHaveBeenCalledExactlyOnceWith("search");
    expect(inertWhenAsked).toBe(false);
  });

  it("leaves focus alone when it is not inside the bar", () => {
    const leaf = mount(
      props({ bar, state: { ...crowded, barCrowded: false } }),
    );
    const restore = vi.fn();

    leaf.update(
      props({ bar: { ...bar, focus: { ...focus, restore } }, state: crowded }),
    );

    expect(restore).not.toHaveBeenCalled();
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

  /** A running step that rings the control `elementFor` finds under "measure". */
  const runningTour = (
    elementFor: (name: string) => HTMLElement | null,
    reducedMotion = false,
    focusRequest = 0,
  ) => {
    const given = tourProps(false);
    return {
      ...given,
      reducedMotion,
      focus: { ...given.focus, element: elementFor },
      tour: {
        ...given.tour,
        focusRequest,
        state: { status: "running", step: 0, steps: 2 } as TourState,
        step: {
          id: "measure",
          heading: "Measure",
          text: "Press the measure button.",
          target: "measure",
        } as unknown as TourStep,
      },
    };
  };

  const control = () => {
    const button = document.createElement("button");
    button.scrollIntoView = vi.fn();
    document.body.append(button);
    return button;
  };

  it("rings the step's control once the card has drawn, moving as the motion preference says", () => {
    const button = control();
    const elementFor = vi.fn((name: string) =>
      name === "measure" ? button : null,
    );
    mount(props({ tour: runningTour(elementFor, true) }));

    expect(elementFor).toHaveBeenCalledWith("measure");
    expect(button.getAttribute("data-tour-highlight")).toBe("true");
    expect(button.scrollIntoView).toHaveBeenCalledWith({
      block: "nearest",
      behavior: "auto",
    });
    button.remove();
  });

  it("makes the card's box the class its part names, so it is laid out as its slot says", () => {
    const { element } = mount(props({ tour: tourProps(false) }));

    expect(element.querySelector(tags.tour)?.className).toBe(
      tourCardPart.className,
    );
    expect(tourCardPart.className).toBeTruthy();
  });

  it("has the heading ready for the step's focus request at the first draw", () => {
    const chrome = document.createElement(tags.chrome) as MapChromeElement;
    document.body.append(chrome);
    const given = props({ tour: runningTour(() => null, false, 1) });
    mounted.push({ destroy: () => chrome.remove() });

    chromePart.configure(chrome, given);
    chrome.flush();

    const heading = chrome.querySelector(`${tags.tour} h2, ${tags.tour} h3`);
    expect(heading).not.toBeNull();
    expect(document.activeElement).toBe(heading);
  });

  it("moves focus to the card's heading when the step asks, once it has drawn", () => {
    const leaf = mount(props({ tour: runningTour(() => null) }));
    leaf.update(props({ tour: runningTour(() => null, false, 1) }));
    const heading = leaf.element.querySelector(
      `${tags.tour} h2, ${tags.tour} h3`,
    );

    expect(heading).not.toBeNull();
    expect(document.activeElement).toBe(heading);
  });

  it("takes the ring off when the tour goes", () => {
    const button = control();
    const leaf = mount(
      props({
        tour: runningTour((name) => (name === "measure" ? button : null)),
      }),
    );
    expect(button.hasAttribute("data-tour-highlight")).toBe(true);

    leaf.update(props());

    expect(button.hasAttribute("data-tour-highlight")).toBe(false);
    expect(slot(leaf.element, "tour")).toBeNull();
    button.remove();
  });

  it("takes the ring off when the chrome leaves the page", () => {
    const button = control();
    const leaf = mount(
      props({
        tour: runningTour((name) => (name === "measure" ? button : null)),
      }),
    );

    leaf.element.remove();

    expect(button.hasAttribute("data-tour-highlight")).toBe(false);
    button.remove();
  });
});

const everything = everyPart;

describe("every part together", () => {
  it("draws the slots and the sheet in reading order, with the map's box after the sheet and before the key", () => {
    const { element } = mount(
      everything({
        tour: tourProps(false),
        state: { ...START, layout: "sheet" },
      }),
    );

    expect(slotNames(element)).toEqual([
      "top-start",
      "tour",
      "end-stack",
      tags.sheet,
      "main",
      "map-key",
      "bar",
      "bottom-start",
      "bottom-centre",
      "bottom-end",
    ]);
  });

  it("hands the session every slot, then attaches, once each", () => {
    const session = recordingSession();
    mount(everything({ session, tour: tourProps(false) }));

    expect(session.calls.slice(0, 9)).toEqual([
      "slot top-start set",
      "slot bar set",
      "slot tour set",
      "slot map-key set",
      "slot end-stack set",
      "slot bottom-start set",
      "slot bottom-centre set",
      "slot bottom-end set",
      "attach",
    ]);
    expect([...session.slots.keys()]).toHaveLength(8);
  });

  it("makes each slot but the sheet inert while the sheet is modal", () => {
    const { element } = mount(
      everything({ modal: true, tour: tourProps(false) }),
    );

    for (const name of [
      "top-start",
      "bar",
      "end-stack",
      "map-key",
      "bottom-start",
      "bottom-centre",
      "bottom-end",
    ]) {
      expect(slot(element, name)?.hasAttribute("inert")).toBe(true);
    }
    expect(element.querySelector(tags.sheet)?.hasAttribute("inert")).toBe(
      false,
    );
    expect(element.querySelector(tags.sheet)?.closest("[inert]")).toBeNull();
  });

  it("makes the map key inert, and marks it crowded, when it is crowded, though the sheet is not modal", () => {
    const calm = mount(everything());
    const crowded = mount(
      everything({ state: { ...START, mapKeyCrowded: true } }),
    );

    expect(slot(calm.element, "map-key")?.hasAttribute("inert")).toBe(false);
    expect(slot(calm.element, "map-key")?.getAttribute("data-crowded")).toBe(
      "false",
    );
    expect(slot(crowded.element, "map-key")?.hasAttribute("inert")).toBe(true);
    expect(slot(crowded.element, "map-key")?.getAttribute("data-crowded")).toBe(
      "true",
    );
  });

  it("gives the sheet its id prefix and its words, the same words until the catalogue changes", () => {
    const leaf = mount(everything());
    const drawn = leaf.element.querySelector(tags.sheet) as SheetElement;
    const words = drawn.words;

    leaf.update(everything());

    expect(drawn.idPrefix).toBe("parts-1");
    expect(drawn.heading).toBe("Map options");
    expect(drawn.words?.close).not.toBe("");
    expect(drawn.words?.close).toBeDefined();
    expect(drawn.words).toBe(words);
  });

  it("moves focus to the sheet's heading when asked", () => {
    const leaf = mount(everything());
    const drawn = leaf.element.querySelector(tags.sheet) as SheetElement;
    const focusTitle = vi.spyOn(drawn, "focusTitle");

    leaf.element.focusSheetTitle();

    expect(focusTitle).toHaveBeenCalledOnce();
  });

  it("registers the search input and the draw toolbar's button, and lets each go when its part goes", () => {
    const register = vi.spyOn(focus, "register");
    const leaf = mount(everything());
    const pill = leaf.element.querySelector(tags.search) as SearchPillElement;
    const toolbar = leaf.element.querySelector(tags.draw) as DrawToolbarElement;
    expect(register).toHaveBeenCalledWith("search", pill.input);
    expect(register).toHaveBeenCalledWith("draw-shapes", toolbar.shapesButton);
    register.mockClear();

    leaf.update(everything({ topStart: undefined, bottomCentre: null }));

    expect(register).toHaveBeenCalledWith("search", null);
    expect(register).toHaveBeenCalledWith("draw-shapes", null);
  });
});

describe("leaving the page", () => {
  it("lets go of every focus target the parts registered, and registers them again on the way back", () => {
    const register = vi.spyOn(focus, "register");
    const leaf = mount(everything());
    register.mockClear();

    leaf.element.remove();

    expect(register).toHaveBeenCalledWith("search", null);
    expect(register).toHaveBeenCalledWith("map-options", null);
    expect(register).toHaveBeenCalledWith("draw-shapes", null);
    register.mockClear();

    document.body.append(leaf.element);
    leaf.element.flush();

    expect(register).toHaveBeenCalledWith("search", expect.any(HTMLElement));
    expect(register).toHaveBeenCalledWith(
      "draw-shapes",
      expect.any(HTMLElement),
    );
  });

  it("tells the session nothing for an update that was pending as it left", async () => {
    const session = recordingSession();
    const leaf = mount(everything({ session }));
    session.calls.length = 0;
    const register = vi.spyOn(focus, "register");
    register.mockClear();

    leaf.element.modal = true;
    leaf.element.remove();
    await leaf.element.updateComplete;

    expect(session.calls).toEqual(["detach"]);
    expect(register.mock.calls.every(([, target]) => target === null)).toBe(
      true,
    );
  });
});

describe("the sheet's heading", () => {
  it("has nothing to focus while there is no sheet", () => {
    const { element } = mount(props());

    expect(() => element.focusSheetTitle()).not.toThrow();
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
