// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { privateElements } from "../map/src/lit/privateElements";

// Page tests start as a page that has run for a moment does, with the map's
// private elements loaded, so an announcement is spoken when it is made.
if (typeof window !== "undefined") {
  await privateElements.define();
}

afterEach(() => {
  window.history.replaceState(null, "", "/");
});
