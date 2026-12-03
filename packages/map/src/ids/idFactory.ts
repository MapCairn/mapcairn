// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** How many factories this copy of the module has made. */
let factories = 0;

/** The length of the random part of a prefix, in base-36 digits. */
const SUFFIX_LENGTH = 6;

/** Makes the ids of one map, which never match those of another map. */
export interface IdFactory {
  /**
   * What every id of this factory starts with. It is the only part that
   * differs between two factories, so a framework that makes ids of its own
   * (React's `useId`) can be given it and stay apart too.
   */
  readonly prefix: string;
  /**
   * A new id for `name`, such as `"sheet"`: the prefix, the name and a number
   * that is not given out again by this factory. It holds only letters, digits
   * and hyphens, so it is safe in an `id`, an `aria-*` reference and a
   * selector.
   */
  next(name: string): string;
}

/**
 * Makes the factory for one map. Each has its own prefix, with a count of the
 * factories made by this copy of the module and a random part, so two maps on
 * a page never share an id, even when the page loads a second copy of this
 * module.
 */
export function createIdFactory(): IdFactory {
  factories += 1;
  const random = Math.random()
    .toString(36)
    .slice(2, 2 + SUFFIX_LENGTH);
  const prefix = `mc${factories}${random}-`;
  let issued = 0;
  return {
    prefix,
    next(name) {
      issued += 1;
      return `${prefix}${name}${issued}`;
    },
  };
}
