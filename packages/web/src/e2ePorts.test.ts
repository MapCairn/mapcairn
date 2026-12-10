// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { e2ePorts } from "../e2e/support/ports";

describe("e2ePorts", () => {
  it("keeps the fixed defaults when no variable is set, as CI runs", () => {
    expect(e2ePorts({})).toEqual({
      host: "4173",
      browser: "4892",
      fixture: "4894",
    });
  });

  it("treats an empty variable as unset", () => {
    expect(
      e2ePorts({
        MAPCAIRN_E2E_PORT: "",
        MAPCAIRN_BROWSER_E2E_PORT: "",
        MAPCAIRN_FIXTURE_PORT: "",
      }),
    ).toEqual({ host: "4173", browser: "4892", fixture: "4894" });
  });

  it("derives the browser-route and fixture ports from the host port", () => {
    expect(e2ePorts({ MAPCAIRN_E2E_PORT: "4270" })).toEqual({
      host: "4270",
      browser: "4280",
      fixture: "4290",
    });
  });

  it("lets two runs in one block of ten host ports keep all six ports apart", () => {
    const runs = ["4270", "4271", "4272"].map((port) =>
      Object.values(e2ePorts({ MAPCAIRN_E2E_PORT: port })),
    );
    expect(new Set(runs.flat()).size).toBe(9);
  });

  it("lets an explicit variable win over the derived port", () => {
    expect(
      e2ePorts({
        MAPCAIRN_E2E_PORT: "4270",
        MAPCAIRN_BROWSER_E2E_PORT: "4299",
        MAPCAIRN_FIXTURE_PORT: "4298",
      }),
    ).toEqual({ host: "4270", browser: "4299", fixture: "4298" });
  });

  it("keeps a default for the port whose variable is not set when only the other is", () => {
    expect(e2ePorts({ MAPCAIRN_FIXTURE_PORT: "4298" })).toEqual({
      host: "4173",
      browser: "4892",
      fixture: "4298",
    });
  });

  it("rejects a host port that is not a port number", () => {
    expect(() => e2ePorts({ MAPCAIRN_E2E_PORT: "abc" })).toThrow(
      "MAPCAIRN_E2E_PORT must be a port number",
    );
  });

  it("rejects a host port whose derived ports would pass 65535", () => {
    expect(() => e2ePorts({ MAPCAIRN_E2E_PORT: "65530" })).toThrow(
      "MAPCAIRN_E2E_PORT must be a port number",
    );
  });
});
