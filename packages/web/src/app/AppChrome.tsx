// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { creditsLine } from "@mapcairn/core";
import {
  Attribution,
  DirectionsPanel,
  DrawToolbar,
  EndStack,
  FocusRegistryProvider,
  IdentifyStatus,
  MapChrome,
  type MapContextValue,
  MapKey,
  MeasureToolbar,
  PinCard,
  SearchPill,
  Sheet,
  SheetContent,
  useFocusReturn,
  useFormatMessage,
  useIdentifyFeedback,
  useMap,
  useMessages,
  useSettings,
} from "@mapcairn/map";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  routingCredits,
  routingImageCredits,
} from "../constants/routingCredits";
import { PRODUCT_PATH } from "../constants/siteConfig";
import { AppReadout } from "./AppReadout";
import { AppTour } from "./AppTour";
import { Brand } from "./Brand";
import { helpAbout } from "./helpAbout";
import { SHEET_ID } from "./initialView";
import { hasBanners, MapBanners } from "./MapBanners";
import { bottomCentre } from "./MapBanners.css";
import { sheetTitle } from "./sheetTitle";
import { useConnectionNotice } from "./useConnectionNotice";
import type { MapApp } from "./useMapApp";
import { useZoomAnnouncement } from "./useZoomAnnouncement";

/** Props for {@link AppChrome}. */
export interface AppChromeProps {
  readonly app: MapApp;
  /** The map region, from `MapView`'s `chrome` render prop. */
  readonly background: ReactNode;
}

/**
 * Everything floating over the map, rendered inside the map context through
 * `MapView`'s `chrome` prop. It hands the live map to the app through
 * `app.mapRef` and owns the focus registry, whose fallback is the map region.
 */
export function AppChrome({ app, background }: AppChromeProps) {
  const map = useMap();
  const { mapRef } = app;
  useLayoutEffect(() => {
    mapRef.current = map;
  }, [mapRef, map]);
  useLayoutEffect(
    () => () => {
      mapRef.current = null;
    },
    [mapRef],
  );
  return (
    <FocusRegistryProvider focusMap={map.focusMap}>
      <ChromeContent app={app} map={map} background={background} />
    </FocusRegistryProvider>
  );
}

interface ChromeContentProps extends AppChromeProps {
  readonly map: MapContextValue;
}

