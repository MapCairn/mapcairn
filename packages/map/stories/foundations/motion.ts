// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokenValues } from "@mapcairn/theme";
import * as styles from "./Foundations.css";
import { dataTable, make, page, section } from "./page";

/** A motion sample: a box with a dot, and a button that grows the dot or shrinks it again. */
function player(label: string, dotClasses: string): HTMLElement {
  const dot = make("span", dotClasses);
  const track = make("span", styles.track, dot);
  track.dataset.moved = "false";
  track.dataset.sample = "";
  const button = make("button", styles.play, `Play ${label}`);
  button.type = "button";
  button.setAttribute("aria-pressed", "false");
  button.addEventListener("click", () => {
    const moved = track.dataset.moved !== "true";
    track.dataset.moved = String(moved);
    button.setAttribute("aria-pressed", String(moved));
  });
  return make("span", undefined, button, track);
}

/** The motion page: the three durations, the easing, the spring and the reduced value. */
export function motionPage(): HTMLElement {
  const { motion } = tokenValues;
  const durations = ["fast", "base", "slow"] as const;
  return page(
    "Motion",
    "Animate transform and opacity only, with these durations and easing; each press of Play grows the dot or shrinks it again, and reduced motion makes it jump.",
    section(
      "Durations",
      dataTable({
        caption: "Motion durations with the easing",
        headers: ["Token", "Value", "Sample"],
        rows: durations.map((name) => [
          name,
          motion.duration[name],
          player(name, `${styles.dot} ${styles.dotDuration[name]}`),
        ]),
      }),
    ),
    section(
      "Easing",
      dataTable({
        caption: "Easing tokens",
        headers: ["Token", "Value", "Sample"],
        rows: [
          [
            "easing",
            motion.easing,
            player("easing", `${styles.dot} ${styles.dotDuration.slow}`),
          ],
          [
            "spring",
            motion.spring,
            player("spring", `${styles.dot} ${styles.dotSpring}`),
          ],
          [
            "durationReduced",
            motion.durationReduced,
            "Used for every duration under reduced motion",
          ],
        ],
      }),
    ),
  );
}
