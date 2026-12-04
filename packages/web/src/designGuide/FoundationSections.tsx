/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { tokenValues } from "@mapcairn/theme";
import { Brand } from "../server/Brand";
import { APP_ICONS, appIconPath } from "./appIcons";
import * as styles from "./DesignGuide.css";
import { GuideSection } from "./GuideSection";
import {
  type ContrastRow,
  colourRoleRows,
  contrastRows,
  formatRatio,
  type PairResult,
} from "./guideData";
import { PathIcon } from "./PathIcon";

const { typeScale, fontWeight, space, inset, radius, themeValues, motion } =
  tokenValues;

/** Converts a rem size to CSS pixels at the default root size, for display. */
function remToPx(rem: string): string {
  return `${Number.parseFloat(rem) * 16}px`;
}

/** A ratio and Pass or Fail, in words and with an icon, never colour alone. */
export function Verdict({ result }: { readonly result: PairResult }) {
  return (
    <span class={styles.result}>
      <span>{formatRatio(result.ratio)}</span>
      <span
        class={`${styles.verdict} ${result.passes ? styles.pass : styles.fail}`}
      >
        <PathIcon path={appIconPath(result.passes ? "Check" : "Warning")} />
        {result.passes ? "Pass" : "Fail"}
      </span>
    </span>
  );
}

/** How a role's pair reads on its card: both ratios and the minimum. */
export function pairSummary(pair: ContrastRow): string {
  const verdict = pair.light.passes && pair.dark.passes ? "pass" : "fail";
  return `${pair.label}: ${formatRatio(pair.light.ratio)} light, ${formatRatio(pair.dark.ratio)} dark, needs ${pair.minimum}:1, ${verdict}`;
}

/** Every colour role: light and dark swatches, hex values and its pair. */
export function ColourSection() {
  return (
    <GuideSection
      id="colour"
      title="Colour"
      intro="Components use these roles and never a ramp step. Each card paints the role in light and dark over that theme's map background, so the translucent surfaces show as they do over the map."
    >
      <ul class={styles.grid}>
        {colourRoleRows().map((row) => (
          <li
            key={row.role}
            class={styles.card}
            data-testid={`colour-${row.role}`}
          >
            <code class={styles.cardName}>{row.role}</code>
            <div class={styles.swatchPair} aria-hidden="true">
              <div data-theme="light" class={styles.swatchFrame}>
                <span class={styles.swatch[row.role]} />
              </div>
              <div data-theme="dark" class={styles.swatchFrame}>
                <span class={styles.swatch[row.role]} />
              </div>
            </div>
            <dl class={`${styles.facts} ${styles.caption}`}>
              <dt class={styles.factTerm}>Light</dt>
              <dd class={styles.factValue}>{row.lightHex}</dd>
              <dt class={styles.factTerm}>Dark</dt>
              <dd class={styles.factValue}>{row.darkHex}</dd>
              <dt class={styles.factTerm}>Pair</dt>
              <dd class={styles.factValue}>
                {row.pair ? pairSummary(row.pair) : row.exempt}
              </dd>
            </dl>
          </li>
        ))}
      </ul>
    </GuideSection>
  );
}

