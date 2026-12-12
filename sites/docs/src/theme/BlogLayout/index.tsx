// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

import type { Props } from "@theme/BlogLayout";
import BlogSidebar from "@theme/BlogSidebar";
import Layout from "@theme/Layout";
import type { ReactNode } from "react";

/**
 * The blog's page frame, drawn the way a documentation page is: the side
 * column on the left (the recent posts where the docs have their tree), the
 * text in a column beside it and the contents on the right, all inside the
 * header's container. The framework's own frame is a loose row whose edges
 * miss the header's, so the two parts of the site looked like two sites.
 * `frame.spec.ts` keeps the columns where the documentation's are.
 */
export default function BlogLayout(props: Props): ReactNode {
  const { sidebar, toc, children, ...layoutProps } = props;
  return (
    <Layout {...layoutProps}>
      <div className="page-frame">
        <BlogSidebar sidebar={sidebar} />
        <main className="page-frame__main">
          <div className="row">
            <div className="col col--9">{children}</div>
            {toc ? <div className="col col--3">{toc}</div> : null}
          </div>
        </main>
      </div>
    </Layout>
  );
}
