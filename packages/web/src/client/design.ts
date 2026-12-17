// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import "@mapcairn/theme/fonts.css";
import "../global.css";
import "../designGuide/DesignGuide.css";
import "../designGuide/ExampleMap.css";
import "../designGuide/TwoMaps.css";
import "../app/Brand.css";
import "../parts/Icon/Icon.css";
import "../parts/SkipLink/SkipLink.css";
import "../parts/VisuallyHidden/VisuallyHidden.css";
import { browserDesignPage } from "../composition/browserDesignPage";
import { startDesignPage } from "../designGuide/startDesignPage";

/*
 * The style guide's script, for `/design` and `/design/two-maps`: plain
 * TypeScript, no framework. Only a development or e2e build has this entry
 * (`server/pageAssets.ts`). The imports above bring the stylesheets of the
 * classes the server writes into the page (`designGuide`).
 */
startDesignPage(browserDesignPage());
