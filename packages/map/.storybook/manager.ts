// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { addons } from "storybook/manager-api";
import { themeForScheme } from "./managerThemes";
import { onSystemSchemeChange, systemPrefersDark } from "./scheme";

addons.setConfig({ theme: themeForScheme(systemPrefersDark()) });

onSystemSchemeChange((prefersDark) => {
  addons.setConfig({ theme: themeForScheme(prefersDark) });
});
