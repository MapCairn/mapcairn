/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Child } from "hono/jsx";
import { describe, expect, it } from "vitest";
import { renderFragment } from "./render";

/*
 * What the host's server-side renderer (`hono/jsx`) does with untrusted text
 * and with the props that React spells differently. The pages are written
 * against these results, and a security review reads this file first.
 */

/** A string every kind of escaping has to deal with. */
const HOSTILE = `& < > " ' \` </script>`;

/** An attribute payload that would run script if the value were not quoted. */
const BREAKOUT = `x" onmouseover="alert(1)`;

function Bold({ text }: { readonly text: string }) {
  return <b>{text}</b>;
}

function Wrapper({ children }: { readonly children?: Child }) {
  return <section>{children}</section>;
}

describe("the pragma", () => {
  it("renders a string of markup, not a React element, in a file that names hono/jsx", async () => {
    // Under Vitest the React plugin is in use. If the pragma lost to it, this
    // would be an object, and the page would be rendered by React instead.
    expect(await renderFragment(<p>x</p>)).toBe("<p>x</p>");
  });
});

describe("text", () => {
  it("escapes & < > \" and ' in text", async () => {
    expect(await renderFragment(<p>{HOSTILE}</p>)).toBe(
      "<p>&amp; &lt; &gt; &quot; &#39; ` &lt;/script&gt;</p>",
    );
  });

  it("escapes text that comes through a nested component, an array and a wrapper", async () => {
    const html = await renderFragment(
      <Wrapper>
        <Bold text="<i>" />
        {["<a>", <Bold key="b" text="&" />]}
      </Wrapper>,
    );
    expect(html).toBe(
      "<section><b>&lt;i&gt;</b>&lt;a&gt;<b>&amp;</b></section>",
    );
  });

  it("writes nothing for null, undefined and false, and writes 0", async () => {
    expect(await renderFragment(<p>{null}</p>)).toBe("<p></p>");
    expect(await renderFragment(<p>{undefined}</p>)).toBe("<p></p>");
    expect(await renderFragment(<p>{false}</p>)).toBe("<p></p>");
    expect(await renderFragment(<p>{0}</p>)).toBe("<p>0</p>");
    expect(await renderFragment(<p>{[null, "a", undefined, false]}</p>)).toBe(
      "<p>a</p>",
    );
  });
});

describe("attributes", () => {
  it("quotes a value and escapes the characters that would end it", async () => {
    const html = await renderFragment(<span title={BREAKOUT}>x</span>);
    expect(html).toBe(
      '<span title="x&quot; onmouseover=&quot;alert(1)">x</span>',
    );
    expect(html).not.toContain('" onmouseover=');
  });

  it("escapes & < > and ' in a value", async () => {
    expect(await renderFragment(<span title={HOSTILE}>x</span>)).toBe(
      '<span title="&amp; &lt; &gt; &quot; &#39; ` &lt;/script&gt;">x</span>',
    );
  });

  it("quotes an href, so a space in it cannot start another attribute", async () => {
    expect(await renderFragment(<a href="/a b onfocus=x">x</a>)).toBe(
      '<a href="/a b onfocus=x">x</a>',
    );
  });

  it("leaves out an attribute whose value is undefined or null, and writes a boolean one as its name", async () => {
    expect(
      await renderFragment(<p data-a={undefined} data-b={null} hidden />),
    ).toBe('<p hidden=""></p>');
  });
});

describe("the props React spells in its own way", () => {
  it("turns className into class and htmlFor into for", async () => {
    expect(
      await renderFragment(
        <label className="a b" htmlFor="c">
          x
        </label>,
      ),
    ).toBe('<label class="a b" for="c">x</label>');
  });

  it("turns camelCase SVG attributes into their hyphenated names", async () => {
    expect(
      await renderFragment(
        <svg viewBox="0 0 1 1" strokeWidth="2" fillRule="evenodd">
          <title>t</title>
          <path strokeLinecap="round" clipPath="url(#a)" d="M0" />
        </svg>,
      ),
    ).toBe(
      '<svg viewBox="0 0 1 1" stroke-width="2" fill-rule="evenodd"><title>t</title><path stroke-linecap="round" clip-path="url(#a)" d="M0"></path></svg>',
    );
  });

  it("does not convert charSet, crossOrigin or defaultChecked, so the pages write the HTML names", async () => {
    // Attribute names are case-insensitive in HTML, so `charSet` and
    // `crossOrigin` still work in a browser; `defaultChecked` is not an
    // attribute at all, which is why a page writes `checked`.
    expect(await renderFragment(<meta charSet="utf-8" />)).toBe(
      '<meta charSet="utf-8"/>',
    );
    expect(await renderFragment(<link crossOrigin="anonymous" />)).toBe(
      '<link crossorigin="anonymous"/>',
    );
    expect(await renderFragment(<input defaultChecked />)).toBe(
      '<input defaultChecked="true"/>',
    );
    expect(await renderFragment(<input checked />)).toBe('<input checked=""/>');
    expect(await renderFragment(<meta charset="utf-8" />)).toBe(
      '<meta charset="utf-8"/>',
    );
  });
});

describe("raw output", () => {
  it("writes the value of dangerouslySetInnerHTML as it is, and nothing else", async () => {
    expect(
      await renderFragment(
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: this test is about the one raw route.
          dangerouslySetInnerHTML={{ __html: "a<b" }}
        />,
      ),
    ).toBe("<script>a<b</script>");
  });

  it("does not treat a string child that looks like markup as raw", async () => {
    expect(await renderFragment(<p>{"<script>alert(1)</script>"}</p>)).toBe(
      "<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>",
    );
  });
});
