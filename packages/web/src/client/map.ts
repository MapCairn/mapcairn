// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import "../fonts/fonts.css";
import "../global.css";
import "../app/Brand.css";
import "../app/NoScriptNotice.css";
import "../app/shell.css";
import "../parts/SkipLink/SkipLink.css";
import "../parts/VisuallyHidden/VisuallyHidden.css";
import { browserMapPage } from "../composition/browserMapPage";
import { startMapPage } from "../host/startMapPage";

/*
 * The playground's one script: plain TypeScript, no framework. The imports
 * above bring the stylesheets of the classes the server writes into the page
 * (`server/pages/MapDocument.tsx`); the map's own stylesheets arrive with the
 * map package.
 */
startMapPage(browserMapPage());
