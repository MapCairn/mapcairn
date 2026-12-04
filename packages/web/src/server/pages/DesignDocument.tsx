/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { PageTag } from "../../buildPageMeta";
import { DesignGuide } from "../../designGuide/DesignGuide";
import { TwoMaps } from "../../designGuide/TwoMaps";
import { Document } from "../Document";
import type { PageAssets } from "../pageAssets";

/** Keeps a style guide page out of search engines. */
const NOINDEX: PageTag = { name: "robots", content: "noindex" };

/** The style guide's title and the tag that keeps it out of search engines. */
export const DESIGN_TAGS: readonly PageTag[] = [
  { title: "Design system | MapCairn" },
  NOINDEX,
];

/** The two-maps page's title and the tag that keeps it out of search engines. */
export const TWO_MAPS_TAGS: readonly PageTag[] = [
  { title: "Two maps | MapCairn" },
  NOINDEX,
];

/** Props for the style guide's documents. */
export interface DesignDocumentProps {
  readonly nonce: string;
  readonly assets: PageAssets;
}

/** The living style guide at `/design`, as a whole document. */
export function DesignDocument({ nonce, assets }: DesignDocumentProps) {
  return (
    <Document nonce={nonce} tags={DESIGN_TAGS} assets={assets}>
      <DesignGuide />
    </Document>
  );
}

/** Props for {@link TwoMapsDocument}. */
export interface TwoMapsDocumentProps extends DesignDocumentProps {
  /** Whether to leave the maps without a `label`. */
  readonly unlabelled: boolean;
}

/** The page with two maps at `/design/two-maps`, as a whole document. */
export function TwoMapsDocument({
  nonce,
  assets,
  unlabelled,
}: TwoMapsDocumentProps) {
  return (
    <Document nonce={nonce} tags={TWO_MAPS_TAGS} assets={assets}>
      <TwoMaps unlabelled={unlabelled} />
    </Document>
  );
}
