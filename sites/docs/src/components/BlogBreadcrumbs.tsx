// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import Link from "@docusaurus/Link";
import { ThemeClassNames } from "@docusaurus/theme-common";
import clsx from "clsx";
import type { ReactNode } from "react";
import { BLOG_PATH } from "../headerLinks";

/**
 * The trail above a blog post: the documentation's front page, the blog and the post,
 * in the markup of a documentation page's breadcrumbs so one set of rules draws both.
 * @param props.title - The post's title, the current page.
 */
export default function BlogBreadcrumbs({
  title,
}: {
  readonly title: string;
}): ReactNode {
  return (
    <nav
      className={clsx(ThemeClassNames.docs.docBreadcrumbs, "blog-breadcrumbs")}
      aria-label="Breadcrumbs"
    >
      <ul className="breadcrumbs">
        <li className="breadcrumbs__item">
          <Link className="breadcrumbs__link" to="/">
            Docs
          </Link>
        </li>
        <li className="breadcrumbs__item">
          <Link className="breadcrumbs__link" to={BLOG_PATH}>
            Blog
          </Link>
        </li>
        <li className="breadcrumbs__item breadcrumbs__item--active">
          <span className="breadcrumbs__link" aria-current="page">
            {title}
          </span>
        </li>
      </ul>
    </nav>
  );
}
