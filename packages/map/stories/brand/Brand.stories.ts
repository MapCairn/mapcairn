// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { logoPage, mascotPage } from "./brand";

const meta = {
  title: "Brand (exploration)",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

/** The three logo directions, from 16 to 256 pixels on every surface. */
export const LogoDirections: Story = {
  name: "Logo directions",
  render: logoPage,
};

/** The three mascot concepts, with three poses for the stoneling. */
export const MascotConcepts: Story = {
  name: "Mascot concepts",
  render: mascotPage,
};
