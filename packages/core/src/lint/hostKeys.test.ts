// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, expectTypeOf, it } from "vitest";
import { EN_GB_CATALOGUE } from "../messages/en-GB";
import type { HostMessageKey, SdkMessageKey } from "../messages/languagePack";
import type { MessageKey } from "../ports/messages";
import { type HOST_MESSAGE_KEY_PREFIXES, isHostMessageKey } from "./hostKeys";

type PrefixedKey = Extract<
  MessageKey,
  `${(typeof HOST_MESSAGE_KEY_PREFIXES)[number]}${string}`
>;

describe("the host key prefixes", () => {
  it("name the same keys as the HostMessageKey type, and the rest are SDK keys", () => {
    expectTypeOf<PrefixedKey>().toEqualTypeOf<HostMessageKey>();
    expectTypeOf<
      Exclude<MessageKey, PrefixedKey>
    >().toEqualTypeOf<SdkMessageKey>();
  });

  it("split the English keys into two sets that are not empty", () => {
    const keys = Object.keys(EN_GB_CATALOGUE);
    const host = keys.filter(isHostMessageKey);
    expect(host.length).toBeGreaterThan(0);
    expect(host.length).toBeLessThan(keys.length);
  });

  it("match a key by its start only", () => {
    expect(isHostMessageKey("layer.cyclones.name")).toBe(true);
    expect(isHostMessageKey("privacy.contact.issuesLink")).toBe(true);
    expect(isHostMessageKey("layers.key.title")).toBe(false);
    expect(isHostMessageKey("tools.layer.x")).toBe(false);
  });
});
