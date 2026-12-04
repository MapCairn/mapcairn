/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { Hono } from "hono";
import { CLIENT_ERROR_REPORT_PATH } from "../constants/clientErrorReporting";
import { generateNonce } from "../constants/securityHeaders";
import {
  PLAYGROUND_PATH,
  PRIVACY_PATH,
  PRODUCT_PATH,
} from "../constants/siteConfig";
import { isDesignGuideEnabled } from "../designGuidePaths";
import { answerHealth, HEALTH_PATH } from "../healthCheck";
import { RELEASE } from "../product/releaseFacts.server";
import { describeServerError } from "../serverErrors";
import { offeredCatalogues } from "./catalogues";
import { answerClientErrorReport } from "./logError";
import { matchPath } from "./matchPath";
import { redirectMovedPage } from "./movedPages";
import type {
  DesignGuideEntryName,
  PageAssets,
  PageAssetsByEntry,
  PageEntryName,
} from "./pageAssets";
import { ErrorDocument } from "./pages/ErrorDocument";
import { MapDocument } from "./pages/MapDocument";
import { PrivacyDocument } from "./pages/PrivacyDocument";
import { ProductDocument } from "./pages/ProductDocument";
import { reactRouterPaths } from "./reactRouterPaths";
import { type JsxElement, renderDocument } from "./render";
import { pageResponse, withSecurityHeaders } from "./response";
import { TEXT_ROUTES, textResponse } from "./textRoutes";

/** What a group of pages that registers its own routes is given by {@link createApp}. */
export interface PageKit {
  /** The assets of a client entry, or a failure that names it when the build made none. */
  readonly assetsFor: (
    entry: PageEntryName | DesignGuideEntryName,
  ) => PageAssets;
  /** Renders a document element as the response of a page, with the page policy and this request's nonce. */
  readonly page: (
    element: (nonce: string) => JsxElement,
    status?: number,
  ) => Promise<Response>;
  /** The answer to a method a route does not serve: 405 with `Allow`. */
  readonly notAllowed: () => Response;
}

/**
 * Registers a group of routes on the app. The style guide is one: a
 * development or e2e build hands its registration to {@link createApp}, and a
 * production build hands none, so its code is never in the Worker.
 */
export type RegisterRoutes = (app: Hono, kit: PageKit) => void;

/** What {@link createApp} needs from the build and the platform. */
export interface AppDependencies {
  /** The client entries' assets, or null where the build made none (a misbuilt Worker, which fails each page request). */
  readonly pageAssets: PageAssetsByEntry | null;
  /** Answers a request for a path React Router still serves. */
  readonly reactRouter: (request: Request) => Promise<Response>;
  /** The build's mode (`production`, `development`, `e2e`), which decides whether the style guide is served. */
  readonly mode: string;
  /** The style guide's routes, which a build that does not serve it leaves out so the guide is not in its bundle. */
  readonly designGuide?: RegisterRoutes;
  /** Whether this is the Vite dev server, which the page policy is relaxed for. */
  readonly development: boolean;
}

/** The methods a page or file the Worker serves answers. */
const READ_METHODS = "GET, HEAD";

/** The one method the error report endpoint answers. */
const REPORT_METHOD = "POST";

const METHOD_NOT_ALLOWED = 405;
const NOT_FOUND = 404;
const SERVER_ERROR = 500;

/**
 * The Worker's app: it answers `/health`, redirects a page that has moved,
 * serves the pages (the product page, the privacy page) and text files it renders itself, hands React Router the
 * paths still on it (`reactRouterPaths`) and answers anything else with the
 * not-found page.
 *
 * @remarks Routes match as React Router did (`matchPath`): in any letter
 *   case and with or without a trailing slash, `/health` aside. Order matters. `/health` is answered first, so no redirect, nonce
 *   or not-found handling can reach it. A redirect carries no security headers,
 *   as before. Every other response gets `SECURITY_HEADERS` where it has none of
 *   its own, so a page's per-request policy survives. A path the Worker serves
 *   answers GET and HEAD and gives any other method a 405 with `Allow`; a 404
 *   and a 405 are expected answers and are not logged. A thrown error is the
 *   last-resort net: logged, and answered with the error page in 500 (or, if
 *   that cannot be drawn, with plain text). React Router's own `handleError`
 *   and `onError` log loader, action and render errors before they reach it.
 */
