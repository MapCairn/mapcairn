// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "@mapcairn/example-headless",
    environment: "node",
    exclude: ["**/node_modules/**", "**/dist/**"],
  },
});
