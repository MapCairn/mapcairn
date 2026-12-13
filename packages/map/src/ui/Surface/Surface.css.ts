// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { surfaceBlurStyle, tokens } from "@mapcairn/theme";
import { primitiveRecipe } from "../primitiveRecipe";

/**
 * The translucent, blurred surface every piece of floating chrome sits on.
 * The opaque fallback (no `backdrop-filter`, reduced transparency, more
 * contrast, forced colours) comes from the colour and blur tokens, so nothing
 * here branches on it. The border is transparent by default and painted by
 * the `chromeBorder` token where shape must stay visible.
 */
export const surface = primitiveRecipe({
  base: {
    ...surfaceBlurStyle,
    boxSizing: "border-box",
    border: `1px solid ${tokens.colour.chromeBorder}`,
    color: tokens.colour.text,
  },
  variants: {
    variant: {
      floating: { boxShadow: tokens.shadow.floating },
      raised: { backgroundColor: tokens.colour.surfaceRaised },
      flat: {},
    },
    radius: {
      pill: { borderRadius: tokens.radius.pill },
      control: { borderRadius: tokens.radius.control },
      sheet: { borderRadius: tokens.radius.sheet },
    },
  },
  defaultVariants: { variant: "floating", radius: "control" },
});