export function createApp(deps: AppDependencies): Hono {
  const app = new Hono({ getPath: matchPath });

  const assetsFor = (
    entry: PageEntryName | DesignGuideEntryName,
  ): PageAssets => {
    const assets = deps.pageAssets?.[entry];
    if (assets === undefined) {
      throw new Error(
        `The page assets of "${entry}" are missing from this build.`,
      );
    }
    return assets;
  };

  /** Renders a document element as the response of a page. */
  const page = async (
    element: (nonce: string) => JsxElement,
    status = 200,
  ): Promise<Response> => {
    const nonce = generateNonce();
    return pageResponse(await renderDocument(element(nonce)), {
      nonce,
      development: deps.development,
      status,
    });
  };

  const errorPage = async (
    kind: "not-found" | "unexpected",
    status: number,
  ): Promise<Response> => {
    const catalogues = await offeredCatalogues();
    return page(
      (nonce) => (
        <ErrorDocument
          kind={kind}
          nonce={nonce}
          assets={assetsFor("error")}
          catalogues={catalogues}
        />
      ),
      status,
    );
  };

  // Routes match on `matchPath`, so the check here keeps `/health` exact, as it was.
  app.all(HEALTH_PATH, (c) => {
    if (new URL(c.req.url).pathname !== HEALTH_PATH) {
      return c.notFound();
    }
    return withSecurityHeaders(answerHealth(c.req.raw));
  });

  app.use("*", async (c, next) => {
    const redirect = redirectMovedPage(c.req.raw);
    if (redirect) {
      return redirect;
    }
    await next();
  });

  app.use("*", async (c, next) => {
    await next();
    c.res = withSecurityHeaders(c.res);
  });

  const notAllowed = (allow: string) => () =>
    new Response(null, {
      status: METHOD_NOT_ALLOWED,
      headers: { Allow: allow },
    });

  app.get(PRODUCT_PATH, () =>
    page((nonce) => (
      <ProductDocument
        nonce={nonce}
        assets={assetsFor("product")}
        release={RELEASE}
      />
    )),
  );
  app.all(PRODUCT_PATH, notAllowed(READ_METHODS));

  app.get(PLAYGROUND_PATH, () =>
    page((nonce) => <MapDocument nonce={nonce} assets={assetsFor("map")} />),
  );
  app.all(PLAYGROUND_PATH, notAllowed(READ_METHODS));

  app.get(PRIVACY_PATH, async () => {
    const catalogues = await offeredCatalogues();
    return page((nonce) => (
      <PrivacyDocument
        nonce={nonce}
        assets={assetsFor("privacy")}
        catalogues={catalogues}
      />
    ));
  });
  app.all(PRIVACY_PATH, notAllowed(READ_METHODS));

  for (const route of TEXT_ROUTES) {
    app.get(route.path, () => textResponse(route));
    app.all(route.path, notAllowed(READ_METHODS));
  }

  app.post(CLIENT_ERROR_REPORT_PATH, (c) => answerClientErrorReport(c.req.raw));
  app.all(CLIENT_ERROR_REPORT_PATH, notAllowed(REPORT_METHOD));

  if (deps.designGuide !== undefined && isDesignGuideEnabled(deps.mode)) {
    deps.designGuide(app, {
      assetsFor,
      page,
      notAllowed: notAllowed(READ_METHODS),
    });
  }

  for (const path of reactRouterPaths()) {
    app.all(path, (c) => deps.reactRouter(c.req.raw));
  }

  app.notFound(async () => {
    try {
      return await errorPage("not-found", NOT_FOUND);
    } catch (error) {
      console.error(describeServerError(error));
      return new Response("Not Found", { status: NOT_FOUND });
    }
  });

  app.onError(async (error) => {
    console.error(describeServerError(error));
    try {
      return await errorPage("unexpected", SERVER_ERROR);
    } catch {
      return new Response("Internal Server Error", { status: SERVER_ERROR });
    }
  });

  return app;
}
