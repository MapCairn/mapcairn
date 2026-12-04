// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it } from "vitest";
import { accessibleName, screen, within } from "./domQueries";

/** Draws markup into the document's body. */
function draw(html: string): void {
  document.body.innerHTML = html;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("getByRole", () => {
  it("finds the roles the tags carry", () => {
    draw(`
      <header><h1>Title</h1></header>
      <nav aria-label="Pages"><ul><li><a href="/x">X</a></li></ul></nav>
      <main><h2>Part</h2><button type="button">Go</button>
        <img src="a.png" alt="A map"><img src="b.png" alt="">
        <input type="radio" id="r"><label for="r">Radio</label>
        <input type="checkbox" aria-label="Tick"><input type="range" aria-label="Level">
        <input type="text" aria-label="Words"><select aria-label="Pick"></select>
        <table><caption>Facts</caption><tr><th>A</th><td>1</td></tr></table>
        <fieldset><legend>Group name</legend></fieldset>
      </main>
      <footer>End</footer>`);

    for (const [role, name] of [
      ["banner", undefined],
      ["navigation", "Pages"],
      ["list", undefined],
      ["listitem", "X"],
      ["link", "X"],
      ["main", undefined],
      ["button", "Go"],
      ["img", "A map"],
      ["radio", "Radio"],
      ["checkbox", "Tick"],
      ["slider", "Level"],
      ["textbox", "Words"],
      ["combobox", "Pick"],
      ["table", "Facts"],
      ["row", undefined],
      ["columnheader", "A"],
      ["cell", "1"],
      ["group", "Group name"],
      ["contentinfo", undefined],
    ] as const) {
      expect(screen.getByRole(role, { name }), role).toBeInstanceOf(
        HTMLElement,
      );
    }
    expect(screen.queryByRole("presentation")).not.toBeNull();
    expect(screen.queryByRole("img", { name: "" })).toBeNull();
  });

  it("takes the explicit role over the tag's", () => {
    draw(
      `<div role="switch" aria-label="On"></div><a href="/" role="button">Go</a>`,
    );

    expect(screen.getByRole("switch", { name: "On" })).toBeTruthy();
    expect(screen.getByRole("button")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("reads a heading's level from its tag or aria-level", () => {
    draw(`<h2>Two</h2><div role="heading" aria-level="4">Four</div>`);

    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Two");
    expect(screen.getByRole("heading", { level: 4 }).textContent).toBe("Four");
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
  });

  it("makes a section a region only when it has a name, and a header or footer a landmark only outside sectioning content", () => {
    draw(`
      <section><h2>Unnamed</h2></section>
      <section aria-labelledby="t"><h2 id="t">Named</h2></section>
      <article><header>In</header><footer>In</footer></article>`);

    expect(screen.getAllByRole("region")).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Named" })).toBeTruthy();
    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.queryByRole("contentinfo")).toBeNull();
  });

  it("matches a name exactly or by pattern, with whitespace collapsed", () => {
    draw(`<a href="/">  View   on
      GitHub </a>`);

    expect(screen.getByRole("link", { name: "View on GitHub" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /github/i })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "GitHub" })).toBeNull();
  });

  it("leaves out hidden content unless asked, and out of a name", () => {
    draw(`
      <button type="button"><svg aria-hidden="true"><path/></svg>Reload<span hidden>no</span></button>
      <div aria-hidden="true"><a href="/">Hidden</a></div>
      <p hidden><a href="/h">Hidden too</a></p>
      <p style="display: none"><a href="/s">Styled</a></p>`);

    expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(screen.queryAllByRole("link", { hidden: true })).toHaveLength(3);
  });

  it("fails with the role and the options when there is none or more than one", () => {
    draw(`<a href="/a">A</a><a href="/b">B</a>`);

    expect(() => screen.getByRole("button", { name: /go/ })).toThrow(
      /No element has the role button/,
    );
    expect(() => screen.getByRole("link")).toThrow(
      /2 elements have the role link/,
    );
    expect(() => screen.queryByRole("link")).toThrow(/2 elements/);
    expect(() => screen.getAllByRole("button")).toThrow(/No element/);
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });
});

describe("accessibleName", () => {
  it("prefers aria-labelledby, then aria-label, then the content, then the title", () => {
    draw(`
      <span id="n">By reference</span>
      <button id="a" type="button" aria-labelledby="n" aria-label="Label">Content</button>
      <button id="b" type="button" aria-label=" Label ">Content</button>
      <button id="c" type="button">Content</button>
      <button id="d" type="button" title="Title"></button>
      <button id="e" type="button"></button>`);
    const name = (id: string) =>
      accessibleName(document.getElementById(id) as Element);

    expect(name("a")).toBe("By reference");
    expect(name("b")).toBe("Label");
    expect(name("c")).toBe("Content");
    expect(name("d")).toBe("Title");
    expect(name("e")).toBe("");
  });

  it("names an input by a wrapping label, and a region by its label only", () => {
    draw(
      `<label>Wrapped <input type="text"></label><section aria-label="Part">Text</section>`,
    );

    expect(screen.getByRole("textbox", { name: "Wrapped" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Part" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Text" })).toBeNull();
  });
});

describe("getByText", () => {
  it("reads an element's own text, exactly or by pattern", () => {
    draw(`<p>Hello <b>world</b></p><script>var x = "Hello";</script>`);

    expect(screen.getByText("Hello").localName).toBe("p");
    expect(screen.getByText("world").localName).toBe("b");
    expect(screen.getByText(/^wor/)).toBeTruthy();
    expect(screen.queryByText("Hello world")).toBeNull();
    expect(screen.getAllByText(/o/)).toHaveLength(2);
    expect(() => screen.getByText("Missing")).toThrow(
      /No element has the text/,
    );
    expect(() => screen.getAllByText("Missing")).toThrow(/No element/);
    expect(() => screen.getByText(/o/)).toThrow(/2 elements/);
    expect(() => screen.queryByText(/o/)).toThrow(/2 elements/);
  });
});

describe("getByTestId and within", () => {
  it("finds by data-testid, and within looks only inside its root", () => {
    draw(`
      <section id="a"><i data-testid="x">one</i></section>
      <section id="b"><i data-testid="x">two</i><i data-testid="y">y</i></section>`);
    const b = document.getElementById("b") as HTMLElement;

    expect(screen.getAllByTestId("x")).toHaveLength(2);
    expect(within(b).getByTestId("x").textContent).toBe("two");
    expect(within(b).queryByTestId("missing")).toBeNull();
    expect(within(b).queryAllByTestId("y")).toHaveLength(1);
    expect(() => screen.getByTestId("x")).toThrow(/2 elements/);
    expect(() => screen.getAllByTestId("none")).toThrow(/No element/);
    expect(within(b).getByText("two").localName).toBe("i");
    expect(within(b).queryAllByText("one")).toHaveLength(0);
    expect(within(b).queryByRole("region")).toBeNull();
  });
});
