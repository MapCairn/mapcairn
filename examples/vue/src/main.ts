// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import "@mapcairn/sdk/browser/styles.css";
import "./page.css";
// Registers <mapcairn-map>. It is imported before the app mounts, because an
// element that is not defined yet takes an object bound to it as text.
import "@mapcairn/sdk/browser/element";
import { createApp } from "vue";
import App from "./App.vue";

createApp(App).mount("#app");
