// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import "@mapcairn/theme/fonts.css";
import "../global.css";
import "../app/ErrorPage.css";
import "../parts/Button/Button.css";
import "../parts/Icon/Icon.css";
import { browserHostPage } from "../composition/browserHostPage";
import { startHostPage } from "../host/startHostPage";

/*
 * The not-found and error pages' one script: plain TypeScript, no framework.
 * It shows the page in the visitor's language and makes Reload reload. The
 * imports above bring the stylesheets of the classes the server writes into
 * the page (`server/pages/ErrorPage.tsx`).
 */
startHostPage(browserHostPage());
