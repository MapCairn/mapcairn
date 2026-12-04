/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type MessageCatalogue,
  type MessageKey,
  THEME_STORAGE_KEY,
} from "@mapcairn/core";
import type { Child } from "hono/jsx";
import {
  PLAYGROUND_PATH,
  PRODUCT_PATH,
  SITE_URL,
} from "../constants/siteConfig";
import { MessageParts } from "../i18n/MessageParts";
import { composeTitle, PRIVACY_TITLE } from "../i18n/pageTitle";
import { visuallyHidden } from "../parts/VisuallyHidden/VisuallyHidden.css";
import { DOCUMENT_SCROLL } from "./documentScroll";
import * as styles from "./PrivacyPage.css";

/**
 * ISO date this policy's content was last reviewed for accuracy. The root
 * `PRIVACY.md` states the same date, and a test keeps the two equal.
 */
export const LAST_UPDATED = "2026-11-25";

/** The browser storage the policy names, which no translation changes. */
const LOCAL_STORAGE = "localStorage";

/** The key the first-visit tour's answer is kept under. */
const TOUR_KEY = "mapcairn:tourSeen";

/** What every other setting's key starts with. */
const KEY_PREFIX = "mapcairn:";

/** The two hosts the analytics script and its reports use. */
/** The documentation site's hostname, shown as text. */
const DOCS_HOST = "docs.mapcairn.com";

/** The key the documentation site's own framework keeps the theme under. */
const DOCS_THEME_KEY = "theme";

const ANALYTICS_SCRIPT_HOST = "static.cloudflareinsights.com";
const ANALYTICS_BEACON_HOST = "cloudflareinsights.com";

/** The address of the site's public issue tracker. */
const ISSUES_URL = "https://github.com/MapCairn/mapcairn/issues";

/** Where the host's own privacy policy lives. */
const HOST_POLICY_URL = "https://www.cloudflare.com/privacypolicy/";

/** The address people write to about privacy. */
const CONTACT_EMAIL = "hello@mapcairn.com";

/** A technical name or address, shown as code and never translated. */
function code(text: string): Child {
  return <code>{text}</code>;
}

/** One section of the policy: a heading and a paragraph, both from the catalogue. */
function PolicySection({
  messages,
  heading,
  body,
  parts = {},
}: {
  readonly messages: MessageCatalogue;
  readonly heading: MessageKey;
  readonly body: MessageKey;
  readonly parts?: Readonly<Record<string, Child>>;
}) {
  return (
    <>
      <h2 class={styles.sectionTitle}>{messages.t(heading, {})}</h2>
      <p class={styles.body}>
        <MessageParts messages={messages} messageKey={body} parts={parts} />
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
      <h1 class={styles.heading}>{t("privacy.title", {})}</h1>
      <p class={styles.updated}>
        {t("privacy.updated", { date: LAST_UPDATED })}
      </p>

      <p class={styles.body}>{t("privacy.intro", {})}</p>

      <PolicySection
        messages={messages}
        heading="privacy.cookies.heading"
        body="privacy.cookies.body"
      />

      <PolicySection
        messages={messages}
        heading="privacy.storage.heading"
        body="privacy.storage.body"
        parts={{
          localStorage: code(LOCAL_STORAGE),
          themeKey: code(THEME_STORAGE_KEY),
          tourKey: code(TOUR_KEY),
          keyPrefix: code(KEY_PREFIX),
          docsPath: code(DOCS_HOST),
          docsThemeKey: code(DOCS_THEME_KEY),
        }}
      />

      <PolicySection
        messages={messages}
        heading="privacy.analytics.heading"
        body="privacy.analytics.body"
        parts={{
          scriptHost: code(ANALYTICS_SCRIPT_HOST),
          beaconHost: code(ANALYTICS_BEACON_HOST),
        }}
      />

      <PolicySection
        messages={messages}
        heading="privacy.errors.heading"
        body="privacy.errors.body"
        parts={{ exampleUrl: code(`${SITE_URL}/`) }}
      />

      <PolicySection
        messages={messages}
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
              {t("privacy.hosting.link", {})}
              <span class={visuallyHidden}> {newTab}</span>
            </a>
          ),
        }}
      />

      <PolicySection
        messages={messages}
        heading="privacy.tiles.heading"
        body="privacy.tiles.body"
      />

      <PolicySection
        messages={messages}
        heading="privacy.layers.heading"
        body="privacy.layers.body"
      />

      <PolicySection
        messages={messages}
        heading="privacy.pins.heading"
        body="privacy.pins.body"
      />

      <PolicySection
        messages={messages}
        heading="privacy.routes.heading"
        body="privacy.routes.body"
      />

      <PolicySection
        messages={messages}
        heading="privacy.location.heading"
        body="privacy.location.body"
      />

      <PolicySection
        messages={messages}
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
              {t("privacy.contact.issuesLink", {})}
            </a>
          ),
        }}
      />

      <a class={styles.link} href={PRODUCT_PATH}>
        {t("privacy.backToProduct", {})}
      </a>

      <a class={styles.link} href={PLAYGROUND_PATH}>
        {t("privacy.back", {})}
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
 * @remarks Every word comes from the message catalogue (`privacy.*` keys), in
 *   English and Afrikaans. A placeholder in a paragraph stands for a link or a
 *   `<code>` span the page supplies, so the markup stays here and a translator
 *   moves it with the sentence. Reads `THEME_STORAGE_KEY` from
 *   `@mapcairn/core`, which the settings store and the pre-paint theme script
 *   also use, so this copy cannot drift from the key the app really uses. The
 *   English text must stay in step with the root `PRIVACY.md`, which mirrors it
 *   for readers of the repository; that file is English only, and the
 *   Afrikaans page says the same in the visitor's language.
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
            data-title={composeTitle(
              alternative.t(PRIVACY_TITLE.titleKey, {}),
              PRIVACY_TITLE.brand,
            )}
          >
            <PolicyContent messages={alternative} />
          </template>
        ))}
      </main>
    </div>
  );
}
