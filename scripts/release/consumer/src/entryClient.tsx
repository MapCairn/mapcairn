// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import "./reset.css";
import "@mapcairn/theme/tokens.css";
import "@mapcairn/map/styles.css";
import "@mapcairn/adapter-maplibre/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The page has no #root element.");
}
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
