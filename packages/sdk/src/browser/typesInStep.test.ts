// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The bundle declares its element, event map and option types itself, beside
 * `@mapcairn/map`'s. These hold the two in step. They differ on purpose in
 * `services`, where the bundle takes a page's providers only, and so in the
 * `this` of the element's listeners, and in `messageStore`, which a page hands
 * to the element in `@mapcairn/map` and the bundle, which builds its own
 * services, does not offer: the bundle's element is made by the same class, so
 * a page that sets it still works at run time, but it is untyped there. The assertions are of types, so
 * `pnpm run typecheck` is what fails when they drift.
 */
import type { Services } from "@mapcairn/core";
import type * as map from "@mapcairn/map";
import { describe, expectTypeOf, it } from "vitest";
import * as browser from "./index";

/** The element's properties that both declare alike. */
type SharedProperty =
  | "basemaps"
  | "layers"
  | "languages"
  | "view"
  | "map"
  | "layersState"
  | "notes"
  | "privacyHref"
  | "about"
  | "creditsLink"
  | "engineNotice"
  | "regionId"
  | "mainLandmark"
  | "brand";

/** What a page of the bundle may write as `services`. */
type Provider =
  | "search"
  | "suggestions"
  | "location"
  | "layerSource"
  | "routing";

describe("the types the bundle declares beside map's", () => {
  it("name the same events with the same details", () => {
    expectTypeOf<browser.MapCairnMapEventMap>().toEqualTypeOf<map.MapCairnMapEventMap>();
  });

  it("have the same options, apart from what services takes and messageStore", () => {
    expectTypeOf<keyof browser.MapCairnOptions>().toEqualTypeOf<
      Exclude<keyof map.MapCairnOptions, "messageStore">
    >();
    expectTypeOf<Omit<browser.MapCairnOptions, "services">>().toEqualTypeOf<
      Omit<map.MapCairnOptions, "services" | "messageStore">
    >();
  });

  it("give the element the same members, apart from what services takes and messageStore", () => {
    expectTypeOf<keyof browser.MapCairnMapElement>().toEqualTypeOf<
      Exclude<keyof map.MapCairnMapElement, "messageStore">
    >();
    expectTypeOf<
      Pick<browser.MapCairnMapElement, SharedProperty>
    >().toEqualTypeOf<Pick<map.MapCairnMapElement, SharedProperty>>();
  });

  it("take as providers a part of Services, member for member", () => {
    expectTypeOf<browser.MapCairnServices>().toEqualTypeOf<
      Pick<Partial<Services>, Provider>
    >();
  });

  it("name the services the map package takes as Partial<Services>", () => {
    expectTypeOf<map.MapCairnServices>().toEqualTypeOf<Partial<Services>>();
    expectTypeOf<map.MapCairnOptions["services"]>().toEqualTypeOf<
      map.MapCairnServices | undefined
    >();
  });
});

describe("the names the bundle kept for what it now calls as the map package does", () => {
  it("are the same types, so a value of one is a value of the other", () => {
    expectTypeOf<browser.MountMapOptions>().toEqualTypeOf<browser.MapCairnOptions>();
    expectTypeOf<browser.MountServices>().toEqualTypeOf<browser.MapCairnServices>();
    expectTypeOf<browser.MapEvents>().toEqualTypeOf<browser.MapHandleEvents>();
    expectTypeOf<browser.MapHandleEvents>().toEqualTypeOf<map.MapHandleEvents>();
  });

  it("are taken by mountMap alike", () => {
    expectTypeOf(browser.mountMap)
      .parameter(1)
      .toEqualTypeOf<browser.MapCairnOptions | undefined>();
    expectTypeOf<browser.MountMapOptions>().toMatchTypeOf<
      Parameters<typeof browser.mountMap>[1]
    >();
  });

  it("are registered by the same function under both names", () => {
    expectTypeOf(browser.defineMapElement).toEqualTypeOf<
      typeof browser.defineMapCairnElement
    >();
  });
});
