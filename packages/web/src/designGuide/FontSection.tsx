/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

import * as styles from "./DesignGuide.css";
import { FONT_PROBE_TEXT } from "./fontGate";
import {
  GATE_ICON_ATTRIBUTE,
  GATE_ICON_PATHS,
  GATE_MESSAGE_ATTRIBUTE,
  gateMessage,
} from "./fontGateView";
import { GuideSection } from "./GuideSection";
import { PathIcon } from "./PathIcon";

/**
 * The font specimen and the font gate. The gate's element carries
 * `data-font-loaded` (`pending`, then `true` or `false` once the page's script
 * has the result of the check), which the e2e suite waits on, and says the
 * result in words.
 */
export function FontSection() {
  return (
    <GuideSection
      id="font"
      title="Font"
      intro="The check loads both weights through the font loading API, confirms them with document.fonts.check, then measures the probe text against the metric-matched fallback. Plex is rendering only if the widths differ."
    >
      <p
        class={styles.fontGate}
        data-testid="font-gate"
        data-font-loaded="pending"
      >
        <span {...{ [GATE_ICON_ATTRIBUTE]: "" }}>
          <PathIcon path={GATE_ICON_PATHS.pending} />
        </span>
        <span {...{ [GATE_MESSAGE_ATTRIBUTE]: "" }}>{gateMessage(null)}</span>
      </p>
      <div class={styles.card}>
        <span class={styles.caption}>Probe text, regular</span>
        <p class={`${styles.specimen} ${styles.regular}`}>{FONT_PROBE_TEXT}</p>
        <span class={styles.caption}>Probe text, semibold</span>
        <p class={`${styles.specimen} ${styles.semibold}`}>{FONT_PROBE_TEXT}</p>
      </div>
    </GuideSection>
  );
}
