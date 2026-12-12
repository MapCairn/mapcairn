/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type MessageCatalogue, THEME_STORAGE_KEY } from "@mapcairn/core";
import type { Child } from "hono/jsx";
import {
  PLAYGROUND_PATH,
  PRODUCT_PATH,
  SITE_URL,
} from "../constants/siteConfig";
import { type HostMessageKey, hostMessage } from "../i18n/hostMessages";
import { MessageParts } from "../i18n/MessageParts";
import { englishTitle, PRIVACY_TITLE } from "../i18n/pageTitle";
import { visuallyHidden } from "../parts/VisuallyHidden/VisuallyHidden.css";
import { DOCUMENT_SCROLL } from "./documentScroll";
import * as styles from "./PrivacyPage.css";

/**
 * ISO date this policy's content was last reviewed for accuracy. The root
 * `PRIVACY.md` states the same date, and a test keeps the two equal.
 */
export const LAST_UPDATED = "2026-12-08";

/** The browser storage the policy names, which no translation changes. */
const LOCAL_STORAGE = "localStorage";

/** What every other setting's key starts with. */
const KEY_PREFIX = "mapcairn:";

/** The two hosts the analytics script and its reports use. */
/** The documentation site's hostname, shown as text. */
const DOCS_HOST = "docs.mapcairn.org";

/** The key the documentation site's own framework keeps the theme under. */
const DOCS_THEME_KEY = "theme";

const ANALYTICS_SCRIPT_HOST = "static.cloudflareinsights.com";
const ANALYTICS_BEACON_HOST = "cloudflareinsights.com";

/** The address of the site's public issue tracker. */
const ISSUES_URL = "https://github.com/MapCairn/mapcairn/issues";

/** Where the host's own privacy policy lives. */
const HOST_POLICY_URL = "https://www.cloudflare.com/privacypolicy/";

/** The address people write to about privacy. */
const CONTACT_EMAIL = "hello@mapcairn.org";

/** A technical name or address, shown as code and never translated. */
function code(text: string): Child {
  return <code>{text}</code>;
}

/** One section of the policy: a heading and a paragraph, both from the catalogue. */
function PolicySection({
  heading,
  body,
  parts = {},
}: {
  readonly heading: HostMessageKey;
  readonly body: HostMessageKey;
  readonly parts?: Readonly<Record<string, Child>>;
}) {
  return (
    <>
      <h2 class={styles.sectionTitle}>{hostMessage(heading)}</h2>
      <p class={styles.body}>
        <MessageParts messageKey={body} parts={parts} />
      </p>
    </>
  );
}

/** The policy's words in one language: the heading, the sections and the two links back. */
function PolicyContent({ messages }: { readonly messages: MessageCatalogue }) {
  const { t } = messages;
  const newTab = t("layers.card.opensInNewTab", {});
  return (
    <>
      <h1 class={styles.heading}>{hostMessage("privacy.title")}</h1>
      <p class={styles.updated}>
        {hostMessage("privacy.updated", { date: LAST_UPDATED })}
      </p>

      <p class={styles.body}>{hostMessage("privacy.intro")}</p>

      <PolicySection
        heading="privacy.cookies.heading"
        body="privacy.cookies.body"
      />

      <PolicySection
        heading="privacy.storage.heading"
        body="privacy.storage.body"
        parts={{
          localStorage: code(LOCAL_STORAGE),
          themeKey: code(THEME_STORAGE_KEY),
          keyPrefix: code(KEY_PREFIX),
          docsPath: code(DOCS_HOST),
          docsThemeKey: code(DOCS_THEME_KEY),
        }}
      />

      <PolicySection
        heading="privacy.analytics.heading"
        body="privacy.analytics.body"
        parts={{
          scriptHost: code(ANALYTICS_SCRIPT_HOST),
          beaconHost: code(ANALYTICS_BEACON_HOST),
        }}
      />

      <PolicySection
        heading="privacy.errors.heading"
        body="privacy.errors.body"
        parts={{ exampleUrl: code(`${SITE_URL}/`) }}
      />

      <PolicySection
        heading="privacy.hosting.heading"
        body="privacy.hosting.body"
        parts={{
          link: (
            <a
              class={styles.inlineLink}
              href={HOST_POLICY_URL}
              target="_blank"
              rel="noreferrer"
            >
              {hostMessage("privacy.hosting.link")}
              <span class={visuallyHidden}> {newTab}</span>
            </a>
          ),
        }}
      />

      <PolicySection
        heading="privacy.tiles.heading"
        body="privacy.tiles.body"
      />

      <PolicySection
        heading="privacy.layers.heading"
        body="privacy.layers.body"
      />

      <PolicySection heading="privacy.pins.heading" body="privacy.pins.body" />

      <PolicySection
        heading="privacy.routes.heading"
        body="privacy.routes.body"
      />

      <PolicySection
        heading="privacy.location.heading"
        body="privacy.location.body"
      />

      <PolicySection
        heading="privacy.contact.heading"
        body="privacy.contact.body"
        parts={{
          email: (
            <a class={styles.inlineLink} href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
          ),
          issues: (
            <a class={styles.inlineLink} href={ISSUES_URL}>
              {hostMessage("privacy.contact.issuesLink")}
            </a>
          ),
        }}
      />

      <a class={styles.link} href={PRODUCT_PATH}>
        {hostMessage("privacy.backToProduct")}
      </a>

      <a class={styles.link} href={PLAYGROUND_PATH}>
        {hostMessage("privacy.back")}
      </a>
    </>
  );
}

/** Props for {@link PrivacyPage}. */
export interface PrivacyPageProps {
  /** The language the server shows the page in, the host's default. */
  readonly messages: MessageCatalogue;
  /**
   * The other languages the host offers. Each is written into a `<template>`
   * in the main element, with its tab title, for the browser to show the
   * visitor's one (`host/pageLanguage.ts`).
   */
  readonly alternatives?: readonly MessageCatalogue[];
}

/**
 * The site's privacy policy, rendered on the server in every language the host
 * offers: the default one as the page, the others in templates beside it.
 * @remarks Every word comes from the host's own messages (`privacy.*` keys), in
 *   English, which the site offers alone. A placeholder in a paragraph stands for a link or a
 *   `<code>` span the page supplies, so the markup stays here and a translator
 *   moves it with the sentence. Reads `THEME_STORAGE_KEY` from
 *   `@mapcairn/core`, which the settings store and the pre-paint theme script
 *   also use, so this copy cannot drift from the key the app really uses. The
 *   English text must stay in step with the root `PRIVACY.md`, which mirrors it
 *   for readers of the repository; that file is English only, and a
 *   host that offers another language says the same in it.
 */
export function PrivacyPage({ messages, alternatives = [] }: PrivacyPageProps) {
  return (
    <div class={styles.scroller} {...DOCUMENT_SCROLL}>
      <main class={styles.page} data-testid="privacy-page">
        <PolicyContent messages={messages} />
        {alternatives.map((alternative) => (
          <template
            key={alternative.language}
            data-language={alternative.language}
            data-title={englishTitle(PRIVACY_TITLE)}
          >
            <PolicyContent messages={alternative} />
          </template>
        ))}
      </main>
    </div>
  );
}
