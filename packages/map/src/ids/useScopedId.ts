// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createContext, useContext, useState } from "react";
import { createIdFactory, type IdFactory } from "./idFactory";

/**
 * The factory of the map this tree belongs to, or null for a tree that is
 * not a mounted map. Set by {@link MountedServicesProvider}.
 */
export const IdFactoryContext = createContext<IdFactory | null>(null);

/** The factory for a tree that has none of its own, made when first needed. */
let outsideAMount: IdFactory | undefined;

function factoryFor(scoped: IdFactory | null): IdFactory {
  if (scoped) {
    return scoped;
  }
  outsideAMount ??= createIdFactory();
  return outsideAMount;
}

/**
 * An id for `name` that is the same for the life of the component and never
 * matches one of another map, as the ids of a mounted map come from that map's
 * factory. Deletable once its callers are not React.
 *
 * @remarks Not for a component that is rendered on a server and hydrated: the
 *   number depends on how many ids were asked for before it, which the server
 *   and the browser do not share. The interface draws in the browser only.
 */
export function useScopedId(name: string): string {
  const factory = factoryFor(useContext(IdFactoryContext));
  const [id] = useState(() => factory.next(name));
  return id;
}
