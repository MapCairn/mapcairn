// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * Test support: the sheet, open, with one part alone or with the content the
 * app draws, read from the services and the map as the app reads them, so a
 * test of one section runs its real hook, binding and element inside the real
 * sheet. The section is composed, so a test that queries at once lets it draw
 * (`drawPendingElements`). The app never imports this.
 */

import type { SheetSection } from "@mapcairn/core";
import { type Ref, useContext, useId } from "react";
import { type ChromeState, createChromeSession } from "../../chrome/MapChrome";
import {
  useTestChromeLayout,
  useTestSheetFeed,
  WiredSheet,
} from "../../chrome/MapChrome/chromeTestHarness";
import type { SheetElement } from "../../chrome/Sheet/SheetElement";
import {
  type SheetServices,
  sheetServicesOf,
} from "../../element/sheetServices";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { MapContext } from "../../host";
import type { LayersInputs } from "../../layers/layersBinding";
import { type LayersPartValues, layersPart } from "../../layers/layersPart";
import {
  useMessages,
  usePreferences,
  useServices,
  useSettings,
} from "../../services";
import { StandInsContext } from "../../services/standIns";
import type { UseDraw } from "../../tools/DrawToolbar";
import {
  type BasemapPartProps,
  basemapPart,
} from "../BasemapPicker/basemapPart";
import { type ExportPartProps, exportPart } from "../ExportSection/exportPart";
import { type HelpPartProps, helpPart } from "../HelpSection/helpPart";
import { type PinPartProps, pinPart } from "../PinSection/pinPart";
import {
  type SettingsPartProps,
  settingsPart,
} from "../SettingsSection/settingsPart";
import type { ShapesInputs } from "../ShapesSection/shapesBinding";
import { shapesPart } from "../ShapesSection/shapesPart";
import { sheetContentParts } from "./sheetContentParts";
import type { SheetContentProps } from "./sheetContentProps";
import { sheetGeometryOf } from "./sheetGeometry";
import { useSheetPartServices } from "./sheetPartServices";
import type { SheetParts } from "./sheetParts";

const noop = () => {};

/** What the chrome measured, read from the test layout context, as the parts that keep clear of the sheet are handed it. */
function useSheetGeometry() {
  const { layout, viewport, panelEdge, mapKeyClearance } =
    useTestChromeLayout();
  const state: ChromeState = {
    ...createChromeSession().getState(),
    layout,
    width: viewport.width,
    height: viewport.height,
    panelEdge,
    mapKeyClearance: mapKeyClearance ?? null,
  };
  return sheetGeometryOf(state, useReadingDirection());
}

/** What the Layers section is told from outside, as a test gives it: the rest is read as the app reads it. */
export interface LayersPartProps
  extends Pick<LayersPartValues, "intro" | "onShowOnMap">,
    Partial<Pick<LayersPartValues, "formatters" | "showTurnOffAll">> {
  /** The layers state, from `useDataLayersOf`. Without it there is no part. */
  readonly layers?: LayersPartValues["layers"];
}

/** The map's engine, or null outside a map, so the sections also render there (a test, a guide). */
function useOptionalAdapter() {
  return useContext(MapContext)?.adapter ?? null;
}

/** The Layers part, with what the mount and the chrome hand the app's sheet read from the services, the map and the chrome. */
function useLayersPart(props: LayersPartProps): LayersInputs | undefined {
  const map = useOptionalAdapter();
  const { saver } = useSheetServices();
  const { reducedMotion, online } = usePreferences();
  const { geometry, mapKeyClearance } = useSheetGeometry();
  return layersPart({
    ...props,
    map,
    saver,
    reducedMotion,
    online,
    geometry,
    mapKeyClearance,
  });
}

/** The Shapes part for `draw`, with what the mount and the chrome hand the app's sheet read as it is read there. */
function useShapesPart(draw: UseDraw | undefined): ShapesInputs | undefined {
  const { settings } = useSettings();
  const map = useOptionalAdapter();
  const { geometry } = useSheetGeometry();
  const { canImport, canCopyLink } = useSheetServices();
  return shapesPart({
    draw,
    units: settings.units,
    canImport,
    canCopyLink,
    map,
    geometry,
  });
}

/** The sheet's services as the mount settles them, from the services and stand-ins in context. */
function useSheetServices(): SheetServices {
  return sheetServicesOf(useServices(), useContext(StandInsContext));
}

