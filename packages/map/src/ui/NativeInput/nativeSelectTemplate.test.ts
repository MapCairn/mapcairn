// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { html, render } from "lit";
import { describe, expect, it } from "vitest";
import { nativeSelect } from "./NativeInput.css";
import { nativeSelectProblems } from "./nativeSelectProblems";
import { nativeSelectTemplate } from "./nativeSelectTemplate";

describe("nativeSelectTemplate", () => {
  it("wraps the select it is given with one decorative caret, and leaves the select the one control", () => {
    const host = document.createElement("div");
    render(
      nativeSelectTemplate(
        html`<select class=${nativeSelect}><option>One</option></select>`,
      ),
      host,
    );

    expect(
      nativeSelectProblems(host.querySelector("select") as HTMLSelectElement),
    ).toEqual([]);
  });

  it("reports a select left out of the style", () => {
    const host = document.createElement("div");
    render(nativeSelectTemplate(html`<select class=""></select>`), host);

    expect(
      nativeSelectProblems(host.querySelector("select") as HTMLSelectElement),
    ).toEqual(['class is "", not the shared one']);
  });
});
