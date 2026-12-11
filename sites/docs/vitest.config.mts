// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "@mapcairn/docs",
    environment: "node",
    include: [
      "scripts/**/*.test.ts",
      "src/**/*.test.ts",
      "plugins/**/*.test.ts",
      "workers/**/*.test.ts",
    ],
  },
});
