// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * A memo of one value, for a Lit element that builds a child's view as it
 * renders: a new object would draw the child again on every render, so the
 * last one is kept while every input is the same (`Object.is`). It does for an
 * element what `useMemo` does for a React part.
 *
 * @returns A function that gives the kept value, or makes and keeps a new one
 *   when an input differs.
 */
export function memoLast<Value>(): (
  inputs: readonly unknown[],
  make: () => Value,
) => Value {
  let kept:
    | { readonly inputs: readonly unknown[]; readonly value: Value }
    | undefined;
  return (inputs, make) => {
    if (kept === undefined || !sameInputs(kept.inputs, inputs)) {
      kept = { inputs, value: make() };
    }
    return kept.value;
  };
}

function sameInputs(
  before: readonly unknown[],
  after: readonly unknown[],
): boolean {
  return (
    before.length === after.length &&
    before.every((input, index) => Object.is(input, after[index]))
  );
}
