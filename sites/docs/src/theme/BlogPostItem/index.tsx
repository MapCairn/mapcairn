// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { useBlogPost } from "@docusaurus/plugin-content-blog/client";
import { useLocation } from "@docusaurus/router";
import type { Props } from "@theme/BlogPostItem";
import BlogPostItem from "@theme-original/BlogPostItem";
import type { ReactNode } from "react";
import BlogBreadcrumbs from "../../components/BlogBreadcrumbs";
import { markdownCopyPath, VIEW_AS_MARKDOWN_LABEL } from "../../markdownLinks";

/**
 * A blog post as the framework draws it, and on the post's own page the trail
 * and the link to its Markdown copy above it, where a documentation page has
 * them. A post in the list has neither.
 */
export default function BlogPostItemWithTrail(props: Props): ReactNode {
  const { isBlogPostPage, metadata } = useBlogPost();
  const { pathname } = useLocation();
  return (
    <>
      {isBlogPostPage ? (
        <>
          <BlogBreadcrumbs title={metadata.title} />
          <p className="view-as-markdown">
            <a href={markdownCopyPath(pathname)}>{VIEW_AS_MARKDOWN_LABEL}</a>
          </p>
        </>
      ) : null}
      <BlogPostItem {...props} />
    </>
  );
}
