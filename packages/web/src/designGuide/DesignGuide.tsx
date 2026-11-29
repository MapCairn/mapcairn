// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { ClientOnly } from "../app/ClientOnly";
import { SkipLink } from "../parts/SkipLink/SkipLink";
import * as styles from "./DesignGuide.css";
import { FontSection } from "./FontSection";
import {
  BrandSection,
  ColourSection,
  ContrastSection,
  ElevationSection,
  IconsSection,
  LayersSection,
  MotionSection,
  RadiiSection,
  SpacingSection,
  TypeSection,
} from "./FoundationSections";
import type { FontGateResult } from "./fontGate";
import { HostThemeSection } from "./HostThemeSection";
import { MapSection } from "./MapSection";
import { DESIGN_GUIDE_MARKER } from "./marker";
import { ThemeControl } from "./ThemeControl";

export { DESIGN_GUIDE_MARKER };

/** The id of the `main` element the skip link moves focus to. */
const MAIN_ID = "design-guide-main";

/** The page's sections, in order: the nav and the tests read this list. */
export const GUIDE_SECTIONS = [
  { id: "colour", title: "Colour" },
  { id: "contrast", title: "Contrast" },
  { id: "type", title: "Type" },
  { id: "font", title: "Font" },
  { id: "spacing", title: "Spacing" },
  { id: "radii", title: "Radii" },
  { id: "elevation", title: "Elevation" },
  { id: "motion", title: "Motion" },
  { id: "layers", title: "Z layers" },
  { id: "brand", title: "Brand" },
  { id: "icons", title: "Icons" },
  { id: "host-themes", title: "Host themes" },
  { id: "map", title: "Map element" },
] as const;

/** Props for {@link DesignGuide}. */
export interface DesignGuideProps {
  /** Runs the font gate. Tests pass a scripted result. */
  readonly checkFont: () => Promise<FontGateResult>;
}

/**
 * The living style guide: every token, built from the real token values, and
 * the map element. The primitives the element is made of are private, and
 * their states are shown on the fixture page in `packages/map`. Served at
 * `/design` in development and e2e builds only (see `designGuideRoutes.ts`).
 *
 * @remarks It server-renders like any page of the host. The theme control and
 *   the map render after hydration, because the theme depends on stored
 *   settings and the map draws only in a browser.
 */
export function DesignGuide({ checkFont }: DesignGuideProps) {
  return (
    <div className={styles.scroller}>
      <SkipLink targetId={MAIN_ID}>Skip to content</SkipLink>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 className={styles.title}>Design system</h1>
          <p className={styles.prose}>
            MapCairn's tokens and the map element, rendered from the code. This
            page exists only in development and test builds.
          </p>
        </div>
        <div className={styles.themeControl}>
          <span className={styles.caption}>Page theme</span>
          <ClientOnly
            fallback={
              <span className={styles.caption}>Loading the theme control</span>
            }
          >
            <ThemeControl />
          </ClientOnly>
        </div>
      </header>
      <nav aria-label="On this page" className={styles.navBar}>
        <ul className={styles.navList}>
          {GUIDE_SECTIONS.map((section) => (
            <li key={section.id}>
              <a className={styles.navLink} href={`#${section.id}`}>
                {section.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main
        id={MAIN_ID}
        tabIndex={-1}
        className={styles.main}
        data-design-guide={DESIGN_GUIDE_MARKER}
        data-testid="design-guide"
      >
        <ColourSection />
        <ContrastSection />
        <TypeSection />
        <FontSection checkFont={checkFont} />
        <SpacingSection />
        <RadiiSection />
        <ElevationSection />
        <MotionSection />
        <LayersSection />
        <BrandSection />
        <IconsSection />
        <HostThemeSection />
        <MapSection />
      </main>
    </div>
  );
}
