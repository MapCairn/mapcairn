// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { decidedPage, logoPage, mascotPage } from "./brand";

const meta = {
  title: "Brand",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

/** The decided logo: the mark, its small cut and the lockups, on every surface. */
export const Logo: Story = {
  name: "Logo",
  render: decidedPage,
};

/** The three logo directions explored before the decision, kept as history. */
export const LogoDirections: Story = {
  name: "Logo directions (history)",
  render: logoPage,
};

/** The three mascot concepts explored, none adopted, kept as history. */
export const MascotConcepts: Story = {
  name: "Mascot concepts (history)",
  render: mascotPage,
};
