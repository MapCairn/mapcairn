// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import Head from "@docusaurus/Head";
import type { Props } from "@theme/DocItem";
import DocItem from "@theme-original/DocItem";
import type { ReactNode } from "react";
import { SYMBOL_PAGE_ROBOTS } from "../../robots";

/**
 * A documentation page. One whose front matter says `noindex: true` (a
 * single-symbol API page, written so by `scripts/api/render.ts`) also carries a
 * robots tag asking search engines not to index it. Its links are still
 * followed, and the site's own search and the Markdown copies still hold it.
 * The framework reads the tag when it writes `sitemap.xml`, so the page is left
 * out of the sitemap by the same line of front matter. `verifyBuild.ts` checks
 * the pages and the sitemap agree.
 */
export default function DocItemWithRobots(props: Props): ReactNode {
  const { noindex } = props.content.frontMatter as { noindex?: boolean };
  return (
    <>
      {noindex === true ? (
        <Head>
          <meta name="robots" content={SYMBOL_PAGE_ROBOTS} />
        </Head>
      ) : null}
      <DocItem {...props} />
    </>
  );
}
