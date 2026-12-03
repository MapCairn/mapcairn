// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { StatusMessage } from "../ui";
import { type BannerInputs, bannerOf } from "./bannerChoice";

/** What {@link MountedBanners} reads and changes. */
export type MountedBannersProps = BannerInputs;

/**
 * The status banner of the bottom centre, drawn as a `StatusMessage` from what
 * `bannerOf` chooses, keyed so a different banner starts afresh.
 */
export function MountedBanners(props: MountedBannersProps) {
  const banner = bannerOf(props);
  return banner ? <StatusMessage key={banner.key} {...banner.props} /> : null;
}
