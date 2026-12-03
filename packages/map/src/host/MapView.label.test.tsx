// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  FAKE_RASTER_BASEMAP,
} from "@mapcairn/core";
import { act, render, screen, within } from "@testing-library/react";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import { createFocusTargets } from "../chrome/focusTargets";
import { MapChrome } from "../chrome/MapChrome";
import { testMapContext } from "../chrome/MapChrome/chromeTestHarness";
import { MapReadout } from "../chrome/MapReadout";
import { drawPendingElements } from "../reactElementTestHarness";
import { ServicesProvider, useSearchProvider } from "../services";
import { DirectionsPanel } from "../tools/Directions/directionsPanelHarness";
import { DrawToolbar } from "../tools/DrawToolbar";
import { drawToolbarContent } from "../tools/DrawToolbar/drawToolbarContent";
import { MeasureToolbar } from "../tools/MeasureToolbar";
import { measureToolbarContent } from "../tools/MeasureToolbar/measureToolbarContent";
import { SearchPill } from "../tools/SearchPill";
import { searchPillContent } from "../tools/SearchPill/searchPillContent";
import {
  useDirections,
  useDraw,
  useMeasure,
} from "../tools/sessionHooksHarness";
import { LiveRegionProvider, useAnnounce } from "../ui";
import { MapContext, useMap } from "./MapContext";
import { MapView, MapViewInternal } from "./MapView";
import { landmarkName } from "./useLandmarkName";

const VIEW = { center: { lat: 0, lng: 0 }, zoom: 3, bearing: 0 };
const noop = () => undefined;
const focus = createFocusTargets(noop);
const MESSAGES = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);

/**
 * The chrome a host puts over a map: the parts that read their landmark's name
 * themselves, and the toolbars, which are given theirs as the mount gives
 * them (`landmarkName` with the map's label). The end stack and the credits
 * are covered by `mountLandmarkLabels.test.ts`.
 */
function Chrome({
  background,
  label,
}: {
  readonly background: React.ReactNode;
  readonly label: string | undefined;
}) {
  const map = useMap();
  const measure = useMeasure("metric");
  const announce = useAnnounce();
  const draw = useDraw({
    units: "metric",
    active: true,
    getAdapter: () => null,
  });
  return (
    <MapChrome
      background={background}
      modal={false}
      mainLandmark={false}
      topStart={
        <SearchPill
          content={searchPillContent(
            MESSAGES,
            landmarkName(MESSAGES, "tools.search.label", label),
          )}
          messages={MESSAGES}
          announce={announce}
          searchProvider={useSearchProvider()}
          focus={focus}
          onSelect={noop}
        />
      }
      bottomStart={
        <MapReadout
          messages={MESSAGES}
          landmarkName={landmarkName(MESSAGES, "chrome.readout.label", label)}
          adapter={map.adapter}
          view={map.view}
          hostElement={map.hostElement}
          reducedMotion={false}
          units="metric"
          latlng={null}
          showZoom={false}
        />
      }
      bottomCentre={
        <>
          <MeasureToolbar
            content={measureToolbarContent(
              MESSAGES,
              landmarkName(MESSAGES, "tools.measure.region", label),
            )}
            direction="ltr"
            measure={measure}
            onAddPointAtCentre={noop}
            onDone={noop}
          />
          <DrawToolbar
            focus={focus}
            content={drawToolbarContent(
              MESSAGES,
              landmarkName(MESSAGES, "tools.draw.region", label),
            )}
            messages={MESSAGES}
            direction="ltr"
            draw={draw}
            onDone={noop}
            onOpenShapes={noop}
          />
        </>
      }
      sheet={null}
    />
  );
}

function LabelledMap({ label }: { readonly label?: string }) {
  return (
    <MapView
      initialView={VIEW}
      basemap={FAKE_RASTER_BASEMAP}
      label={label}
      chrome={(background) => <Chrome background={background} label={label} />}
    />
  );
}

async function renderMaps(labels: readonly (string | undefined)[]) {
  const view = render(
    <ServicesProvider services={createFakeServices()}>
      <LiveRegionProvider>
        {labels.map((label, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list in a test
          <LabelledMap key={index} label={label} />
        ))}
      </LiveRegionProvider>
    </ServicesProvider>,
  );
  // Lets the engines mount, so no update lands outside act.
  await act(async () => {
    await Promise.resolve();
  });
  return view;
}

/** Every landmark the chrome renders, by role and base name. */
const LANDMARKS: readonly { readonly role: string; readonly name: string }[] = [
  { role: "region", name: "Map" },
  { role: "search", name: "Search" },
  { role: "region", name: "Map scale" },
  { role: "region", name: "Measurement" },
  { role: "region", name: "Drawing" },
];

