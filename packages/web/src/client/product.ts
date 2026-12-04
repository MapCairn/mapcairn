// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import "../fonts/fonts.css";
import "../global.css";
import "../parts/Icon/Icon.css";
import "../app/Brand.css";
import "../product/ProductPage.css";
import "../product/SurveyArt.css";
import "../parts/SkipLink/SkipLink.css";
import "../parts/VisuallyHidden/VisuallyHidden.css";

/*
 * The product page's styles and nothing else: the page runs no script file
 * (its copy buttons and its old-link redirect are inline scripts, hashed in
 * the policy), so the Worker links this entry's stylesheets and never its
 * module. The imports bring in the classes the server writes into the page
 * (`product/ProductPage.tsx`), in the order the page needs them.
 */
