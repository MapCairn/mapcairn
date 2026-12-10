// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { addons } from "storybook/manager-api";
import { create } from "storybook/theming/create";

/** The brand blue the site already uses; the one colour the manager takes from MapCairn. */
const BRAND_BLUE = "#0d70d4";

addons.setConfig({
  theme: create({
    base: "light",
    brandTitle: "MapCairn Storybook",
    colorPrimary: BRAND_BLUE,
    colorSecondary: BRAND_BLUE,
  }),
});
