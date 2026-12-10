// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { colourPage } from "./colour";
import { elevationPage } from "./elevation";
import { focusPage } from "./focus";
import { iconsPage } from "./icons";
import { identityPage } from "./identity";
import { layersPage } from "./layers";
import { motionPage } from "./motion";
import { spacingPage } from "./spacing";
import { typographyPage } from "./typography";

const meta = {
  title: "Foundations",
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

/** A story that draws one page of the design system from the token objects. */
function foundation(name: string, render: () => HTMLElement): Story {
  return { name, render };
}

export const Colour = foundation("Colour", colourPage);
export const FocusRing = foundation("Focus ring", focusPage);
export const ElevationAndShape = foundation(
  "Elevation and shape",
  elevationPage,
);
export const Spacing = foundation("Spacing", spacingPage);
export const Typography = foundation("Typography", typographyPage);
export const Layers = foundation("Layers", layersPage);
export const Icons = foundation("Icons", iconsPage);
export const Motion = foundation("Motion", motionPage);
export const IdentityProposal = foundation("Identity (proposal)", identityPage);
