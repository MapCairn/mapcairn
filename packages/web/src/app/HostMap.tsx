// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { defineMapCairnElement, type MapCairnMapElement } from "@mapcairn/map";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { useHostMessageStore, useHostServices } from "../host/HostProvider";
import { createMapToolActions } from "../webmcp/mapToolActions";
import { useMapModelContextTools } from "../webmcp/useMapModelContextTools";
import { Brand } from "./Brand";
import { useReloadPage } from "./ErrorPage";
import { hasMapRegion, whenDrawn } from "./elementDrawn";
import {
  MAP_ABOUT,
  MAP_CREDITS_LINK,
  MAP_ENGINE_NOTICE,
  MAP_NOTES,
  MAP_REGION_ID,
  MAP_TOOLS,
  MAP_TOUR,
  PRIVACY_HREF,
  START_VIEW,
} from "./mapElementContent";
import "./mapElementJsx";
import { MapPlaceholder } from "./MapPlaceholder";
import { mapElement, mapStage } from "./shell.css";
import { useDocumentDirection } from "./useDocumentDirection";

/**
 * The playground's map: one `<mapcairn-map>` over the services the host built,
 * with the host's words, links and tour as plain data, the brand in the sheet
 * and the WebMCP tools of the map. The placeholder the server sent stays over it
 * until the element holds its map region, and goes before the browser paints,
 * so the two are never on screen together, nor neither of them.
 *
 * @remarks Render it only in the browser (see `ClientOnly`): the element draws
 *   from stored settings and device preferences the server cannot know, and it
 *   is defined here, before the first render, because React sets an object as a
 *   property only on an element that is already defined. The words are message
 *   keys, so a language the person chooses reaches them without drawing the
 *   map again. The button of the notice for a map that cannot run sends
 *   `mapcairn-notice-action`, and the page reloads, which is the page's to do.
 */
export function HostMap() {
  const services = useHostServices();
  const messageStore = useHostMessageStore();
  // The page owns the direction (`HostDocument` writes it from the language),
  // so the element is given it and writes none of its own.
  const direction = useDocumentDirection();
  useState(defineMapCairnElement);
  const elementRef = useRef<MapCairnMapElement | null>(null);
  const [element, setElement] = useState<MapCairnMapElement | null>(null);
  const attach = useCallback((node: MapCairnMapElement | null) => {
    elementRef.current = node;
    setElement(node);
  }, []);
  const [drawn, setDrawn] = useState(false);
  const reload = useReloadPage();
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    if (element === null) {
      return;
    }
    if (hasMapRegion(element)) {
      setDrawn(true);
      return;
    }
    // Before paint, so the placeholder and the map are never both there.
    return whenDrawn(element, () => flushSync(() => setDrawn(true)));
  }, [element]);

  useEffect(() => {
    if (element === null) {
      return;
    }
    const onAction = () => reloadRef.current();
    element.addEventListener("mapcairn-notice-action", onAction);
    return () =>
      element.removeEventListener("mapcairn-notice-action", onAction);
  }, [element]);

  const actions = useMemo(
    () => createMapToolActions(() => elementRef.current, services),
    [services],
  );
  useMapModelContextTools({ provider: services.search, ...actions });

  return (
    <div className={mapStage}>
      <mapcairn-map
        ref={attach}
        className={mapElement}
        dir={direction}
        region-id={MAP_REGION_ID}
        main-landmark
        {...START_VIEW}
        tools={MAP_TOOLS}
        services={services}
        messageStore={messageStore}
        notes={MAP_NOTES}
        privacyHref={PRIVACY_HREF}
        about={MAP_ABOUT}
        creditsLink={MAP_CREDITS_LINK}
        engineNotice={MAP_ENGINE_NOTICE}
        tour={MAP_TOUR}
      />
      {drawn ? null : <MapPlaceholder />}
      {element === null ? null : createPortal(<Brand />, element.brand)}
    </div>
  );
}
