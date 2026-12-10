/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import type { ErrorPageKind } from "../../app/errorPageCopy";
import { ENGLISH } from "../../i18n/hostLanguages";
import { renderFragment } from "../render";
import { ErrorPage } from "./ErrorPage";

/** The error page of a kind, as the server writes it, parsed into a detached element. */
async function errorPage(kind: ErrorPageKind): Promise<HTMLElement> {
  const container = document.createElement("div");
  container.innerHTML = await renderFragment(
    <ErrorPage kind={kind} messages={ENGLISH} />,
  );
  return container;
}

describe("the error page's cairn", () => {
  it("stands large above the not-found card, decorative and hidden from assistive technology", async () => {
    const page = await errorPage("not-found");
    const cairn = page.querySelector('[data-testid="error-cairn"]');
    expect(cairn).toHaveAttribute("aria-hidden", "true");
    expect(cairn?.querySelectorAll("polygon")).toHaveLength(8);
    expect(cairn?.nextElementSibling?.querySelector("h1")).toHaveTextContent(
      ENGLISH.t("app.error.notFound.title", {}),
    );
  });

  it("is left off the unexpected-failure page, which asks for an action", async () => {
    const page = await errorPage("unexpected");
    expect(page.querySelector('[data-testid="error-cairn"]')).toBeNull();
  });
});
