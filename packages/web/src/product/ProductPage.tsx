/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Child } from "hono/jsx";
import { COPY_CODE_SCRIPT } from "../app/copyCodeScript";
import { DOCUMENT_SCROLL } from "../app/documentScroll";
import { MAP_LINK_REDIRECT_SCRIPT } from "../app/mapLinkRedirect";
import {
  PLAYGROUND_PATH,
  PRODUCT_PATH,
  SOURCE_REPOSITORY_URL,
} from "../constants/siteConfig";
import { LiveRegions } from "../parts/LiveRegions/LiveRegions";
import { skipLink } from "../parts/SkipLink/SkipLink.css";
import { visuallyHidden } from "../parts/VisuallyHidden/VisuallyHidden.css";
import { Brand } from "../server/Brand";
import { Icon } from "../server/Icon";
import { CopyCodeButton } from "./CopyCodeButton";
import { CONTOUR_VIEW_BOX, CONTOURS } from "./contours";
import { DemoFigure } from "./DemoFigure";
import { type CodeTokenKind, highlightCode } from "./highlightCode";
import { InstallBlock } from "./InstallBlock";
import * as styles from "./ProductPage.css";
import {
  BADGES,
  BADGES_LABEL,
  type Block,
  CAIRN_LINE,
  copyMessages,
  type Disclosure,
  type Feature,
  GITHUB_ACTION,
  type Group,
  HEADER_LINKS,
  HEADLINE,
  INSTALL_GROUP_LABEL,
  INSTALL_OPTIONS,
  INSTALL_REQUIREMENTS,
  type Inline,
  LEDE,
  type Line,
  NPM_ACTION,
  PLAYGROUND_ACTION,
  RELEASE_TEXT,
  REPOSITORY_PAGES,
  SECTIONS,
  type Section,
  STORYBOOK_LINK,
  TAGLINE,
} from "./productContent";
import { formatReleaseDate, type ReleaseFacts } from "./releaseDate";
import { SurveyArt } from "./SurveyArt";

/** The id of the main landmark, the skip link's target. */
const MAIN_ID = "content";

/** One run of text: words, a link or a name from the code. */
function Run({ run }: { readonly run: Inline }) {
  if (typeof run === "string") {
    return run;
  }
  if ("code" in run) {
    return <code class={styles.code}>{run.code}</code>;
  }
  return (
    <a class={styles.link} href={run.href}>
      {run.text}
    </a>
  );
}

/** A line of runs. */
function Text({ line }: { readonly line: Line }) {
  return line.map((run, index) => (
    // The runs of a line never move, so their position is their identity.
    // biome-ignore lint/suspicious/noArrayIndexKey: a fixed line of text
    <Run key={index} run={run} />
  ));
}

/** The class each kind of code token is drawn with. */
const CODE_TOKEN_CLASS: Readonly<Record<CodeTokenKind, string>> = {
  keyword: styles.codeKeyword,
  string: styles.codeMuted,
  number: styles.codeMuted,
  comment: styles.codeMuted,
  name: styles.codeName,
};

/** The one language the highlighter reads; HTML and CSS stay plain, which its keyword list would only mislead. */
const HIGHLIGHTED_LANGUAGE = "ts";

/** Code with its syntax highlighted by class; its text is the source exactly. */
function HighlightedCode({ source }: { readonly source: string }) {
  return highlightCode(source).map((run, index) =>
    typeof run === "string" ? (
      run
    ) : (
      // The runs of a fixed source never move, so their position is their identity.
      // biome-ignore lint/suspicious/noArrayIndexKey: a fixed run of code
      <span key={index} class={CODE_TOKEN_CLASS[run.kind]}>
        {run.text}
      </span>
    ),
  );
}

/** The latest release and its date, as one sentence. */
function releaseLine(release: ReleaseFacts): string {
  return RELEASE_TEXT.line(release.version, formatReleaseDate(release.date));
}

/**
 * The hero's background: the contours of the page's survey sheet, the land
 * round the summit where a cairn would stand, drawn faint in the hairline ink
 * behind the words. Decoration only, hidden from assistive technology, and
 * set in the same grid cell as the words rather than positioned, so it never
 * moves them.
 */
