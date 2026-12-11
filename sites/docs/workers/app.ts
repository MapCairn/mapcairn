// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { AssetsFetcher } from "./docsIndex";
import { handleMcpRequest } from "./mcpEndpoint";

/**
 * The address of the MCP endpoint. `cloudflare.config.ts` routes only this
 * path to the Worker (`runWorkerFirst`), and `app.test.ts` keeps the two equal.
 */
export const MCP_PATH = "/mcp";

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
 * The documentation site's Worker. The static files answer every address
 * but {@link MCP_PATH} before the Worker runs; the Worker answers the MCP
 * endpoint and hands anything else that reaches it to the files.
 */
export default {
  fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname === MCP_PATH) {
      instanceAssets ??= env.ASSETS;
      return handleMcpRequest(request, instanceAssets);
    }
    return env.ASSETS.fetch(request);
  },
};