/**
 * Takes focus off the sheet's title, which has it as the sheet opens, so a
 * test of focus inside a section starts where a person who has gone elsewhere
 * would be.
 */
export function leaveTitle(): void {
  (document.activeElement as HTMLElement | null)?.blur();
}

/** What {@link PartsSheet} draws. */
interface PartsSheetProps {
  readonly parts: SheetParts;
  readonly section?: SheetSection;
  /** Receives the sheet's element, which can be asked to focus the Pin section's card. */
  readonly sheetRef?: Ref<SheetElement>;
}

/** The open sheet, holding the parts. */
function PartsSheet({ parts, section, sheetRef }: PartsSheetProps) {
  const id = useId();
  const { t } = useMessages();
  const feed = useTestSheetFeed();
  return (
    <WiredSheet
      {...feed}
      id={id}
      open
      title={t("app.sheetTitle.mapOptions", {})}
      detent="half"
      onClose={noop}
      onDetentChange={noop}
      body={{ content: { parts, section } }}
      elementRef={sheetRef}
    />
  );
}

/**
 * What {@link SheetContent} is told: what the app tells the content, with the
 * layers and the drawing as the hosts gave them (the parts are made here), and
 * the pin card's handle.
 */
export type SheetContentHarnessProps = Omit<
  SheetContentProps,
  "layersPart" | "shapesPart" | "imageShapes"
> &
  LayersPartProps & { readonly draw?: UseDraw } & Pick<
    PartsSheetProps,
    "sheetRef"
  >;

/** The sheet's content as the app draws it, in an open sheet. */
export function SheetContent({
  sheetRef,
  layers,
  draw,
  onShowOnMap,
  showTurnOffAll,
  intro,
  formatters,
  ...props
}: SheetContentHarnessProps) {
  const layersInputs = useLayersPart({
    layers,
    onShowOnMap,
    showTurnOffAll,
    intro,
    formatters,
  });
  const shapesInputs = useShapesPart(draw);
  const parts = sheetContentParts(
    {
      ...props,
      layersPart: layersInputs,
      shapesPart: shapesInputs,
      imageShapes: draw?.shapes,
    },
    useSheetPartServices(useOptionalAdapter()),
  );
  return (
    <PartsSheet parts={parts} section={props.section} sheetRef={sheetRef} />
  );
}

/** The Shapes section alone, as a map whose only sheet content is the drawing has it. */
export function ShapesContent({ draw }: { readonly draw: UseDraw }) {
  return <PartsSheet parts={{ shapes: useShapesPart(draw) }} />;
}

/** The Basemap section alone. */
export function BasemapPart(props: BasemapPartProps) {
  return (
    <PartsSheet
      parts={{
        basemap: basemapPart(
          props,
          useSheetPartServices(useOptionalAdapter()).basemap,
        ),
      }}
    />
  );
}

/** The Pin section alone. */
export function PinPart({
  sheetRef,
  ...props
}: PinPartProps & Pick<PartsSheetProps, "sheetRef">) {
  return (
    <PartsSheet
      parts={{
        pin: pinPart(props, useSheetPartServices(useOptionalAdapter()).pin),
      }}
      sheetRef={sheetRef}
    />
  );
}

/** The Layers section alone. */
export function LayersPart(props: LayersPartProps) {
  return <PartsSheet parts={{ layers: useLayersPart(props) }} />;
}

/** The Shapes section alone. */
export function ShapesPart({ draw }: { readonly draw: UseDraw }) {
  return <PartsSheet parts={{ shapes: useShapesPart(draw) }} />;
}

/** The Save image section alone. */
export function ExportPart(props: ExportPartProps) {
  return (
    <PartsSheet
      parts={{
        export: exportPart(
          props,
          useSheetPartServices(useOptionalAdapter()).export,
        ),
      }}
    />
  );
}

/** The Settings section alone. */
export function SettingsPart(props: SettingsPartProps) {
  return (
    <PartsSheet
      parts={{
        settings: settingsPart(
          props,
          useSheetPartServices(useOptionalAdapter()).settings,
        ),
      }}
    />
  );
}

/** The Help section alone. */
export function HelpPart(props: HelpPartProps) {
  return (
    <PartsSheet
      parts={{
        help: helpPart(props, useSheetPartServices(useOptionalAdapter()).help),
      }}
    />
  );
}
