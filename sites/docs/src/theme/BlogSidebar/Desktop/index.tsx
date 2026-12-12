// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { BlogSidebarItem } from "@docusaurus/plugin-content-blog";
import {
  BlogSidebarItemList,
  useVisibleBlogSidebarItems,
} from "@docusaurus/plugin-content-blog/client";
import BlogSidebarContent from "@theme/BlogSidebar/Content";
import type { Props } from "@theme/BlogSidebar/Desktop";
import { memo, type ReactNode } from "react";

/** The list of posts, in the classes of the documentation's tree so one set of rules draws both. */
function PostList({ items }: { readonly items: BlogSidebarItem[] }): ReactNode {
  return (
    <BlogSidebarItemList
      items={items}
      ulClassName="theme-doc-sidebar-menu menu__list"
      liClassName="menu__list-item"
      linkClassName="menu__link"
      linkActiveClassName="menu__link--active"
    />
  );
}

/**
 * The recent posts in the side column, where a documentation page has its
 * tree: the same rail, rows and current marker, under a small title.
 */
function BlogSidebarDesktop({ sidebar }: Props): ReactNode {
  const items = useVisibleBlogSidebarItems(sidebar.items);
  return (
    <aside className="page-frame__side">
      <nav
        aria-label="Blog recent posts navigation"
        className="menu thin-scrollbar"
      >
        <p className="page-frame__side-title">{sidebar.title}</p>
        <BlogSidebarContent
          items={items}
          ListComponent={PostList}
          yearGroupHeadingClassName="page-frame__side-year"
        />
      </nav>
    </aside>
  );
}

export default memo(BlogSidebarDesktop);
