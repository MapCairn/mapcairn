// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { BasemapCatalogue, SearchResult } from "@mapcairn/core";
import {
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import {
  Attribution,
  EndStack,
  FocusRegistryProvider,
  MapChrome,
  MapReadout,
  Sheet,
  useFocusReturn,
} from "../chrome";
import type { MapController } from "../controller/types";
import { useMap } from "../host";
import type { DataLayers } from "../layers";
import { SheetContent } from "../panels";
import { useMessages, useSettings } from "../services";
import {
  MeasureToolbar,
  SearchPill,
  type UseLocate,
  type UseMeasure,
} from "../tools";
import { StatusMessage, useAnnounce } from "../ui";
import { ClearPin, type ClearPinHandle } from "./ClearPin";
import { mountedShortcuts } from "./mountedShortcuts";
import { showResult } from "./showResult";
import type { MapTool } from "./tools";
import { useShowFix } from "./useShowFix";

/** What the chrome of one mounted map reads and changes. */
export interface MountedChromeProps {
  /** The map region, from `MapView`'s `chrome` render prop. */
  readonly background: ReactNode;
  readonly controller: MapController;
  readonly basemaps: BasemapCatalogue;
  readonly tools: ReadonlySet<MapTool>;
  /** Whether the page gave layers, for the sheet's layers section. */
  readonly hasLayers: boolean;
  readonly layers: DataLayers;
  readonly measure: UseMeasure;
  readonly locate: UseLocate;
}

/**
 * Everything floating over one mounted map, laid out by `MapChrome`: the
 * always-present zoom, compass, credits and scale, and what the tools add. The
 * focus registry sits here, and focus is moved here: the controller only says
 * which control it goes back to.
 */
export function MountedChrome(props: MountedChromeProps) {
  const map = useMap();
  return (
    <FocusRegistryProvider focusMap={map.focusMap}>
      <ChromeSlots {...props} />
    </FocusRegistryProvider>
  );
}

function ChromeSlots({
  background,
  controller,
  basemaps,
  tools,
  hasLayers,
  layers,
  measure,
  locate,
}: MountedChromeProps) {
  const map = useMap();
  const { settings } = useSettings();
  const { t } = useMessages();
  const sheetId = useId();
  const restoreFocus = useFocusReturn();
  const announce = useAnnounce();
  const pinActions = useRef<ClearPinHandle>(null);
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );
  const { measuring, basemapId, pinFocusRequest } = state;
  const hasMapOptions = tools.has("map-options");
  const hasSheet = hasMapOptions || tools.has("settings");
  const { addPoint, clear } = measure;

  // Here, inside the map, what is announced names the map by its label.
  useLayoutEffect(
    () => controller.connect({ announce, measurement: { addPoint, clear } }),
    [controller, announce, addPoint, clear],
  );
  useShowFix(tools.has("locate") ? locate.fix : null);

  const returnFocus = () => {
    const back = controller.takeFocusReturn();
    if (back) {
      restoreFocus(back.target);
    }
  };
  // Focus goes back to the opener once an explicitly closed surface is gone.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the surface is the trigger; the controller says whether focus moves.
  useEffect(returnFocus, [state.surface.surface]);
  // A newly dropped pin takes focus to its section. This parent effect runs
  // after the sheet's own, so it wins over the sheet's title.
  useEffect(() => {
    if (pinFocusRequest > 0) {
      pinActions.current?.focusSection();
    }
  }, [pinFocusRequest]);

  const showPick = (result: SearchResult) => {
    if (map.adapter) {
      showResult(map.adapter, result);
    }
  };
  const sheetTitle = () => {
    const title =
      state.sheetGroup === "settings"
        ? t("app.sheetTitle.settings", {})
        : t("app.sheetTitle.mapOptions", {});
    return map.label ? `${title} (${map.label})` : title;
  };

  return (
    <MapChrome
      background={background}
      modal={state.sheetModal}
      mainLandmark={false}
      topStart={
        tools.has("search") ? (
          <SearchPill
            onSelect={showPick}
            onFocus={controller.searchFocused}
            onBlur={controller.searchBlurred}
          />
        ) : undefined
      }
      endStack={
        <EndStack
          bearing={map.view.bearing}
          onResetBearing={() => map.adapter?.resetBearing()}
          mapOptionsOpen={state.mapOptionsOpen}
          mapOptionsControls={sheetId}
          onMapOptions={hasMapOptions ? controller.toggleMapOptions : undefined}
          settingsOpen={state.settingsOpen}
          settingsControls={sheetId}
          onSettings={
            tools.has("settings") ? controller.toggleSettings : undefined
          }
          measuring={measuring}
          onMeasure={
            tools.has("measure") ? controller.toggleMeasure : undefined
          }
          locating={locate.state === "locating"}
          onLocate={tools.has("locate") ? locate.locate : undefined}
          canZoomIn={map.canZoomIn}
          canZoomOut={map.canZoomOut}
          onZoomIn={() => map.adapter?.zoomIn()}
          onZoomOut={() => map.adapter?.zoomOut()}
        />
      }
      bottomStart={<MapReadout units={settings.units} latlng={null} />}
      bottomEnd={
        <Attribution
          basemap={basemaps.resolve(basemapId)}
          layerCredits={layers.credits}
        />
      }
      bottomCentre={
        locate.state === "error" || measuring ? (
          <>
            {locate.state === "error" ? (
              <StatusMessage
                variant="error"
                action={{
                  label: t("app.banner.tryAgain", {}),
                  onClick: locate.locate,
                }}
                onDismiss={locate.cancel}
              >
                {locate.message}
              </StatusMessage>
            ) : null}
            {measuring ? (
              <MeasureToolbar
                measure={measure}
                onAddPointAtCentre={controller.addPointAtCentre}
                onDone={controller.finishMeasure}
              />
            ) : null}
          </>
        ) : null
      }
      sheet={
        hasSheet ? (
          <Sheet
            id={sheetId}
            open={state.sheetOpen}
            title={sheetTitle()}
            detent={state.sheetDetent}
            onDetentChange={controller.setDetent}
            onModalChange={controller.setSheetModal}
            onClose={controller.closeSheet}
            restoreFocus={() => {
              // A resumed measure toolbar takes focus as it mounts, so the
              // effect above puts it back on Measure once that has happened.
              if (!controller.getState().measuring) {
                returnFocus();
              }
            }}
          >
            {state.sheetOpen ? (
              <SheetContent
                section={state.sheetSection}
                basemapId={basemapId}
                onBasemapChange={controller.chooseBasemap}
                hasPin={state.pin !== null}
                onDropPin={controller.dropPinAtCentre}
                pinCard={
                  state.pin ? (
                    <ClearPin ref={pinActions} onClear={controller.clearPin} />
                  ) : undefined
                }
                layers={hasLayers ? layers : undefined}
                intro=""
                privacyHref=""
                privacyNote={null}
                hasSearch={tools.has("search")}
                shortcuts={mountedShortcuts(tools)}
              />
            ) : null}
          </Sheet>
        ) : undefined
      }
    />
  );
}
