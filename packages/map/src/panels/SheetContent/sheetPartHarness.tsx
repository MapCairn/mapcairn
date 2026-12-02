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
import { type Ref, useId } from "react";
import { type PinCardHandle, Sheet, useSheetFeed } from "../../chrome/Sheet";
import {
  type LayersPartProps,
  useLayersPart,
} from "../../layers/useLayersPart";
import { useMessages } from "../../services";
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
import { useShapesPart } from "../ShapesSection/useShapesPart";
import type { SheetContentProps } from "./sheetContentProps";
import { useSheetPartServices } from "./sheetPartServices";
import type { SheetParts } from "./sheetParts";
import { useSheetContentParts } from "./useSheetContentParts";

const noop = () => {};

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
  readonly pinCardRef?: Ref<PinCardHandle>;
}

/** The open sheet, holding the parts. */
function PartsSheet({ parts, section, pinCardRef }: PartsSheetProps) {
  const id = useId();
  const { t } = useMessages();
  const feed = useSheetFeed();
  return (
    <Sheet
      {...feed}
      id={id}
      open
      title={t("app.sheetTitle.mapOptions", {})}
      detent="half"
      onClose={noop}
      onDetentChange={noop}
      body={{ content: { parts, section } }}
      pinCardRef={pinCardRef}
    />
  );
}

/** What {@link SheetContent} is told: what the app tells the content, and the pin card's handle. */
export type SheetContentHarnessProps = SheetContentProps &
  Pick<PartsSheetProps, "pinCardRef">;

/** The sheet's content as the app draws it, in an open sheet. */
export function SheetContent({
  pinCardRef,
  ...props
}: SheetContentHarnessProps) {
  const parts = useSheetContentParts(props, useSheetPartServices());
  return (
    <PartsSheet parts={parts} section={props.section} pinCardRef={pinCardRef} />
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
      parts={{ basemap: basemapPart(props, useSheetPartServices().basemap) }}
    />
  );
}

/** The Pin section alone. */
export function PinPart({
  pinCardRef,
  ...props
}: PinPartProps & Pick<PartsSheetProps, "pinCardRef">) {
  return (
    <PartsSheet
      parts={{ pin: pinPart(props, useSheetPartServices().pin) }}
      pinCardRef={pinCardRef}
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
      parts={{ export: exportPart(props, useSheetPartServices().export) }}
    />
  );
}

/** The Settings section alone. */
export function SettingsPart(props: SettingsPartProps) {
  return (
    <PartsSheet
      parts={{ settings: settingsPart(props, useSheetPartServices().settings) }}
    />
  );
}

/** The Help section alone. */
export function HelpPart(props: HelpPartProps) {
  return (
    <PartsSheet
      parts={{ help: helpPart(props, useSheetPartServices().help) }}
    />
  );
}
