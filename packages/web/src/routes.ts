// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { RouteConfig } from "@react-router/dev/routes";

/**
 * The routes React Router still serves: none. The Worker renders every page
 * and file itself (`server/app.tsx`): the product page, the playground at
 * `/map`, the privacy page, the style guide in development and e2e builds, the
 * error-report endpoint and the text files. `server/reactRouterPaths.ts` lists
 * the paths handed to React Router, and a test keeps it equal to this table.
 * The root route remains until React Router is removed.
 */
export default [] satisfies RouteConfig;
