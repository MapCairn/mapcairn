// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * What a mounted map lends its controller it takes back: each connection is
 * released, when the interface lends anew and when the map is destroyed.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type * as controllerModule from "../controller/createMapController";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";

const connections = vi.hoisted(() => ({ made: 0, released: 0 }));

vi.mock("../controller/createMapController", async (original) => {
  const real = await original<typeof controllerModule>();
  return {
    createMapController: (
      ...given: Parameters<typeof real.createMapController>
    ) => {
      const controller = real.createMapController(...given);
      return {
        ...controller,
        connect: (...reader: Parameters<typeof controller.connect>) => {
          const release = controller.connect(...reader);
          connections.made += 1;
          return () => {
            connections.released += 1;
            release();
          };
        },
      };
    },
  };
});

afterEach(destroyMounted);

describe("what a mounted map lends its controller", () => {
  it("is taken back, every time, by the time the map is destroyed", async () => {
    const element = container();
    const handle = mountOn(element, harness(), { tools: ["draw"] });
    await drawn(handle);
    await button(element, "Draw shapes");
    expect(connections.made).toBeGreaterThan(0);
    expect(connections.released).toBe(connections.made - 1);
    handle.destroy();
    expect(connections.released).toBe(connections.made);
  });
});
