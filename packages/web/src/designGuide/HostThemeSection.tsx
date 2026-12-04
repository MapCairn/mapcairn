/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import * as styles from "./DesignGuide.css";
import { GuideSection } from "./GuideSection";

/** The test ids of the four probes: three for the scopes a host theme can take, and one that stays plain. */
export const PROBE_IDS = [
  "probe-green",
  "probe-brown",
  "probe-sage",
  "probe-plain",
] as const;

/**
 * One probe: an accent fill, a selected tint with its accent edge, and a
 * panel with the surface, text, font family and corners of the tokens, so a
 * scoped host theme shows in whichever of them it changes.
 */
function Probe({ testId }: { readonly testId: (typeof PROBE_IDS)[number] }) {
  return (
    <li class={styles.probe} data-testid={testId}>
      <span class={styles.probeAccent} data-probe="accent">
        Accent
      </span>
      <span class={styles.probeTint} data-probe="tint">
        Tint
      </span>
      <p class={styles.probePanel} data-probe="panel">
        Surface and text
      </p>
    </li>
  );
}

/**
 * Probes for the browser tests of a generated host theme (`theme-override`):
 * each draws the accent, the tint, the surface, the text, the font family and
 * the corners from the tokens, so a stylesheet linked for a scope reaches the
 * probe inside it and leaves the others alone.
 */
export function HostThemeSection() {
  return (
    <GuideSection
      id="host-themes"
      title="Host themes"
      intro="Four boxes that read the tokens, so a theme made by createThemeStylesheet shows in the box it is scoped to and in no other. The browser tests link the stylesheets of the host themes this site serves in development and test builds."
    >
      <ul class={styles.grid}>
        {PROBE_IDS.map((id) => (
          <Probe key={id} testId={id} />
        ))}
      </ul>
    </GuideSection>
  );
}
