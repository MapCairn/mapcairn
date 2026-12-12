// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Props } from "@theme/Logo";
import type { ReactNode } from "react";
import { BrandMark } from "../../components/BrandMark";
import { HOME_HREF } from "../../headerLinks";

/** The brand's name, set beside the mark. */
const BRAND_NAME = "MapCairn";

/**
 * The brand lockup in the navbar: the cairn and the name, linking to the
 * reference site's front page, the product page (on another origin, so its
 * full address), as the product page's own header does.
 */
export default function Logo({
  imageClassName,
  titleClassName,
  ...rest
}: Props): ReactNode {
  return (
    <a href={HOME_HREF} {...rest}>
      <BrandMark />
      <b className={titleClassName}>{BRAND_NAME}</b>
    </a>
  );
}
