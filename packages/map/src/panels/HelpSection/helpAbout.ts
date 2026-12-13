// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/** A link in the About block: where it goes and what it is called. */
export interface HelpAboutLink {
  /** The host must supply a trusted address, as with its other links. */
  readonly href: string;
  /** A name that says where the link goes, not "click here". */
  readonly label: string;
}

/**
 * A host's About block in Help: a heading, a line of text, one link out and,
 * optionally, a link to the host's own page about the site. The link out is
 * drawn only when its address is an absolute http or https one, and the
 * own-page link only when it is that or a path on the site; otherwise Help
 * shows the block without it.
 */
export interface HelpAbout {
  /** The block's heading, in the host's words. */
  readonly heading: string;
  /** What the host wants to say about the site, as plain text. */
  readonly text: string;
  /** A link out, opened in a new tab and announced as doing so. */
  readonly link: HelpAboutLink;
  /**
   * A link to the host's own page about the site (a product or home page),
   * shown before the link out and opened in the same tab, like the privacy
   * policy link in Settings.
   */
  readonly homeLink?: HelpAboutLink;
  /**
   * Further links to the host's own pages (its documentation, say), drawn in
   * order after `homeLink` and before the link out, each opened in the same
   * tab and with the same address rule as `homeLink`. A link whose address
   * fails it is left out and the others are still drawn.
   */
  readonly links?: readonly HelpAboutLink[];
}
