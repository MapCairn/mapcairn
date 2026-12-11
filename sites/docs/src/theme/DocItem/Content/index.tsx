// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { useLocation } from "@docusaurus/router";
import type { Props } from "@theme/DocItem/Content";
import Content from "@theme-original/DocItem/Content";
import type { ReactNode } from "react";
import {
  markdownCopyPath,
  VIEW_AS_MARKDOWN_LABEL,
} from "../../../markdownLinks";

/**
 * A documentation page's content with a link to the page's Markdown copy above
 * it, for a person who wants the text to read in an editor or paste to an
 * agent. The link is a plain anchor: the copy is a file the build writes, which
 * the framework's router does not know, so a routed link would open the 404
 * page. `verifyBuild.ts` checks that every page carries the link and that its
 * address is a file the build holds.
 */
export default function DocItemContent(props: Props): ReactNode {
  const { pathname } = useLocation();
  return (
    <>
      <p className="view-as-markdown">
        <a href={markdownCopyPath(pathname)}>{VIEW_AS_MARKDOWN_LABEL}</a>
      </p>
      <Content {...props} />
    </>
  );
}
