// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { PIN_SCENARIOS as scenarios } from "./scenarios/panels";

const meta = {
  title: "Panels/Pin card",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const NoPin = scenarioStory(scenarios.NoPin);
export const PinDropped = scenarioStory(scenarios.PinDropped);
export const PinCopied = scenarioStory(scenarios.PinCopied);
export const CopyDenied = scenarioStory(scenarios.CopyDenied);
export const CopyUnsupported = scenarioStory(scenarios.CopyUnsupported);
export const CopyFailed = scenarioStory(scenarios.CopyFailed);
export const LookingUp = scenarioStory(scenarios.LookingUp);
export const AddressFound = scenarioStory(scenarios.AddressFound);
export const NoAddress = scenarioStory(scenarios.NoAddress);
export const AddressLookupFailed = scenarioStory(scenarios.AddressLookupFailed);
export const PinCleared = scenarioStory(scenarios.PinCleared);
