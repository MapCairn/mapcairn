// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Services } from "@mapcairn/core";
import { defineMapCairnElement } from "@mapcairn/map";
import { useState } from "react";
import { createExampleServices } from "./exampleServices";
import { EXAMPLE_THEMES, type ExampleTheme } from "./exampleThemes";
import "./mapElementJsx";

// The element is defined before anything renders, because React sets an object
// as a property only on an element that is already defined.
defineMapCairnElement();

const NOTES = {
  privacy:
    "This example runs on the SDK's scripted fakes. Search looks only at a short list of invented places held in the page, and nothing is sent to any service.",
};
/** What each map shows. Zoom, the compass, the credits and the scale are always there. */
const TOOLS = "search layers draw locate settings";
const START = { latitude: 57.05, longitude: -3.65, zoom: 11 };

/**
 * The whole example: the services, built once per mount and never at module
 * scope, and two maps that share them. Each map sits in a wrapper that carries
 * the class its theme is scoped to (`exampleThemes.ts`); `data-theme` is read
 * from the document element, which the one theme setting writes, so light and
 * dark are one choice for the page. The page holds the one `main` landmark, and
 * each map is named by its theme's title (the element's `label`), so no two
 * landmarks share a name.
 */
export function ExampleApp() {
  const [services] = useState(createExampleServices);
  return (
    <main className="maps">
      {EXAMPLE_THEMES.map((theme) => (
        <div
          key={theme.className}
          data-testid={theme.className}
          className={`themed-map ${theme.className}`}
        >
          <ExampleMap theme={theme} services={services} />
        </div>
      ))}
    </main>
  );
}

interface ExampleMapProps {
  /** The theme whose wrapper this map sits in; its class names the map. */
  readonly theme: ExampleTheme;
  /** The services both maps share. */
  readonly services: Services;
}

/** One `<mapcairn-map>`, drawn in the theme's wrapper over the services both maps share. */
function ExampleMap({ theme, services }: ExampleMapProps) {
  return (
    <mapcairn-map
      label={theme.title}
      region-id={theme.className}
      tools={TOOLS}
      services={services}
      notes={NOTES}
      {...START}
    />
  );
}
