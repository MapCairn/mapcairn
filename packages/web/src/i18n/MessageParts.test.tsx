/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  type MessageKey,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { renderFragment } from "../server/render";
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
  const catalogue = (value: string) =>
    createMessageCatalogue(
      "en-GB",
      { "privacy.contact.body": value },
      EN_GB_CATALOGUE,
    );
  const KEY: MessageKey = "privacy.contact.body";

  it("puts each part where its placeholder is, around the text", async () => {
    const html = await renderFragment(
      <p>
        <MessageParts
          messages={catalogue("Write to {email}, or open {issues}.")}
          messageKey={KEY}
          parts={{
            email: <a href="mailto:a@b.c">a@b.c</a>,
            issues: <b>issues</b>,
          }}
        />
      </p>,
    );

    expect(html).toBe(
      '<p>Write to <a href="mailto:a@b.c">a@b.c</a>, or open <b>issues</b>.</p>',
    );
  });

  it("leaves a placeholder with no part as written", async () => {
    const html = await renderFragment(
      <p>
        <MessageParts
          messages={catalogue("Write to {email} or {phone}.")}
          messageKey={KEY}
          parts={{ email: "me" }}
        />
      </p>,
    );

    expect(html).toBe("<p>Write to me or {phone}.</p>");
  });

  it("uses a part more than once if the text names it twice", async () => {
    const html = await renderFragment(
      <p>
        <MessageParts
          messages={catalogue("{x} then {x}")}
          messageKey={KEY}
          parts={{ x: <i>x</i> }}
        />
      </p>,
    );

    expect(html).toBe("<p><i>x</i> then <i>x</i></p>");
  });

  it("escapes the catalogue's own text and a part given as text", async () => {
    const html = await renderFragment(
      <p>
        <MessageParts
          messages={catalogue("1 < 2 & {x}")}
          messageKey={KEY}
          parts={{ x: "<b>" }}
        />
      </p>,
    );

    expect(html).toBe("<p>1 &lt; 2 &amp; &lt;b&gt;</p>");
  });
});
