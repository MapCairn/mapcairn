// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import "../fonts/fonts.css";
import "../global.css";
import "../app/PrivacyPage.css";
import "../parts/VisuallyHidden/VisuallyHidden.css";
import { browserHostPage } from "../composition/browserHostPage";
import { startHostPage } from "../host/startHostPage";

/*
 * The privacy page's one script: plain TypeScript, no framework. The imports
 * above bring the stylesheets of the classes the server writes into the page
 * (`server/pages/PrivacyPage.tsx`), in the order the page needs them.
 */
startHostPage(browserHostPage());
