/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  EXAMPLE_MAP_ATTRIBUTE,
  EXAMPLE_MAP_LABEL_ATTRIBUTE,
} from "../host/pageMarkup";
import * as styles from "./DesignGuide.css";
import { GuideSection } from "./GuideSection";

/**
 * The map element, drawn with the tokens above: the one public part of the
 * interface, which the reference site's map is too. Its primitives are private,
 * so their states are shown and checked on the fixture page in `packages/map`.
 * The box holds its loading text until the page's script draws the element.
 */
export function MapSection() {
  return (
    <GuideSection
      id="map"
      title="Map element"
      intro={
        <>
          The <code>&lt;mapcairn-map&gt;</code> element, drawn with these tokens
          in the page theme. The map and its chrome are the element's own: this
          page sets only its services, its message store and its view.
        </>
      }
    >
      <div
        class={styles.mapBox}
        data-testid="map-box"
        {...{
          [EXAMPLE_MAP_ATTRIBUTE]: "",
          [EXAMPLE_MAP_LABEL_ATTRIBUTE]: "Example map",
        }}
      >
        <p class={styles.caption}>Loading the map</p>
      </div>
    </GuideSection>
  );
}
