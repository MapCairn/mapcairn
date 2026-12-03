// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type ChromeLayout,
  createFakeServices,
  DEFAULT_FAKE_VIEW,
  FakeMapAdapter,
  type FakeServices,
} from "@mapcairn/core";
import { type RenderResult, render } from "@testing-library/react";
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
  useId,
  useState,
} from "react";
import { vi } from "vitest";
import { MapContext, type MapContextValue, useMap } from "../../host";
import { ServicesProvider, useMessages, usePreferences } from "../../services";
import { LiveRegionProvider, useAnnounce } from "../../ui";
import { Sheet, type SheetFeed, type SheetProps } from "../Sheet";
import { type ChromeGeometry, sheetFeedOf } from "./chromeSelectors";
import { type ChromeSession, createChromeSession } from "./chromeSession";
import { MapChrome, type MapChromeProps } from "./MapChrome";
import { useChromeState } from "./useChromeState";

/**
 * A map context value for unit tests of chrome components, which read the map
 * through `useMap()` but must not start an engine. Defaults to a mounted
 * {@link FakeMapAdapter} at the fake default view.
 */
export function testMapContext(
  overrides: Partial<MapContextValue> = {},
): MapContextValue {
  return {
    adapter: new FakeMapAdapter(),
    hostElement: null,
    view: DEFAULT_FAKE_VIEW,
    projection: "flat",
    minZoom: 0,
    maxZoom: 18,
    canZoomIn: true,
    canZoomOut: true,
    loading: false,
    tileError: false,
    error: null,
    retry: () => {},
    focusMap: () => {},
    onUserZoom: () => () => {},
    ...overrides,
  };
}

/** What {@link OwnedChrome} is given: what `MapChrome` takes, except its session and state. */
export interface OwnedChromeProps
  extends Omit<MapChromeProps, "session" | "state" | "sheet"> {
  /** The sheet, or a function of the feed the session gives it, as the mount hands it. */
  readonly sheet?: ReactNode | ((feed: SheetFeed) => ReactNode);
  /** Receives the session the chrome is measured by, for a test that reads or drives it. */
  readonly onSession?: (session: ChromeSession) => void;
}

/**
 * `MapChrome` as the mount draws it: the session is made and its state read
 * here, by the owner, and handed to the chrome.
 */
export function OwnedChrome({ onSession, sheet, ...props }: OwnedChromeProps) {
  const [session] = useState(() => createChromeSession());
  onSession?.(session);
  const state = useChromeState(session);
  return (
    <MapChrome
      {...props}
      sheet={
        typeof sheet === "function" ? sheet(sheetFeedOf(session, state)) : sheet
      }
      session={session}
      state={state}
    />
  );
}

/** What a part under test is told the chrome measured, as a test gives it. */
export interface ChromeLayoutValue extends ChromeGeometry {
  /** The primary input is a fine pointer. */
  readonly finePointer: boolean;
  /** How far up from the bottom edge the map key reaches, or null or absent. */
  readonly mapKeyClearance?: number | null;
  /** Called with the sheet's top edge, as the chrome's session would be. */
  publishSheetTop(px: number | null): void;
}

const TestChromeContext = createContext<ChromeLayoutValue>(testChromeLayout());

/**
 * Hands the test harnesses (`sheetPartHarness`, `directionsPanelHarness`) what
 * a chrome measured, so a part under test runs with a layout. The app does
 * not use it: the mount hands each part its values.
 */
export function ChromeLayoutProvider({
  value,
  children,
}: {
  readonly value: ChromeLayoutValue;
  readonly children: ReactNode;
}) {
  return (
    <TestChromeContext.Provider value={value}>
      {children}
    </TestChromeContext.Provider>
  );
}

/** What the surrounding {@link ChromeLayoutProvider} says, or the sheet layout of a phone. */
export function useTestChromeLayout(): ChromeLayoutValue {
  return useContext(TestChromeContext);
}

/** The geometry of {@link useTestChromeLayout}. */
export function useTestChromeGeometry(): ChromeGeometry {
  const { layout, viewport, panelEdge } = useTestChromeLayout();
  return { layout, viewport, panelEdge };
}

/** The sheet's feed from {@link useTestChromeLayout}, with nowhere to publish its detent or the panel's edge. */
export function useTestSheetFeed(): SheetFeed {
  const { layout, viewport, publishSheetTop } = useTestChromeLayout();
  return {
    layout,
    viewportHeight: viewport.height,
    publishSheetTop,
    publishSheetDetent: () => {},
    publishPanelEdge: () => {},
  };
}

/**
 * Hands a render function the map the context holds, as the mount does for the
 * parts that take the map's state as properties, so a test of such a part
 * under a real `MapView` gives it what the app would.
 */
export function WithMap({
  children,
}: {
  readonly children: (map: MapContextValue) => ReactNode;
}) {
  return <>{children(useMap())}</>;
}

