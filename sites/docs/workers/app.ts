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
 * The documentation site's Worker. The static files answer every address
 * but {@link MCP_PATH} before the Worker runs; the Worker answers the MCP
 * endpoint and hands anything else that reaches it to the files.
 */
export default {
  fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname === MCP_PATH) {
      return handleMcpRequest(request, env.ASSETS);
    }
    return env.ASSETS.fetch(request);
  },
};
