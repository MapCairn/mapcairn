// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
  createFakeServices,
  DEFAULT_FAKE_VIEW,
  FakeMessageCatalogue,
  type TourState,
} from "@mapcairn/core";
import { vi } from "vitest";
import { drawToolbarContent } from "../../tools/DrawToolbar/drawToolbarContent";
import type { DrawView } from "../../tools/DrawToolbar/drawView";
import { measureToolbarContent } from "../../tools/MeasureToolbar/measureToolbarContent";
import type { MeasureView } from "../../tools/MeasureToolbar/measureView";
import { searchPillContent } from "../../tools/SearchPill/searchPillContent";
import { creditsContent } from "../Attribution/creditsContent";
import { endStackContent } from "../EndStack";
import { createFocusTargets, type FocusTargets } from "../focusTargets";
import { toolBarContent } from "../ToolBar";
import type { ChromePartProps } from "./chromePart";
import type { ChromeSession, ChromeState } from "./chromeSession";
import { createChromeSession } from "./chromeSession";

/**
 * What the chrome element's tests draw it with: one set of props for every
 * part it has, so a test says only what differs. Test support.
 */

/** The catalogue every fixture is worded from. */
export const messages = new FakeMessageCatalogue();

/** The state of a session that has measured nothing. */
export const START: ChromeState = createChromeSession().getState();

/** The focus targets the parts register their controls in. */
export const focus = createFocusTargets(() => {});

/** What a session was told, in order, and the state it was last told was drawn. */
export interface Recording extends ChromeSession {
  readonly calls: string[];
  readonly drawnWith: ChromeState[];
  readonly slots: Map<string, HTMLElement | null>;
}

/** A session that only records what it is told. */
export function recordingSession(): Recording {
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

export const endStack: NonNullable<ChromePartProps["endStack"]> = {
  focus,
  content: endStackContent(messages, "Map controls"),
  zoomButtons: true,
  finePointer: true,
  availableHeight: 600,
  bearing: 0,
  onResetBearing: () => {},
  onMeasure: () => {},
  canZoomIn: true,
  canZoomOut: true,
  onZoomIn: () => {},
  onZoomOut: () => {},
};

export const bar: NonNullable<ChromePartProps["bar"]> = {
  focus,
  content: toolBarContent(messages, "Toolbar"),
  layers: { open: false, controls: "sheet", onToggle: () => {} },
  directions: { open: false, controls: "sheet", onToggle: () => {} },
  draw: { open: false, onToggle: () => {} },
  settings: { open: false, controls: "sheet", onToggle: () => {} },
};

export const readout: NonNullable<ChromePartProps["bottomStart"]> = {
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

/** A banner for the bottom centre, drawn afresh when its key changes. */
export const banner = (key: string, text = key) =>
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

export const search: NonNullable<ChromePartProps["topStart"]> = {
  focus,
  content: searchPillContent(messages, "Search"),
  messages,
  announce: () => {},
  searchProvider: createFakeServices().search,
  onSelect: () => {},
};

export const credits: NonNullable<ChromePartProps["bottomEnd"]> = {
  content: creditsContent({
    basemap: BUILT_IN_BASEMAP_CATALOGUE.resolve("liberty"),
    layerCredits: [],
    aboutLink: undefined,
    messages,
    regionName: "Credits",
  }),
  regionId: "credits-1",
  started: true,
  view: DEFAULT_FAKE_VIEW,
  reducedMotion: true,
  onUserZoom: () => () => {},
};

export const mapKey: NonNullable<ChromePartProps["mapKey"]> = {
  content: null,
  idPrefix: "key-1",
  viewport: { width: 1280, height: 720 },
};

export const sheet: NonNullable<ChromePartProps["sheet"]> = {
  messages,
  announce: () => {},
  reducedMotion: true,
  id: "sheet-1",
  idPrefix: "parts-1",
  open: true,
  title: "Map options",
  onClose: () => {},
  detent: "half",
  onDetentChange: () => {},
  layout: "sheet",
  viewportHeight: 800,
  publishSheetTop: () => {},
  publishSheetDetent: () => {},
  publishPanelEdge: () => {},
};

/** Only what the toolbar's part reads of the drawing state. */
const drawing = {
  mode: "polygon",
  draft: null,
  selected: null,
  selection: null,
  status: "Nothing drawn yet",
  measure: "",
  issueMessage: "",
  canUndo: false,
  canRedo: false,
} as unknown as DrawView;

/** The draw toolbar as the bottom centre draws it. */
export const drawUse = {
  kind: "draw",
  props: {
    focus,
    content: drawToolbarContent(messages, "Drawing"),
    messages,
    direction: "ltr",
    draw: drawing,
    onDone: () => {},
    onOpenShapes: () => {},
  },
} as const;

/** The measure toolbar as the bottom centre draws it. */
export const measureUse = {
  kind: "measure",
  props: {
    content: measureToolbarContent(messages, "Measurement"),
    direction: "ltr",
    measure: {
      mode: "distance",
      readout: "",
      points: [],
      setMode: () => {},
      undo: () => {},
      clear: () => {},
    } as unknown as MeasureView,
    onAddPointAtCentre: () => {},
    onDone: () => {},
  },
} as const;

/** A lookup's status, drawn after the toolbars in use. */
export const identifyUse = (text = "Looking up") =>
  ({
    kind: "identify",
    props: {
      variant: "info",
      children: text,
      dismissLabel: "Dismiss",
      onDismiss: () => {},
    },
  }) as const;

const welcome: TourState = { status: "welcome", step: 0 } as TourState;

/** The welcome card, hidden or not, with a focus registry that gives up focus through `restore`. */
export const tourProps = (
  hidden: boolean,
  restore: FocusTargets["restore"] = vi.fn(),
): NonNullable<ChromePartProps["tour"]> => ({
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

/** The props of a chrome that draws every part, over a session that records what it is told. */
export function everyPart(
  overrides: Partial<ChromePartProps> = {},
): ChromePartProps {
  return {
    session: recordingSession(),
    state: START,
    modal: false,
    mainLandmark: true,
    tourSide: "start",
    topStart: search,
    bar,
    endStack,
    sheet,
    mapKey,
    bottomStart: readout,
    bottomCentre: [drawUse],
    bottomEnd: credits,
    ...overrides,
  };
}
