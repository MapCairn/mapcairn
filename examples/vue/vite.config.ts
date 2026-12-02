// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

// An outside app's whole build setup for the element: the Vue plugin, told that
// `mapcairn-map` is a custom element and not a component Vue should resolve.
// Nothing else is needed for the styles or the engine's worker.
export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: { isCustomElement: (tag) => tag === "mapcairn-map" },
      },
    }),
  ],
});
