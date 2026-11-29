// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import "@mapcairn/sdk/styles.css";
import "./page.css";
import { createFakeServices } from "@mapcairn/sdk";
import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";
import { hydrateRoot } from "react-dom/client";
import { App } from "./App";

/** What the check reads back from the page. */
interface Reports {
  /** The reason of each error `MapView` gave `onEngineError`. */
  engine: string[];
  /** Each mismatch or other error React recovered from while hydrating. */
  recoverable: string[];
}

declare global {
  interface Window {
    __reports: Reports;
  }
}

window.__reports = { engine: [], recoverable: [] };

/** The worker file, from Vite's own worker URL import, on the page's origin. */
async function loadWorkerUrl(): Promise<string> {
  const worker = await import(
    "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"
  );
  return worker.default;
}

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The page has no #root element.");
}
hydrateRoot(
  root,
  <App
    services={createFakeServices({
      createMapAdapter: () => createMapLibreMapAdapter({ loadWorkerUrl }),
    })}
    onEngineError={(error) => window.__reports.engine.push(error.reason)}
  />,
  {
    onRecoverableError: (error) =>
      window.__reports.recoverable.push(String(error)),
  },
);
