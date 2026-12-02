// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import "@mapcairn/theme/tokens.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ComponentStates } from "./ComponentStates";
import * as styles from "./fixture.css";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The fixture page has no root element.");
}

createRoot(root).render(
  <StrictMode>
    <main className={styles.main} data-testid="component-states">
      <h1 className={styles.title}>Component states</h1>
      <p className={styles.prose}>
        Every primitive of the map interface in every state it has, drawn from
        the package's source. This page exists only for the browser tests in
        packages/map/e2e.
      </p>
      <section aria-labelledby="components-title" className={styles.section}>
        <h2 id="components-title" className={styles.title}>
          Components
        </h2>
        <ComponentStates />
      </section>
    </main>
  </StrictMode>,
);
