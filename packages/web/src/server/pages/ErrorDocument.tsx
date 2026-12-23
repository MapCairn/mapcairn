/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ErrorPageKind } from "../../app/errorPageCopy";
import { siteTags } from "../../siteTags";
import type { OfferedCatalogs } from "../catalogs";
import { Document } from "../Document";
import type { PageAssets } from "../pageAssets";
import { ErrorPage } from "./ErrorPage";

/** Props for {@link ErrorDocument}. */
export interface ErrorDocumentProps {
  readonly kind: ErrorPageKind;
  readonly nonce: string;
  readonly assets: PageAssets;
  readonly catalogs: OfferedCatalogs;
}

/** The not-found and unexpected-error pages as a whole document, with the site's own tags. */
export function ErrorDocument({
  kind,
  nonce,
  assets,
  catalogs,
}: ErrorDocumentProps) {
  return (
    <Document nonce={nonce} tags={siteTags()} assets={assets}>
      <ErrorPage kind={kind} alternatives={catalogs.alternatives} />
    </Document>
  );
}
