// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import "@mapcairn/theme/fonts.css";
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
