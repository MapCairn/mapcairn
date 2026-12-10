// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/// <reference types="vite/client" />
import { tokenValues } from "@mapcairn/theme";
// The face the reference host ships, read from the host's own installed font
// package and served from the workbench's own origin, so every story and docs
// page draws the real typeface with no other origin to allow.
import plexUrl from "../../web/node_modules/@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2?url";

/** The first family of the stack, as the stack writes it: the face the style sheet declares. */
const PLEX_FAMILY = tokenValues.fontFamily.split(",")[0] ?? "";

/** The weight range the variable face covers. */
const WEIGHT_RANGE = "100 700";

/** The id of the style element, so declaring the face twice adds it once. */
export const PLEX_FACE_ID = "workbench-plex-face";

/** Declares the Plex face from the local file, once for the page. */
export function declarePlexFace(): void {
  if (document.getElementById(PLEX_FACE_ID) !== null) {
    return;
  }
  const face = document.createElement("style");
  face.id = PLEX_FACE_ID;
  face.textContent = `@font-face { font-family: ${PLEX_FAMILY}; font-weight: ${WEIGHT_RANGE}; font-display: swap; src: url("${plexUrl}") format("woff2"); }`;
  document.head.append(face);
}
