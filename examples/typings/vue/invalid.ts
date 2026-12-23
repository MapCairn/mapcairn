// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { GlobalComponents } from "vue";

type MapInstance = InstanceType<GlobalComponents["mapcairn-map"]>;

export const misspelledProperty: MapInstance["$props"] = { zomm: 9 };
export const wrongTheme: MapInstance["$props"] = { theme: "blue" };
export const wrongZoom: MapInstance["$props"] = { zoom: true };
export const wrongServices: MapInstance["$props"] = { services: 5 };
export const wrongAbout: MapInstance["$props"] = { about: "text" };

declare const emit: MapInstance["$emit"];

emit("mapcairn-clik", new CustomEvent("mapcairn-clik"));
emit("mapcairn-click", 5);
emit("mapcairn-error", new CustomEvent("mapcairn-error", { detail: "text" }));