function ChromeContent({ app, map, background }: ChromeContentProps) {
  const { settings } = useSettings();
  const restoreFocus = useFocusReturn();
  const requestZoomAnnouncement = useZoomAnnouncement(map);
  const pinHeadingRef = useRef<HTMLHeadingElement>(null);
  const { state, closeExplicitly, flushFocusReturn, onEscape } = app;

  // The title follows the open sheet. Once it closes, the app state no longer
  // says which sheet it was, so the last title stays while it slides away.
  const messages = useMessages();
  const format = useFormatMessage();
  // The routing service's credits are listed while a route or area is drawn.
  // A saved image keeps the same sources but not the Fix the map link.
  const credits = app.directions.result
    ? [
        ...routingCredits(messages.t("host.credits.fixTheMap", {})),
        ...app.layers.credits,
      ]
    : app.layers.credits;
  const imageCredits = app.directions.result
    ? [...routingImageCredits(), ...app.layers.credits]
    : app.layers.credits;
  const currentTitle = format(sheetTitle(app));
  const [shownTitle, setShownTitle] = useState(currentTitle);
  if (app.sheetOpen && shownTitle !== currentTitle) {
    setShownTitle(currentTitle);
  }

  // Focus goes back to the opener once an explicitly closed surface is gone.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the surface is the trigger; flushFocusReturn reads the current state through a ref.
  useEffect(() => {
    flushFocusReturn(restoreFocus);
  }, [state.surface, flushFocusReturn, restoreFocus]);

  // Escape from anywhere (search, measure toolbar) closes the open surface.
  // Controls that use Escape themselves (the sheet, the search list, the
  // credits, the map region) prevent its default, so it is not handled twice.
  useEffect(() => {
    const doc = map.hostElement?.ownerDocument ?? document;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        onEscape();
      }
    };
    doc.addEventListener("keydown", onKeyDown);
    return () => doc.removeEventListener("keydown", onKeyDown);
  }, [map.hostElement, onEscape]);

  // A newly opened pin card takes focus. This parent effect runs after the
  // sheet's own focus effects, so the card heading wins over the sheet title.
  // `preventScroll`, because the sheet content is already scrolling the Pin
  // section into view, and a scrolling focus would cut that scroll short.
  useEffect(() => {
    if (app.pinFocusRequest > 0) {
      pinHeadingRef.current?.focus({ preventScroll: true });
    }
  }, [app.pinFocusRequest]);

  const zoomBy = (direction: "in" | "out") => {
    requestZoomAnnouncement();
    if (direction === "in") {
      map.adapter?.zoomIn();
    } else {
      map.adapter?.zoomOut();
    }
  };

  const connection = useConnectionNotice();
  const showBanners = hasBanners(app, map, connection);
  const lookingUp = useIdentifyFeedback(app.layers.identifying);
  const centre =
    app.measuring || app.drawing || lookingUp || showBanners ? (
      <div className={bottomCentre}>
        {app.measuring ? (
          <MeasureToolbar
            measure={app.measure}
            onAddPointAtCentre={app.addPointAtCentre}
            onDone={app.finishMeasure}
          />
        ) : null}
        {app.drawing ? (
          <DrawToolbar
            draw={app.draw}
            onDone={app.finishDraw}
            onOpenShapes={app.openShapes}
          />
        ) : null}
        {lookingUp ? (
          <IdentifyStatus onCancel={app.layers.cancelIdentify} />
        ) : null}
        {showBanners ? <MapBanners app={app} connection={connection} /> : null}
      </div>
    ) : null;

  return (
    <MapChrome
      background={background}
      modal={app.sheetModal}
      tour={
        app.tour.state.status === "off" || map.loading || map.error ? null : (
          <AppTour tour={app.tour} />
        )
      }
      tourSide={app.tour.step?.side ?? "start"}
      mapKey={<MapKey layers={app.layers} />}
      topStart={
        <SearchPill
          onSelect={app.flyTo}
          onFocus={app.onSearchFocus}
          onBlur={app.onSearchBlur}
        />
      }
      endStack={
        <EndStack
          bearing={map.view.bearing}
          onResetBearing={() => map.adapter?.resetBearing()}
          mapOptionsOpen={app.mapOptionsOpen}
          mapOptionsControls={SHEET_ID}
          onMapOptions={app.toggleMapOptions}
          settingsOpen={app.settingsOpen}
          settingsControls={SHEET_ID}
          onSettings={app.toggleSettings}
          measuring={app.measuring}
          onMeasure={app.toggleMeasure}
          directions={
            app.directions.available
              ? {
                  active: app.directionsActive,
                  controls: SHEET_ID,
                  onToggle: app.toggleDirections,
                }
              : undefined
          }
          drawing={app.drawing}
          onDraw={app.toggleDraw}
          locating={app.locate.state === "locating"}
          onLocate={app.locate.locate}
          canZoomIn={map.canZoomIn}
          canZoomOut={map.canZoomOut}
          onZoomIn={() => zoomBy("in")}
          onZoomOut={() => zoomBy("out")}
        />
      }
      bottomStart={
        <AppReadout
          units={settings.units}
          cursor={app.cursor}
          onCursorLeave={() => app.setCursor(null)}
        />
      }
      bottomEnd={
        <Attribution
          basemap={app.basemap}
          introHeld={app.tour.state.status !== "off"}
          aboutLink={{
            href: PRODUCT_PATH,
            label: messages.t("host.credits.about", {}),
          }}
          layerCredits={credits}
        />
      }
      bottomCentre={centre}
      sheet={
        <Sheet
          id={SHEET_ID}
          open={app.sheetOpen}
          title={shownTitle}
          detent={app.sheetDetent}
          onDetentChange={app.onSheetDetentChange}
          onModalChange={app.setSheetModal}
          brand={<Brand />}
          onClose={() => closeExplicitly()}
          restoreFocus={() => {
            // A resumed measure toolbar takes focus as it mounts, so the
            // effect above puts it back on Measure once that has happened.
            if (state.surface !== "measure") {
              flushFocusReturn(restoreFocus);
            }
          }}
          testId="map-options-sheet"
        >
          {app.directionsActive ? (
            <DirectionsPanel
              directions={app.directions}
              pin={app.pin}
              note={messages.t("host.notes.routing", {})}
            />
          ) : null}
          {!app.directionsActive && app.sheetOpen ? (
            <SheetContent
              basemapId={app.basemapChoice}
              onBasemapChange={app.chooseBasemap}
              hasPin={state.hasPin}
              onDropPin={app.dropPinAtCentre}
              section={app.sheetSection}
              layers={app.layers}
              draw={app.draw}
              onShowOnMap={app.revealMap}
              onStartTour={app.startTour}
              privacyNote={messages.t("host.notes.privacy", {})}
              about={helpAbout(messages)}
              imageCredits={creditsLine(app.basemap, imageCredits)}
              pinCard={
                app.pin ? (
                  <PinCard
                    position={app.pin}
                    onClear={app.clearPin}
                    headingLevel={4}
                    headingRef={pinHeadingRef}
                    lookupNote={messages.t("host.notes.pinLookup", {})}
                  />
                ) : undefined
              }
            />
          ) : null}
        </Sheet>
      }
    />
  );
}