function ContourMotif() {
  return (
    <svg
      class={styles.heroMotif}
      viewBox={`0 0 ${CONTOUR_VIEW_BOX.width} ${CONTOUR_VIEW_BOX.height}`}
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
      focusable="false"
      data-testid="hero-motif"
    >
      {CONTOURS.map(({ index, d }) => (
        <path
          key={d}
          class={index ? styles.motifIndex : styles.motifLine}
          d={d}
        />
      ))}
    </svg>
  );
}

/** A code example in a box: its name at the top, a small copy button in the corner, and the code, which scrolls inside the box. */
function CodeExample({
  block,
}: {
  readonly block: Extract<Block, { kind: "code" }>;
}) {
  return (
    <div class={styles.codeExample} data-copy-scope="">
      <div class={styles.codeHeader}>
        <span class={styles.codeFile}>{block.label}</span>
        <CopyCodeButton />
      </div>
      {/* A named region the keyboard can reach and scroll (WCAG 2.1.1). It stays a
          pre, which keeps the code's whitespace, rather than becoming a section. */}
      {/* biome-ignore lint/a11y/useSemanticElements: a pre keeps the code's whitespace; a section would not */}
      <pre
        class={styles.codeBlock}
        // A scrollable region must take focus to be scrolled from the keyboard.
        tabindex={0}
        role="region"
        aria-label={block.label}
        data-copy={copyMessages(block.label)}
      >
        <code>
          {block.language === HIGHLIGHTED_LANGUAGE ? (
            <HighlightedCode source={block.code} />
          ) : (
            block.code
          )}
        </code>
      </pre>
    </div>
  );
}

