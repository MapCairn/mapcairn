// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { buildThemeBootstrapScript } from "@mapcairn/core";
import { OFFERED_LANGUAGES } from "../i18n/hostLanguages";

/**
 * The inline pre-paint theme script that `server/Document.tsx` puts in the head. It is
 * the one place outside the `ThemeSource` adapter that resolves the theme,
 * and it is built by core so it cannot drift from it. It also sets `lang` from
 * the stored language and its direction when the host offers it.
 *
 * @remarks Its SHA-256 is allowed by the content security policy in
 *   `public/_headers` and `constants/securityHeaders.ts`.
 *   `inlineScripts.test.ts` hashes this exact string and checks both files,
 *   so any change here fails until the hash is updated in both. The script is
 *   made from the text of core functions, which the bundler can rewrite, so
 *   `inlineScriptsBuild.test.ts` also checks the pages the built bundle renders.
 */
export const THEME_BOOTSTRAP_SCRIPT =
  buildThemeBootstrapScript(OFFERED_LANGUAGES);
