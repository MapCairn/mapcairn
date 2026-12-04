/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ErrorPageKind } from "../../app/errorPageCopy";
import { siteTags } from "../../siteTags";
import type { OfferedCatalogues } from "../catalogues";
import { Document } from "../Document";
import type { PageAssets } from "../pageAssets";
import { ErrorPage } from "./ErrorPage";

/** Props for {@link ErrorDocument}. */
export interface ErrorDocumentProps {
  readonly kind: ErrorPageKind;
  readonly nonce: string;
  readonly assets: PageAssets;
  readonly catalogues: OfferedCatalogues;
}

/** The not-found and unexpected-error pages as a whole document, with the site's own tags. */
export function ErrorDocument({
  kind,
  nonce,
  assets,
  catalogues,
}: ErrorDocumentProps) {
  return (
    <Document nonce={nonce} tags={siteTags()} assets={assets}>
      <ErrorPage
        kind={kind}
        messages={catalogues.main}
        alternatives={catalogues.alternatives}
      />
    </Document>
  );
}
