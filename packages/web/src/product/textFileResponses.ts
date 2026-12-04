// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { llmsFullText, llmsText } from "./llmsText";
import { productMarkdown } from "./productMarkdown";

/**
 * The text of each generated file, built afresh at each call so a test that
 * changes what the generators read sees it. The Worker serves the same
 * generators' output from `server/textRoutes.ts`, built once.
 */
export const markdownLoader = (): Response => new Response(productMarkdown());

/** `llms.txt` as a response, built afresh at each call. */
export const llmsLoader = (): Response => new Response(llmsText());

/** `llms-full.txt` as a response, built afresh at each call. */
export const fullLoader = (): Response => new Response(llmsFullText());
