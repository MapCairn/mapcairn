// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { defineMapCairnElement } from "@mapcairn/map";
import { useState } from "react";
import { useDocumentDirection } from "../app/useDocumentDirection";
import "../app/mapElementJsx";
import { useHostMessageStore, useHostServices } from "../host/HostProvider";

/** The whole world, so the example needs no place to be drawn. */
const WORLD_VIEW = { latitude: 0, longitude: 0, zoom: 1 } as const;

/** The tools an example map offers, besides zoom, the compass, the credits and the scale. */
const EXAMPLE_TOOLS = "search";

/** Props for {@link ExampleMap}. */
export interface ExampleMapProps {
  /** Names this map, so its landmarks are told apart from those of another map on the page. */
  readonly label?: string;
  /** The class that gives the element the box it fills. */
  readonly className?: string;
}

/**
 * One `<mapcairn-map>` over the services the host built and the host's one
 * message store, as the style guide and the two-maps page draw it. It sets no
 * `main-landmark`, because both pages hold their own `main`.
 *
 * @remarks Render it only in the browser (see `ClientOnly`). The element is
 *   defined before the first render, because React sets an object as a
 *   property only on an element that is already defined.
 */
export function ExampleMap({ label, className }: ExampleMapProps) {
  const services = useHostServices();
  const messageStore = useHostMessageStore();
  const direction = useDocumentDirection();
  useState(defineMapCairnElement);
  return (
    <mapcairn-map
      className={className}
      dir={direction}
      label={label}
      tools={EXAMPLE_TOOLS}
      {...WORLD_VIEW}
      services={services}
      messageStore={messageStore}
    />
  );
}