/** The contrast table: every enforced pair, measured in both themes. */
export function ContrastSection() {
  return (
    <GuideSection
      id="contrast"
      title="Contrast"
      intro="Measured with the theme package's contrast maths. A translucent surface is flattened over pure white, pure black and Fiord's mid-dark land and the worst result is shown; map overlays are measured on every representative basemap, passing when the mark or its halo clears 3:1. Text needs 4.5:1 and icons, control edges and focus rings need 3:1 (WCAG 2.2 AA)."
    >
      <table class={styles.table} data-testid="contrast-table">
        <caption class={styles.tableCaption}>
          Contrast of every enforced colour pair
        </caption>
        <thead>
          <tr>
            <th scope="col" class={styles.headCell}>
              Pair
            </th>
            <th scope="col" class={styles.headCell}>
              Needs
            </th>
            <th scope="col" class={styles.headCell}>
              Light
            </th>
            <th scope="col" class={styles.headCell}>
              Dark
            </th>
          </tr>
        </thead>
        <tbody>
          {contrastRows().map((row) => (
            <tr key={row.id} data-testid={`contrast-${row.id}`}>
              <th scope="row" class={styles.cell}>
                {row.label}
              </th>
              <td class={styles.cell}>{row.minimum}:1</td>
              <td class={styles.cell}>
                <Verdict result={row.light} />
              </td>
              <td class={styles.cell}>
                <Verdict result={row.dark} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </GuideSection>
  );
}

/** Sample copy for the type scale, written the way the app writes. */
const TYPE_SAMPLES: Record<keyof typeof typeScale, string> = {
  display: "Map applications for the public",
  title: "Cape Town, Western Cape",
  large: "Drop a pin at the map centre",
  body: "Search places, compare basemaps and measure distances or areas.",
  small: "Map data from OpenStreetMap contributors",
};

/** Figures for the tabular numbers sample, so the columns can be compared. */
const FIGURES = ["1,111.1 km", "8,808.8 km", "-33.9249, 18.4241"];

/** The type scale with real copy, both weights and tabular figures. */
export function TypeSection() {
  const steps = Object.entries(typeScale).reverse() as [
    keyof typeof typeScale,
    (typeof typeScale)[keyof typeof typeScale],
  ][];
  return (
    <GuideSection
      id="type"
      title="Type"
      intro="IBM Plex Sans only, at weights 400 and 600. Sizes are in rem so they follow the reader's font size, and nothing is smaller than 13px."
    >
      <ul class={`${styles.list} ${styles.stack}`}>
        {steps.map(([name, step]) => (
          <li key={name} class={styles.card} data-testid={`type-${name}`}>
            <span class={styles.caption}>
              <code>{name}</code>: {remToPx(step.size)} ({step.size}), line
              height {step.lineHeight}, tracking {step.tracking}
            </span>
            <p class={`${styles.typeSample[name]} ${styles.regular}`}>
              {TYPE_SAMPLES[name]}
            </p>
            <p class={`${styles.typeSample[name]} ${styles.semibold}`}>
              {TYPE_SAMPLES[name]}
            </p>
          </li>
        ))}
      </ul>
      <div class={styles.grid}>
        <div class={styles.card}>
          <h3 class={styles.subTitle}>Weights</h3>
          <p class={styles.regular}>
            Regular, {fontWeight.regular}: body text and values.
          </p>
          <p class={styles.semibold}>
            Semibold, {fontWeight.semibold}: headings, labels and buttons.
          </p>
        </div>
        <div class={styles.card}>
          <h3 class={styles.subTitle}>Tabular numbers</h3>
          <div class={styles.swatchPair}>
            <div class={styles.stack}>
              <span class={styles.caption}>Proportional</span>
              {FIGURES.map((figure) => (
                <span key={figure} class={styles.proportional}>
                  {figure}
                </span>
              ))}
            </div>
            <div class={styles.stack}>
              <span class={styles.caption}>Tabular</span>
              {FIGURES.map((figure) => (
                <span key={figure} class={styles.figures}>
                  {figure}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </GuideSection>
  );
}

/** The spacing scale and the screen inset, as bars as wide as each token. */
export function SpacingSection() {
  const steps = Object.entries({ ...space, inset }) as [
    keyof typeof styles.spaceBar,
    string,
  ][];
  return (
    <GuideSection
      id="spacing"
      title="Spacing"
      intro="Gaps, padding and margins come from this scale. The inset is the distance from the screen edge to floating chrome."
    >
      <ul class={`${styles.list} ${styles.stack}`}>
        {steps.map(([name, value]) => (
          <li key={name} class={styles.spaceRow}>
            <span>
              <code>{name}</code> <span class={styles.caption}>{value}</span>
            </span>
            <span class={styles.spaceBar[name]} aria-hidden="true" />
          </li>
        ))}
      </ul>
    </GuideSection>
  );
}

/** Corner radii by role. */
export function RadiiSection() {
  return (
    <GuideSection
      id="radii"
      title="Radii"
      intro="One radius per role. Fully circular elements use round."
    >
      <ul class={styles.narrowGrid}>
        {(Object.entries(radius) as [keyof typeof radius, string][]).map(
          ([name, value]) => (
            <li key={name} class={styles.iconTile}>
              <span class={styles.radiusBox[name]} aria-hidden="true" />
              <code>{name}</code>
              <span class={styles.caption}>{value}</span>
            </li>
          ),
        )}
      </ul>
    </GuideSection>
  );
}

/** The two elevation shadows. */
export function ElevationSection() {
  const uses = {
    floating: "Control groups, the search pill and messages",
    sheet: "The bottom sheet and side panel",
  } as const;
  return (
    <GuideSection
      id="elevation"
      title="Elevation"
      intro="Two shadows, each with light and dark values. Floating elements have no border; hairlines appear only inside lists and between grouped controls."
    >
      <ul class={styles.elevationGrid}>
        {(Object.keys(themeValues.light.shadow) as (keyof typeof uses)[]).map(
          (name) => (
            <li key={name} class={styles.elevationBox[name]}>
              <span class={styles.stack}>
                <code>{name}</code>
                <span class={styles.caption}>{uses[name]}</span>
              </span>
            </li>
          ),
        )}
      </ul>
    </GuideSection>
  );
}

/** Motion durations, the easing curve and the reduced-motion value. */
export function MotionSection() {
  const rows: [string, string, string][] = [
    ["fast", motion.duration.fast, "Hover and press feedback"],
    ["base", motion.duration.base, "Popovers, toasts and fades"],
    ["slow", motion.duration.slow, "The sheet moving between detents"],
    ["easing", motion.easing, "Every transition except the sheet"],
    ["spring", motion.spring, "The sheet only"],
    [
      "reduced",
      motion.durationReduced,
      "Every duration when reduced motion is on",
    ],
  ];
  return (
    <GuideSection
      id="motion"
      title="Motion"
      intro="Only transform and opacity animate. With reduced motion every duration drops to almost nothing, including the map's own animation."
    >
      <table class={styles.table}>
        <caption class={styles.tableCaption}>Motion tokens</caption>
        <thead>
          <tr>
            <th scope="col" class={styles.headCell}>
              Token
            </th>
            <th scope="col" class={styles.headCell}>
              Value
            </th>
            <th scope="col" class={styles.headCell}>
              Used for
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, value, use]) => (
            <tr key={name}>
              <th scope="row" class={styles.cell}>
                <code>{name}</code>
              </th>
              <td class={`${styles.cell} ${styles.caption}`}>{value}</td>
              <td class={styles.cell}>{use}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </GuideSection>
  );
}

/** The named z layers, drawn bottom to top. */
export function LayersSection() {
  return (
    <GuideSection
      id="layers"
      title="Z layers"
      intro="Components name a layer and never write a number. The list reads top to bottom as the layers stack on screen."
    >
      <ol class={styles.layerList}>
        {tokenValues.zLayerOrder.map((name) => (
          <li key={name} class={styles.layerItem} data-layer={name}>
            <code>{name}</code>
            <span class={styles.caption}>{tokenValues.zIndex[name]}</span>
          </li>
        ))}
      </ol>
    </GuideSection>
  );
}

/** The brand lockup as the side menus show it, above the panel title. */
export function BrandSection() {
  return (
    <GuideSection
      id="brand"
      title="Brand"
      intro="The decorative mark and name at the top of the sheet and side panel, in a row above the title. The stones take the accent and the halo the map halo role, so it reads on the panel surface in both themes. The bottom sheet leaves the row out at its peek detent."
    >
      <div class={styles.brandRow}>
        <Brand />
      </div>
    </GuideSection>
  );
}

/** Every Phosphor icon the app imports, drawn through `Icon`. */
export function IconsSection() {
  return (
    <GuideSection
      id="icons"
      title="Icons"
      intro="Phosphor only, drawn at 24px in one weight through the Icon component, here from the regular weight's own path data, which a test keeps equal to the package. This is every icon the app imports."
    >
      <ul class={styles.narrowGrid}>
        {Object.entries(APP_ICONS).map(([name, path]) => (
          <li key={name} class={styles.iconTile}>
            <PathIcon path={path} />
            <span class={styles.caption}>{name}</span>
          </li>
        ))}
      </ul>
    </GuideSection>
  );
}