describe("MapView label", () => {
  it("leaves every landmark name as it is for one map with no label", async () => {
    await renderMaps([undefined]);

    for (const { role, name } of LANDMARKS) {
      expect(screen.getAllByRole(role, { name })).toHaveLength(1);
    }
  });

  it("gives each landmark of a labelled map a name that carries the label", async () => {
    await renderMaps(["Pine", "Heather"]);

    for (const { role, name } of LANDMARKS) {
      expect(
        screen.getAllByRole(role, { name: `${name} (Pine)` }),
        `${role} ${name}`,
      ).toHaveLength(1);
      expect(
        screen.getAllByRole(role, { name: `${name} (Heather)` }),
        `${role} ${name}`,
      ).toHaveLength(1);
      expect(screen.queryAllByRole(role, { name })).toHaveLength(0);
    }
  });

  it("repeats no landmark role and name across two labelled maps", async () => {
    await renderMaps(["Pine", "Heather"]);

    const seen = new Set<string>();
    for (const element of document.querySelectorAll(
      "section[aria-label], [role=search][aria-label]",
    )) {
      const key = `${element.getAttribute("role") ?? "region"} ${element.getAttribute("aria-label")}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
    expect(seen.size).toBeGreaterThanOrEqual(LANDMARKS.length * 2);
  });

  it("keeps the label out of controls that are not landmarks", async () => {
    await renderMaps(["Pine"]);

    expect(screen.getByRole("toolbar", { name: "Measure" })).toBeTruthy();
  });

  it("starts what its parts announce with the label, unless the host says it does that itself", async () => {
    function Speaker() {
      const announce = useAnnounce();
      // biome-ignore lint/correctness/useExhaustiveDependencies: said once on mount
      useEffect(() => announce("Stop added"), []);
      return null;
    }
    for (const [announceLabel, said] of [
      [undefined, "Pine: Stop added"],
      [false, "Stop added"],
    ] as const) {
      const { unmount } = render(
        <ServicesProvider services={createFakeServices()}>
          <LiveRegionProvider>
            <MapViewInternal
              initialView={VIEW}
              basemap={FAKE_RASTER_BASEMAP}
              label="Pine"
              announceLabel={announceLabel}
              chrome={(background) => (
                <>
                  {background}
                  <Speaker />
                </>
              )}
            />
          </LiveRegionProvider>
        </ServicesProvider>,
      );
      await act(async () => {
        await Promise.resolve();
      });
      await vi.waitFor(() =>
        expect(screen.getByTestId("live-region-polite").textContent).toBe(said),
      );
      unmount();
    }
  });

  it("generates no id twice across two maps, labelled or not", async () => {
    for (const labels of [
      ["Pine", "Heather"],
      [undefined, undefined],
    ]) {
      const { unmount } = await renderMaps(labels);
      const ids = [...document.querySelectorAll("[id]")].map(
        (element) => element.id,
      );
      expect(new Set(ids).size).toBe(ids.length);
      unmount();
    }
  });

  it("generates no id twice across two directions panels", async () => {
    function Panel() {
      return (
        <DirectionsPanel directions={useDirections("metric")} pin={null} />
      );
    }
    render(
      <ServicesProvider services={createFakeServices()}>
        <LiveRegionProvider>
          <MapContext.Provider value={testMapContext()}>
            <Panel />
            <Panel />
          </MapContext.Provider>
        </LiveRegionProvider>
      </ServicesProvider>,
    );

    drawPendingElements();
    const ids = [...document.querySelectorAll("[id]")].map(
      (element) => element.id,
    );
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    expect(
      within(document.body).getAllByTestId("directions-panel"),
    ).toHaveLength(2);
  });
});

describe("MapChrome main landmark", () => {
  it("renders the map's main landmark unless the host turns it off", async () => {
    const { unmount } = render(
      <ServicesProvider services={createFakeServices()}>
        <LiveRegionProvider>
          <MapChrome background={<p>map</p>} modal={false} />
        </LiveRegionProvider>
      </ServicesProvider>,
    );
    expect(screen.getAllByRole("main")).toHaveLength(1);
    unmount();

    render(
      <ServicesProvider services={createFakeServices()}>
        <LiveRegionProvider>
          <MapChrome
            background={<p>map</p>}
            modal={false}
            mainLandmark={false}
          />
        </LiveRegionProvider>
      </ServicesProvider>,
    );
    expect(screen.queryAllByRole("main")).toHaveLength(0);
    expect(screen.getByText("map")).toBeTruthy();
  });
});
