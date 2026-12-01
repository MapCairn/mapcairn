// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * Test support: the sheet's content with one part alone, read from the
 * services and the map as {@link SheetContent} reads it, so a test of one
 * section runs its real hook, binding and element. The section is composed, so
 * a test that queries at once lets it draw (`drawPendingElements`). The app
 * never imports this.
 */

import {
  type LayersPartProps,
  useLayersPart,
} from "../../layers/useLayersPart";
import type { UseDraw } from "../../tools/DrawToolbar";
import {
  type BasemapPartProps,
  useBasemapPart,
} from "../BasemapPicker/useBasemapPart";
import {
  type ExportPartProps,
  useExportPart,
} from "../ExportSection/useExportPart";
import { type HelpPartProps, useHelpPart } from "../HelpSection/useHelpPart";
import { type PinPartProps, usePinPart } from "../PinSection/usePinPart";
import {
  type SettingsPartProps,
  useSettingsPart,
} from "../SettingsSection/useSettingsPart";
import { useShapesPart } from "../ShapesSection/useShapesPart";
import { SheetFrame, type SheetFrameProps } from "./SheetFrame";

/** The Basemap section alone. */
export function BasemapPart(props: BasemapPartProps) {
  return <SheetFrame parts={{ basemap: useBasemapPart(props) }} />;
}

/** The Pin section alone. */
export function PinPart({
  pinCardRef,
  ...props
}: PinPartProps & Pick<SheetFrameProps, "pinCardRef">) {
  return (
    <SheetFrame parts={{ pin: usePinPart(props) }} pinCardRef={pinCardRef} />
  );
}

/** The Layers section alone. */
export function LayersPart(props: LayersPartProps) {
  return <SheetFrame parts={{ layers: useLayersPart(props) }} />;
}

/** The Shapes section alone. */
export function ShapesPart({ draw }: { readonly draw: UseDraw }) {
  return <SheetFrame parts={{ shapes: useShapesPart(draw) }} />;
}

/** The Save image section alone. */
export function ExportPart(props: ExportPartProps) {
  return <SheetFrame parts={{ export: useExportPart(props) }} />;
}

/** The Settings section alone. */
export function SettingsPart(props: SettingsPartProps) {
  return <SheetFrame parts={{ settings: useSettingsPart(props) }} />;
}

/** The Help section alone. */
export function HelpPart(props: HelpPartProps) {
  return <SheetFrame parts={{ help: useHelpPart(props) }} />;
}