/** Questions that open to show their answer: native disclosures, in the page's markup whether open or not, the whole row the target. */
function Disclosures({ items }: { readonly items: readonly Disclosure[] }) {
  return (
    <div class={styles.disclosures}>
      {items.map(({ summary, detail }) => (
        <details key={summary} class={styles.disclosure}>
          <summary class={styles.summary}>
            <span>{summary}</span>
            <Icon name="caretDown" class={styles.marker} />
          </summary>
          <div class={styles.detailBody}>
            {detail.map((line) => (
              <p key={JSON.stringify(line)} class={styles.detail}>
                <Text line={line} />
              </p>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}

/**
 * Short groups of a section, each an h3 and its lines (paragraphs, or the items
 * of a list), set one under another on a phone and side by side on a wide
 * screen, so the section scans instead of reading as one long column.
 */
function Groups({ items }: { readonly items: readonly Group[] }) {
  return (
    <div class={styles.groups}>
      {items.map(({ heading, text, list }) => (
        <div key={heading} class={styles.group}>
          <h3 class={styles.subheading}>{heading}</h3>
          {list === true ? (
            <ul class={styles.list}>
              {text.map((line) => (
                <li key={JSON.stringify(line)}>
                  <Text line={line} />
                </li>
              ))}
            </ul>
          ) : (
            text.map((line) => (
              <p key={JSON.stringify(line)} class={styles.paragraph}>
                <Text line={line} />
              </p>
            ))
          )}
        </div>
      ))}
    </div>
  );
}

/** What you get: a few benefits, each a short heading and what it lets you do, always shown. */
function Features({ items }: { readonly items: readonly Feature[] }) {
  return (
    <ul class={styles.features}>
      {items.map(({ name, text }) => (
        <li key={name} class={styles.feature}>
          <h3 class={styles.featureName}>{name}</h3>
          <p class={styles.featureText}>
            <Text line={text} />
          </p>
        </li>
      ))}
    </ul>
  );
}

/** One block of a section. */
function BlockView({ block }: { readonly block: Block }): Child {
  switch (block.kind) {
    case "paragraph":
      return (
        <p class={styles.paragraph}>
          <Text line={block.text} />
        </p>
      );
    case "list":
      return (
        <ul class={styles.list}>
          {block.items.map((item) => (
            <li key={JSON.stringify(item)}>
              <Text line={item} />
            </li>
          ))}
        </ul>
      );
    case "subheading":
      return <h3 class={styles.subheading}>{block.text}</h3>;
    case "code":
      return <CodeExample block={block} />;
    case "details":
      return <Disclosures items={block.items} />;
    case "features":
      return <Features items={block.items} />;
    case "groups":
      return <Groups items={block.items} />;
  }
}

/** One section: its heading and its blocks. */
function SectionView({ section }: { readonly section: Section }) {
  const headingId = `${section.id}-heading`;
  return (
    <section id={section.id} class={styles.section} aria-labelledby={headingId}>
      <h2 id={headingId} class={styles.sectionHeading}>
        {section.heading}
      </h2>
      {section.blocks.map((block, index) => (
        <BlockView
          // A section's blocks are fixed, so their order is their identity.
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list of blocks
          key={index}
          block={block}
        />
      ))}
    </section>
  );
}

/** The id of the header's links, which the menu button opens. */
const MENU_ID = "site-menu";

/**
 * The header: a slim bar that stays at the top while the page scrolls, with
 * the brand and its text links. Where they fit they sit in the row; on a
 * narrow screen a menu button opens them in a popover, which the browser
 * opens, closes and dismisses itself, so the page still runs no script.
 */
function ProductHeader() {
  return (
    <header class={styles.header}>
      <div class={styles.headerBar}>
        <a class={styles.brand} href={PRODUCT_PATH}>
          <Brand />
        </a>
        <button
          type="button"
          class={styles.menuButton}
          popovertarget={MENU_ID}
          aria-label="Menu"
          data-testid="nav-menu"
        >
          <Icon name="list" />
        </button>
        <nav id={MENU_ID} popover aria-label="Main" class={styles.navBox}>
          <ul class={styles.nav}>
            {HEADER_LINKS.map(({ text, href }) => (
              <li key={href}>
                <a
                  class={styles.navLink}
                  href={href}
                  data-testid={`nav-${text.toLowerCase()}`}
                >
                  {text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}

/**
 * The hero: the tagline, then what MapCairn is in a heading and one sentence, the playground as
 * the page's one filled button, the install command as the second action, the
 * repository as a quiet link, then three badges and the latest release, the
 * page's one statement of it, which links the readiness section. The
 * contour motif sits behind the words in the same grid cell.
 */
function Hero({ release }: { readonly release: ReleaseFacts }) {
  return (
    <div class={styles.hero}>
      <ContourMotif />
      <div class={styles.heroText}>
        <p class={styles.tagline}>{TAGLINE}</p>
        <h1 class={styles.headline}>{HEADLINE}</h1>
        <p class={styles.lede}>
          <Text line={LEDE} />
        </p>
        <p class={styles.cairnLine}>
          <Text line={CAIRN_LINE} />
        </p>
        <a
          class={styles.primaryAction}
          href={PLAYGROUND_ACTION.href}
          data-testid="action-playground"
        >
          {PLAYGROUND_ACTION.text}
        </a>
        <div class={styles.installArea}>
          <InstallBlock label={INSTALL_GROUP_LABEL} options={INSTALL_OPTIONS} />
          <p class={styles.requirements}>
            <Text line={INSTALL_REQUIREMENTS} />
          </p>
        </div>
        <div class={styles.quietLinks}>
          <a
            class={styles.tertiaryLink}
            href={GITHUB_ACTION.href}
            data-testid="action-github"
          >
            {GITHUB_ACTION.text}
          </a>
          <a
            class={styles.tertiaryLink}
            href={NPM_ACTION.href}
            data-testid="action-npm"
          >
            {NPM_ACTION.text}
          </a>
        </div>
        <div class={styles.trust}>
          <ul class={styles.badges} aria-label={BADGES_LABEL}>
            {BADGES.map(({ text, href }) => (
              <li key={text} class={styles.badge}>
                {href === undefined ? (
                  text
                ) : (
                  <a class={styles.badgeLink} href={href}>
                    {text}
                  </a>
                )}
              </li>
            ))}
          </ul>
          <p class={styles.trustLine} data-testid="hero-release">
            {releaseLine(release)}{" "}
            <a class={styles.link} href={RELEASE_TEXT.readiness.href}>
              {RELEASE_TEXT.readiness.text}
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}

/** The footer: where the project is made, the licence, the source and the pages an adopter looks for next, the playground and the privacy policy. */
function ProductFooter() {
  return (
    <footer class={styles.footer}>
      <p class={styles.made}>
        <Icon name="heartSolid" class={styles.heart} />
        Built with love in South Africa.
      </p>
      <p class={styles.footerLine}>
        MapCairn is open source under the Apache-2.0 licence.
      </p>
      <nav aria-label="Footer" class={styles.footerNav}>
        <ul class={styles.footerLinks}>
          <li>
            <a
              class={styles.footerLink}
              href={SOURCE_REPOSITORY_URL}
              data-testid="footer-source"
            >
              Source code
            </a>
          </li>
          {REPOSITORY_PAGES.map(({ text, href }) => (
            <li key={href}>
              <a class={styles.footerLink} href={href}>
                {text}
              </a>
            </li>
          ))}
          <li>
            <a class={styles.footerLink} href={STORYBOOK_LINK.href}>
              {STORYBOOK_LINK.text}
            </a>
          </li>
        </ul>
        <ul class={styles.footerLinks}>
          <li>
            <a class={styles.footerLink} href={PLAYGROUND_PATH}>
              Try the playground
            </a>
          </li>
          <li>
            <a class={styles.footerLink} href="/privacy">
              Privacy policy
            </a>
          </li>
        </ul>
      </nav>
    </footer>
  );
}

/**
 * The product page at `/`, ordered by what an evaluator needs to decide: the
 * hero (what it is, the playground, the install command), the playground at
 * work, what you get, when it fits, the licence, cost and readiness, the
 * smallest mount, the remaining questions, then the relief strip and the
 * footer.
 *
 * @remarks Server-rendered: it loads no map code and no service,
 *   and its own markup requests nothing from another
 *   site (in production the host adds its cookieless page-view counter, as on
 *   every page). It links the repository's front page from three places (the
 *   header's GitHub, the hero's View on GitHub and the footer's Source code),
 *   a short named set of its pages, the GitHub Sponsors page from the cost answer, the map's credits under the picture, and otherwise only
 *   this site: never an issue, a pull request or a milestone. The playground
 *   is linked from the header, the hero's button and the footer.
 *   Its first element is the inline script that sends an old map link
 *   (`/#map=...`) on to the playground before the page paints. It is English
 *   only, by decision, so it sets `lang="en-GB"` on its own root whatever
 *   language the playground is in. It runs no framework script: its copy
 *   buttons are server-rendered hidden and a second inline script, the last
 *   element, shows them and announces through the page's own live regions
 *   (`app/copyCodeScript.ts`). The latest release is passed in by the Worker's
 *   app, which reads the changelog.
 */
export function ProductPage({ release }: { readonly release: ReleaseFacts }) {
  return (
    <div
      class={styles.scroller}
      lang="en-GB"
      dir="ltr"
      data-testid="product-page"
      {...DOCUMENT_SCROLL}
    >
      <script
        // biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed string allowed by its CSP hash; see MAP_LINK_REDIRECT_SCRIPT.
        dangerouslySetInnerHTML={{ __html: MAP_LINK_REDIRECT_SCRIPT }}
      />
      <a href={`#${MAIN_ID}`} class={`${visuallyHidden} ${skipLink}`}>
        Skip to content
      </a>
      <ProductHeader />
      <main id={MAIN_ID} tabindex={-1} class={styles.main}>
        <Hero release={release} />
        <DemoFigure />
        {SECTIONS.map((section) => (
          <SectionView key={section.id} section={section} />
        ))}
        <div class={styles.closing} data-testid="closing">
          <div class={styles.closingArt}>
            <SurveyArt />
          </div>
        </div>
      </main>
      <ProductFooter />
      <LiveRegions />
      <script
        // biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed string allowed by its CSP hash; see COPY_CODE_SCRIPT.
        dangerouslySetInnerHTML={{ __html: COPY_CODE_SCRIPT }}
      />
    </div>
  );
}
