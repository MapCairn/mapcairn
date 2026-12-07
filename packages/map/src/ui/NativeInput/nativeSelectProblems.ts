// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  nativeSelect,
  nativeSelectCaret,
  nativeSelectField,
} from "./NativeInput.css";

/**
 * What is wrong with how a select is drawn, for tests: it should carry the
 * shared class, sit in the shared wrapper beside one decorative caret, and be
 * the wrapper's only control. An empty list means it is drawn as every native
 * select of the interface is.
 */
export function nativeSelectProblems(select: HTMLSelectElement): string[] {
  const problems: string[] = [];
  if (select.className !== nativeSelect) {
    problems.push(`class is "${select.className}", not the shared one`);
  }
  const wrapper = select.parentElement;
  if (wrapper?.className !== nativeSelectField) {
    problems.push("is not inside the shared wrapper");
  }
  const caret = wrapper?.querySelector("svg");
  if (!caret?.getAttribute("class")?.includes(nativeSelectCaret)) {
    problems.push("has no caret in the shared style");
  }
  if (caret?.getAttribute("aria-hidden") !== "true") {
    problems.push("has a caret that is not hidden from assistive technology");
  }
  if (wrapper?.querySelectorAll("select, button, input").length !== 1) {
    problems.push("shares its wrapper with another control");
  }
  return problems;
}
