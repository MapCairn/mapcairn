/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { THEME_CONTROL_ATTRIBUTE } from "../host/pageMarkup";
import { SkipLink } from "../server/parts/SkipLink";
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
import { HostThemeSection } from "./HostThemeSection";
import { MapSection } from "./MapSection";
import { DESIGN_GUIDE_MARKER } from "./marker";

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

/**
 * The living style guide: every token, built from the real token values, and
 * the map element. The primitives the element is made of are private, and
 * their states are shown on the fixture page in `packages/map`. Served at
 * `/design` in development and e2e builds only (see `server/designGuide.tsx`).
 *
 * @remarks The server writes all of it but the theme control and the map: the
 *   page's script adds them, because the theme depends on stored settings and
 *   the map draws only in a browser.
 */
export function DesignGuide() {
  return (
    <div class={styles.scroller}>
      <SkipLink targetId={MAIN_ID}>Skip to content</SkipLink>
      <header class={styles.header}>
        <div class={styles.headerText}>
          <h1 class={styles.title}>Design system</h1>
          <p class={styles.prose}>
            MapCairn's tokens and the map element, rendered from the code. This
            page exists only in development and test builds.
          </p>
        </div>
        <div class={styles.themeControl}>
          <span class={styles.caption}>Page theme</span>
          <div {...{ [THEME_CONTROL_ATTRIBUTE]: "" }}>
            <span class={styles.caption}>Loading the theme control</span>
          </div>
        </div>
      </header>
      <nav aria-label="On this page" class={styles.navBar}>
        <ul class={styles.navList}>
          {GUIDE_SECTIONS.map((section) => (
            <li key={section.id}>
              <a class={styles.navLink} href={`#${section.id}`}>
                {section.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main
        id={MAIN_ID}
        tabindex={-1}
        class={styles.main}
        data-design-guide={DESIGN_GUIDE_MARKER}
        data-testid="design-guide"
      >
        <ColourSection />
        <ContrastSection />
        <TypeSection />
        <FontSection />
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
