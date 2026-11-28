// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Services } from "@mapcairn/core";
import { MountMapError } from "./MountMapError";

/** The members of `Services` that are not optional. */
type RequiredMember = {
  [Member in keyof Services]-?: object extends Pick<Services, Member>
    ? never
    : Member;
}[keyof Services];

/** Typed so that a new required member of `Services` fails to compile until it is listed. */
const REQUIRED_MEMBERS: Readonly<Record<RequiredMember, true>> = {
  createMapAdapter: true,
  search: true,
  location: true,
  settings: true,
  clipboard: true,
  fileSaver: true,
  url: true,
  theme: true,
  messages: true,
  preferences: true,
  layers: true,
  layerSource: true,
};

/**
 * The services as the whole of `Services`, once each required member is a
 * property of the object itself, because the map copies it. A member is not
 * checked in depth.
 *
 * @throws MountMapError naming every member that is missing.
 */
export function requireServices(provided: Partial<Services>): Services {
  const missing = (Object.keys(REQUIRED_MEMBERS) as RequiredMember[]).filter(
    (member) => !(Object.hasOwn(provided, member) && provided[member]),
  );
  if (missing.length > 0) {
    throw new MountMapError(
      "invalid-option",
      `services is missing ${missing.join(", ")}. Pass the whole of Services, with each required member as a property of the object itself.`,
    );
  }
  return provided as Services;
}