/** A chrome layout value for unit tests, with no-op publishers by default. */
export function testChromeLayout(
  overrides: Partial<ChromeLayoutValue> = {},
): ChromeLayoutValue {
  const layout: ChromeLayout = "sheet";
  return {
    layout,
    viewport: { width: 390, height: 800 },
    finePointer: true,
    panelEdge: null,
    publishSheetTop: () => {},
    ...overrides,
  };
}

/**
 * The {@link Sheet} as the mount draws it: handed the catalogue, the announcer
 * and the motion preference it no longer reads for itself. Test support.
 */
export function WiredSheet({
  idPrefix,
  ...props
}: Omit<SheetProps, "messages" | "announce" | "reducedMotion" | "idPrefix"> & {
  readonly idPrefix?: string;
}) {
  const ownPrefix = useId();
  return (
    <Sheet
      {...props}
      idPrefix={idPrefix ?? ownPrefix}
      messages={useMessages()}
      announce={useAnnounce()}
      reducedMotion={usePreferences().reducedMotion}
    />
  );
}

/** Options for {@link renderChrome}. */
export interface RenderChromeOptions {
  readonly services?: FakeServices;
  /** A map context value, or null to render without one. */
  readonly map?: MapContextValue | null;
  /** A chrome layout value, or undefined to use the hook's default. */
  readonly layout?: ChromeLayoutValue;
}

/** What {@link renderChrome} returns. */
export interface RenderChromeResult extends RenderResult {
  readonly services: FakeServices;
  /** Re-renders with a new element and, optionally, new context values. */
  readonly rerenderChrome: (
    ui: ReactElement,
    next?: Omit<RenderChromeOptions, "services">,
  ) => void;
}

function wrap(
  ui: ReactNode,
  services: FakeServices,
  map: MapContextValue | null,
  layout: ChromeLayoutValue | undefined,
): ReactElement {
  const withLayout = layout ? (
    <ChromeLayoutProvider value={layout}>{ui}</ChromeLayoutProvider>
  ) : (
    ui
  );
  const withMap = map ? (
    <MapContext.Provider value={map}>{withLayout}</MapContext.Provider>
  ) : (
    withLayout
  );
  return (
    <ServicesProvider services={services}>
      <LiveRegionProvider messages={services.messages}>
        {withMap}
      </LiveRegionProvider>
    </ServicesProvider>
  );
}

/**
 * Renders a chrome component with fake services, the one live region and,
 * unless `map` is null, a map context.
 */
export function renderChrome(
  ui: ReactElement,
  options: RenderChromeOptions = {},
): RenderChromeResult {
  const services = options.services ?? createFakeServices();
  const map = options.map === undefined ? testMapContext() : options.map;
  const result = render(wrap(ui, services, map, options.layout));
  let current = { map, layout: options.layout };
  return {
    ...result,
    services,
    rerenderChrome(next, contexts = {}) {
      current = {
        map: contexts.map === undefined ? current.map : contexts.map,
        layout: contexts.layout ?? current.layout,
      };
      result.rerender(wrap(next, services, current.map, current.layout));
    },
  };
}

/** Collected `ResizeObserver` callbacks, so a test can report a resize. */
export interface ResizeObserverStub {
  /** Calls every live observer, as if each observed element had resized. */
  trigger(): void;
  /** How many observers are connected. */
  readonly active: number;
  /** Whether any connected observer is watching the element. */
  isObserved(element: Element): boolean;
}

/**
 * Replaces `ResizeObserver` with a stub that records callbacks (undo it with
 * `vi.unstubAllGlobals()`). happy-dom does no layout, so tests mock
 * `getBoundingClientRect` and then `trigger()`.
 */
export function stubResizeObserver(): ResizeObserverStub {
  const live = new Set<ResizeObserverStubInstance>();
  class ResizeObserverStubInstance {
    readonly targets = new Set<Element>();
    constructor(readonly callback: ResizeObserverCallback) {}
    observe(target: Element): void {
      this.targets.add(target);
      live.add(this);
    }
    unobserve(target: Element): void {
      this.targets.delete(target);
    }
    disconnect(): void {
      this.targets.clear();
      live.delete(this);
    }
  }
  vi.stubGlobal("ResizeObserver", ResizeObserverStubInstance);
  return {
    trigger() {
      for (const observer of [...live]) {
        observer.callback([], observer as unknown as ResizeObserver);
      }
    },
    get active() {
      return live.size;
    },
    isObserved(element) {
      return [...live].some((observer) => observer.targets.has(element));
    },
  };
}

/** A box for a mocked `getBoundingClientRect`. */
export interface TestBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Makes `element.getBoundingClientRect()` return a fixed box. */
export function mockRect(element: Element, box: TestBox): void {
  const rect = {
    ...box,
    x: box.left,
    y: box.top,
    right: box.left + box.width,
    bottom: box.top + box.height,
  };
  element.getBoundingClientRect = () => rect as DOMRect;
}
