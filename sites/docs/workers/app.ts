// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

import { EXPECTED_INLINE_SCRIPTS } from "../scripts/expectedInlineScripts";
import { siteResponseHeaders } from "../scripts/securityHeaders";
import type { AssetsFetcher } from "./docsIndex";
import { handleMcpRequest } from "./mcpEndpoint";
import { respondToPage } from "./pageNegotiation";

/**
 * The address of the MCP endpoint. `cloudflare.config.ts` routes this path to
 * the Worker (`runWorkerFirst`), and `app.test.ts` keeps the two equal.
 */
export const MCP_PATH = "/mcp";

/** The security headers a page answer carries, with the Content-Security-Policy that allows the pages' inline scripts. */
const PAGE_HEADERS = siteResponseHeaders(
  EXPECTED_INLINE_SCRIPTS.map(({ hash }) => hash),
);

/** The bindings `cloudflare.config.ts` gives the Worker. */
export interface Env {
  /** The built site's static files. */
  readonly ASSETS: AssetsFetcher;
}

/**
 * The assets binding of the first request to the endpoint, kept for the life
 * of the Worker instance. The index is read and prepared once for each
 * binding object (`docsIndexFor`), so passing this one object to every request
 * makes that once per instance, whatever object a later request's `env` holds.
 */
let instanceAssets: AssetsFetcher | undefined;

/**
 * The documentation site's Worker. The static files answer every file (the
 * hashed build assets, the Markdown copies, the `llms` files and the data
 * files) before the Worker runs. The Worker runs for {@link MCP_PATH}, which it
 * answers itself, and for a page's address, where it chooses between the page
 * and its Markdown copy by the request's `Accept` header
 * ({@link respondToPage}).
 */
export default {
  fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname === MCP_PATH) {
      instanceAssets ??= env.ASSETS;
      return handleMcpRequest(request, instanceAssets);
    }
    return respondToPage(request, env.ASSETS, PAGE_HEADERS);
  },
};
