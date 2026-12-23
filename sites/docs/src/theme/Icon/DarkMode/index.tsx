// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

import { Moon } from "@phosphor-icons/react";
import type { Props } from "@theme/Icon/DarkMode";
import type { ReactNode } from "react";
import { ICON_SIZE, ICON_WEIGHT } from "../../../iconMetrics";

/** The dark-mode icon of the color-mode toggle, drawn with Phosphor. */
export default function IconDarkMode(props: Props): ReactNode {
  return <Moon size={ICON_SIZE} weight={ICON_WEIGHT} {...props} />;
}
