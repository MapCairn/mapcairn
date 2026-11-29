// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { ClientOnly } from "../app/ClientOnly";
import * as styles from "./DesignGuide.css";
import { ExampleMap } from "./ExampleMap";
import { GuideSection } from "./GuideSection";

/**
 * The map element, drawn with the tokens above: the one public part of the
 * interface, which the reference site's map is too. Its primitives are private,
 * so their states are shown and checked on the fixture page in `packages/map`.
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
      <div className={styles.mapBox}>
        <ClientOnly
          fallback={<p className={styles.caption}>Loading the map</p>}
        >
          <ExampleMap className={styles.mapElement} label="Example map" />
        </ClientOnly>
      </div>
    </GuideSection>
  );
}
