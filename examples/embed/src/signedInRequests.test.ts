// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { signedInRequests } from "./signedInRequests";

const API = "https://api.example.test";

describe("signedInRequests", () => {
  it("adds the token to a request for the host's own server only", async () => {
    const token = vi.fn(async () => "token-1");
    const requestInit = signedInRequests(API, token);
    expect(await requestInit({ url: `${API}/layers/huts.json` })).toEqual({
      headers: { Authorization: "Bearer token-1" },
    });
    expect(
      await requestInit({ url: "https://tile.openstreetmap.org/1/2/3.png" }),
    ).toBeUndefined();
    expect(token).toHaveBeenCalledOnce();
  });

  it("asks for the token again for each request, so a refreshed one is used", async () => {
    const tokens = ["a", "b"];
    const requestInit = signedInRequests(API, async () => tokens.shift() ?? "");
    await requestInit({ url: `${API}/1` });
    expect(await requestInit({ url: `${API}/2` })).toEqual({
      headers: { Authorization: "Bearer b" },
    });
  });

  it("is not fooled by an origin that only starts with the host's", async () => {
    const requestInit = signedInRequests(API, async () => "t");
    expect(await requestInit({ url: `${API}.evil.test/x` })).toBeUndefined();
  });

  it("answers nothing for a URL it cannot read", async () => {
    const requestInit = signedInRequests(API, async () => "t");
    expect(await requestInit({ url: "not a url" })).toBeUndefined();
  });
});
