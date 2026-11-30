// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceImageFailed,
  announceImageSaved,
  type MapAdapter,
  type MapImageDrawing,
} from "@mapcairn/core";
import {
  type Ref,
  useContext,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { MapContext } from "../../host";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import { useMessages } from "../../services";
import { useAnnounce } from "../../ui/LiveRegion";
import type { HeadingLevel } from "../Section";
import { elementHost } from "../Section/Section.css";
import type { ExportSectionElement } from "./ExportSectionElement";
import { exportContent } from "./exportContent";
import { filenameFor, imageOptions, saveBlob } from "./saveImage";

/** Props for {@link ExportSection}. */
export interface ExportSectionProps {
  /**
   * The credits drawn along the bottom of the saved image, such as the
   * basemap's and those of the layers that are on (see `creditsLine`).
   */
  readonly credits?: string;
  /** Shapes drawn over the map, put into the image because the engine does not hold them. */
  readonly drawing?: MapImageDrawing;
  /** The heading level. Defaults to 3, below the sheet's h2 title. */
  readonly headingLevel?: HeadingLevel;
  /** Receives the heading element, so the sheet can move focus to the section it opens on. */
  readonly headingRef?: Ref<HTMLHeadingElement>;
}

/**
 * Saves the map as it looks now, with its layers and credits, as a PNG file.
 * The image is drawn in the browser from what the map has already loaded, so
 * nothing is requested or sent anywhere. A plain button, so it works from the
 * keyboard; the result is announced through the shared live region.
 *
 * @remarks Every failure is logged and announced assertively. The section is
 *   drawn by a private element (`ExportSectionElement`); this part keeps the
 *   map, the announcements and whether a save is under way, and hands the
 *   element its words and state.
 */
export function ExportSection({
  credits,
  drawing,
  headingLevel = 3,
  headingRef,
}: ExportSectionProps) {
  // Read optionally, so the section also renders outside a map (a test, a guide).
  const adapter = useContext(MapContext)?.adapter ?? null;
  const announce = useAnnounce();
  const messages = useMessages();
  const headingId = useId();
  const elements = useLoadedPrivateElements();
  const element = useRef<ExportSectionElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // The heading is inside the element, drawn by the time this effect runs. It
  // is handed over again only when it can be a different node: the elements
  // arriving, or a new level, which draws a new tag.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the elements arriving and the level are the triggers; the heading is read from the element as it is then.
  useImperativeHandle(
    headingRef,
    () => element.current?.heading ?? (null as unknown as HTMLHeadingElement),
    [elements.status, headingLevel],
  );
  // A new object would draw the section again on every commit, so the words
  // are rebuilt only when the catalogue changes.
  const content = useMemo(() => exportContent(messages), [messages]);

  const save = async (map: MapAdapter) => {
    setBusy(true);
    setFailed(false);
    try {
      const image = await map.toImage(imageOptions(credits, drawing));
      saveBlob(image, filenameFor(new Date()));
      announce(announceImageSaved(), { priority: "polite" });
    } catch (error) {
      console.error("The map image could not be saved.", error);
      setFailed(true);
      announce(announceImageFailed(), { priority: "assertive" });
    } finally {
      setBusy(false);
    }
  };

  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<ExportSectionElement>
      tag={elements.value.export}
      className={elementHost}
      elementRef={element}
      configure={(section) => {
        section.headingId = headingId;
        section.headingLevel = headingLevel;
        section.content = content;
        section.busy = busy;
        section.disabled = !adapter;
        section.failed = failed;
        section.save = adapter ? () => void save(adapter) : undefined;
      }}
    />
  );
}
