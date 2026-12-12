/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { renderFragment } from "../server/render";
import { HOST_MESSAGES } from "./hostMessages";
import { MessageParts, splitAroundPlaceholders } from "./MessageParts";

describe("splitAroundPlaceholders", () => {
  it("returns one piece of text when there is no placeholder", () => {
    expect(splitAroundPlaceholders("Plain text.")).toEqual(["Plain text."]);
  });

  it("alternates text and placeholder names", () => {
    expect(splitAroundPlaceholders("See {link} or {mail}.")).toEqual([
      "See ",
      { placeholder: "link" },
      " or ",
      { placeholder: "mail" },
      ".",
    ]);
  });

  it("keeps a placeholder at either end and drops empty text", () => {
    expect(splitAroundPlaceholders("{a}{b}")).toEqual([
      { placeholder: "a" },
      { placeholder: "b" },
    ]);
  });

  it("repeats a name used twice", () => {
    expect(splitAroundPlaceholders("{a} and {a}")).toEqual([
      { placeholder: "a" },
      " and ",
      { placeholder: "a" },
    ]);
  });
});

describe("MessageParts", () => {
  const KEY = "privacy.contact.body";

  it("puts each part where its placeholder is, around the text", async () => {
    const html = await renderFragment(
      <p>
        <MessageParts
          messageKey={KEY}
          parts={{
            email: <a href="mailto:a@b.c">a@b.c</a>,
            issues: <b>issues</b>,
          }}
        />
      </p>,
    );

    expect(html).toBe(
      '<p>For a question or concern about privacy, write to <a href="mailto:a@b.c">a@b.c</a>, or open an issue on <b>issues</b>.</p>',
    );
    expect(HOST_MESSAGES[KEY]).toContain("{email}");
  });

  it("leaves a placeholder with no part as written", async () => {
    const html = await renderFragment(
      <p>
        <MessageParts messageKey={KEY} parts={{ email: "me" }} />
      </p>,
    );

    expect(html).toContain("write to me, or open an issue on {issues}.");
  });

  it("escapes a part given as text", async () => {
    const html = await renderFragment(
      <p>
        <MessageParts messageKey={KEY} parts={{ email: "<b>", issues: "&" }} />
      </p>,
    );

    expect(html).toContain("write to &lt;b&gt;, or open an issue on &amp;.");
  });
});
