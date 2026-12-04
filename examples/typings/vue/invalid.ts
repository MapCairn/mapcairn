// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { GlobalComponents } from "vue";

type MapProps = InstanceType<GlobalComponents["mapcairn-map"]>["$props"];

export const props: MapProps = { zomm: 9 };
