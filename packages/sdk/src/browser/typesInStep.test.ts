// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The bundle declares its element, event map and option types itself, beside
 * `@mapcairn/map`'s. These hold the two in step. They differ on purpose in
 * `services`, where the bundle takes a page's providers only, and so in the
 * `this` of the element's listeners, and in `requestInit`, which only `mountMap` offers because it builds the adapter that applies it, and in `messageStore`, which a page hands
 * to the element in `@mapcairn/map` and the bundle, which builds its own
 * services, does not offer: the bundle's element is made by the same class, so
 * a page that sets it still works at run time, but it is untyped there. The assertions are of types, so
 * `pnpm run typecheck` is what fails when they drift.
 */
import type { Services } from "@mapcairn/core";
import type * as map from "@mapcairn/map";
import { describe, expectTypeOf, it } from "vitest";
import type * as browser from "./index";

/** The element's properties that both declare alike. */
type SharedProperty =
  | "basemap"
  | "theme"
  | "label"
  | "language"
  | "tools"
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
  | "routing"
  | "selection";

describe("the types the bundle declares beside map's", () => {
  it("name the same events with the same details", () => {
    expectTypeOf<browser.MapCairnMapEventMap>().toEqualTypeOf<map.MapCairnMapEventMap>();
  });

  it("have the same options, apart from what services takes, requestInit and messageStore", () => {
    expectTypeOf<keyof browser.MapCairnOptions>().toEqualTypeOf<
      Exclude<keyof map.MapCairnOptions, "messageStore"> | "requestInit"
    >();
    expectTypeOf<
      Omit<browser.MapCairnOptions, "services" | "requestInit">
    >().toEqualTypeOf<Omit<map.MapCairnOptions, "services" | "messageStore">>();
  });

  it("give the element the same members, apart from what services takes, requestInit and messageStore", () => {
    expectTypeOf<keyof browser.MapCairnMapElement>().toEqualTypeOf<
      Exclude<keyof map.MapCairnMapElement, "messageStore">
    >();
    expectTypeOf<
      Pick<browser.MapCairnMapElement, SharedProperty>
    >().toEqualTypeOf<Pick<map.MapCairnMapElement, SharedProperty>>();
  });

  it("make every option a property of the element, but requestInit", () => {
    expectTypeOf<
      Exclude<keyof browser.MapCairnOptions, "requestInit">
    >().toExtend<keyof browser.MapCairnMapElement>();
    expectTypeOf<Exclude<keyof map.MapCairnOptions, "requestInit">>().toExtend<
      keyof map.MapCairnMapElement
    >();
  });

  it("read tools as an array and set it from an array or text, on each element type", () => {
    for (const element of [
      {} as browser.MapCairnMapElement,
      {} as map.MapCairnMapElement,
    ]) {
      expectTypeOf(element.tools).toEqualTypeOf<
        readonly map.MapTool[] | undefined
      >();
      element.tools = ["search", "draw"];
      element.tools = "search draw";
      element.tools = undefined;
    }
  });

  it("take as providers a part of Services, member for member", () => {
    expectTypeOf<browser.MapCairnProviders>().toEqualTypeOf<
      Pick<Partial<Services>, Provider>
    >();
  });
});

describe("the names both routes share", () => {
  it("are the same types, so a value of one is a value of the other", () => {
    expectTypeOf<browser.MapHandleEvents>().toEqualTypeOf<map.MapHandleEvents>();
  });

  it("are taken by mountMap", () => {
    expectTypeOf<typeof browser.mountMap>()
      .parameter(1)
      .toEqualTypeOf<browser.MapCairnOptions | undefined>();
  });
});
