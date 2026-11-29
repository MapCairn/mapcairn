// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/sdk";
import { renderToString } from "react-dom/server";
import { App } from "./App";

/** The page's markup as a server draws it, on the SDK's fakes. */
export function render(): string {
  return renderToString(
    <App services={createFakeServices()} onEngineError={() => undefined} />,
  );
}
