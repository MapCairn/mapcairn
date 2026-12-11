// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { markdownCopyPath } from "../src/markdownLinks";
import type { AssetsFetcher } from "./docsIndex";

/** The type a Markdown copy is sent as. */
const MARKDOWN_TYPE = "text/markdown";

/** The header value of a Markdown copy's `Content-Type`. */
const MARKDOWN_CONTENT_TYPE = `${MARKDOWN_TYPE}; charset=utf-8`;

const HTML_TYPE = "text/html";

/**
 * The most media ranges of an `Accept` header that are read; later ones are
 * ignored. A browser sends under ten and an agent one or two, so the cap only
 * bounds the work a crafted header can ask for.
 */
export const MAX_MEDIA_RANGES = 16;

/** The weight a media range has when it gives none. */
const DEFAULT_WEIGHT = 1;

/** The methods whose answer is negotiated: a page is read, never changed. */
const NEGOTIATED_METHODS = new Set(["GET", "HEAD"]);

/** The weight of each media range of an `Accept` header, by its lower-case type. */
function weightsOf(accept: string): Map<string, number> {
  const weights = new Map<string, number>();
  for (const range of accept.split(",", MAX_MEDIA_RANGES)) {
    const [type = "", ...parameters] = range.split(";");
    const weight = parameters
      .map((parameter) => parameter.trim().toLowerCase())
      .find((parameter) => parameter.startsWith("q="));
    weights.set(
      type.trim().toLowerCase(),
      weight === undefined
        ? DEFAULT_WEIGHT
        : Math.max(0, Number(weight.slice("q=".length)) || 0),
    );
  }
  return weights;
}

/**
 * Whether a request asks for the Markdown copy of a page: it names
 * `text/markdown` with a weight above zero, and weighs it above `text/html`
 * (the weight `text/*` or `*` gives it when it is not named). A header that
 * names neither, such as a browser's or `*` alone, and a tie, get the page.
 * @param accept - The request's `Accept` header, or null when it has none.
 */
export function prefersMarkdown(accept: string | null): boolean {
  if (accept === null) {
    return false;
  }
  const weights = weightsOf(accept);
  const markdown = weights.get(MARKDOWN_TYPE) ?? 0;
  const html =
    weights.get(HTML_TYPE) ?? weights.get("text/*") ?? weights.get("*/*") ?? 0;
  return markdown > html;
}

/**
 * Whether a path is a page's address and not a file: it ends in a slash, or
 * its last part has no dot. A folder named for a version (`/changelog/0.1.0/`)
 * is a page, and the same address with no slash is not asked about (the files
 * redirect it to the one with a slash).
 * @param pathname - The path of a request URL.
 */
export function isPagePath(pathname: string): boolean {
  return (
    pathname.endsWith("/") ||
    !pathname.slice(pathname.lastIndexOf("/") + 1).includes(".")
  );
}

/**
 * A copy of an answer, whose headers can be changed, with `Vary: Accept` added
 * and each of the site's headers it does not already carry.
 */
function marked(
  response: Response,
  siteHeaders: Readonly<Record<string, string>>,
): Response {
  const answer = new Response(response.body, response);
  answer.headers.append("Vary", "Accept");
  for (const [name, value] of Object.entries(siteHeaders)) {
    if (!answer.headers.has(name)) {
      answer.headers.set(name, value);
    }
  }
  return answer;
}

/** The `Link` value that names a page's Markdown copy. */
function alternateLink(copyPath: string): string {
  return `<${copyPath}>; rel="alternate"; type="${MARKDOWN_TYPE}"`;
}

/** Whether an answer is a page that was found. */
function isFoundHtml(response: Response): boolean {
  return (
    response.status === 200 &&
    (response.headers.get("Content-Type") ?? "").includes(HTML_TYPE)
  );
}

/**
 * Answers a request for a page's address. The files answer it with the page;
 * when the request asks for Markdown ({@link prefersMarkdown}) and the page has
 * a copy, the copy answers instead. Both answers are marked `Vary: Accept`,
 * and a page that has a copy names it in a `Link` header. It looks at the
 * request's path and `Accept` header only: both answers are the files' own
 * bodies, passed on as streams and never read. Any other method, and any path
 * that is a file, goes to the files untouched. The platform applies `_headers`
 * to the files it serves, but it is not documented to apply them to an answer a
 * Worker returns, so each answer gets the site's security headers unless it
 * already has them.
 * @param request - The request.
 * @param assets - The built site's static files.
 * @param siteHeaders - The security headers every page carries.
 */
export async function respondToPage(
  request: Request,
  assets: AssetsFetcher,
  siteHeaders: Readonly<Record<string, string>> = {},
): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!NEGOTIATED_METHODS.has(request.method) || !isPagePath(pathname)) {
    return assets.fetch(request);
  }
  const copyPath = markdownCopyPath(pathname);
  const copyRequest = (method: string): Request =>
    new Request(new URL(copyPath, request.url), { method });
  if (prefersMarkdown(request.headers.get("Accept"))) {
    const copy = await assets.fetch(copyRequest(request.method));
    if (copy.ok) {
      const answer = marked(copy, siteHeaders);
      answer.headers.set("Content-Type", MARKDOWN_CONTENT_TYPE);
      return answer;
    }
    await copy.body?.cancel();
  }
  const page = await assets.fetch(request);
  const answer = marked(page, siteHeaders);
  if (isFoundHtml(page)) {
    const copy = await assets.fetch(copyRequest("HEAD"));
    if (copy.ok) {
      answer.headers.append("Link", alternateLink(copyPath));
    }
  }
  return answer;
}
