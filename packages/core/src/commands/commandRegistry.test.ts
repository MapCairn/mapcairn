// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { createCommandRegistry } from "./commandRegistry";
import type { MapCommand, MapCommandGroup } from "./commandTypes";

const TOOLS: MapCommandGroup = { id: "tools", title: "Tools", order: 1 };
const LAYERS: MapCommandGroup = { id: "layers", title: "Layers", order: 2 };

function command(
  id: string,
  group: MapCommandGroup = TOOLS,
  extra: Partial<MapCommand> = {},
): MapCommand {
  return { id, title: id, group, run: () => undefined, ...extra };
}

function ids(commands: readonly MapCommand[]): string[] {
  return commands.map((entry) => entry.id);
}

describe("createCommandRegistry", () => {
  it("lists the commands of a source", () => {
    const registry = createCommandRegistry();
    registry.register("sdk", () => [command("a"), command("b")]);

    expect(ids(registry.commands())).toEqual(["a", "b"]);
  });

  it("is empty before anything is registered", () => {
    expect(createCommandRegistry().commands()).toEqual([]);
  });

  it("reads each source again on every call, so a later change shows", () => {
    const registry = createCommandRegistry();
    let loaded = false;
    registry.register("sdk", () => (loaded ? [command("a")] : []));

    expect(registry.commands()).toEqual([]);
    loaded = true;
    expect(ids(registry.commands())).toEqual(["a"]);
  });

  it("lets a host command beat an SDK command whichever registered first", () => {
    const hostFirst = createCommandRegistry();
    hostFirst.register("host", () => [command("a", TOOLS, { title: "Host" })]);
    hostFirst.register("sdk", () => [command("a", TOOLS, { title: "Sdk" })]);
    const sdkFirst = createCommandRegistry();
    sdkFirst.register("sdk", () => [command("a", TOOLS, { title: "Sdk" })]);
    sdkFirst.register("host", () => [command("a", TOOLS, { title: "Host" })]);

    expect(hostFirst.commands().map((entry) => entry.title)).toEqual(["Host"]);
    expect(sdkFirst.commands().map((entry) => entry.title)).toEqual(["Host"]);
  });

  it("lets the later registration win inside a tier", () => {
    const registry = createCommandRegistry();
    registry.register("host", () => [command("a", TOOLS, { title: "First" })]);
    registry.register("host", () => [command("a", TOOLS, { title: "Second" })]);

    expect(registry.commands().map((entry) => entry.title)).toEqual(["Second"]);
  });

  it("keeps the place of an overridden command", () => {
    const registry = createCommandRegistry();
    registry.register("sdk", () => [command("a"), command("b"), command("c")]);
    registry.register("host", () => [command("b", TOOLS, { title: "Host" })]);

    expect(ids(registry.commands())).toEqual(["a", "b", "c"]);
  });

  it("deduplicates before enabledWhen, so a disabled host command hides the SDK's", () => {
    const registry = createCommandRegistry();
    registry.register("sdk", () => [command("a"), command("b")]);
    registry.register("host", () => [
      command("a", TOOLS, { enabledWhen: () => false }),
    ]);

    expect(ids(registry.commands())).toEqual(["b"]);
  });

  it("leaves out a command whose enabledWhen is false and keeps one that is true", () => {
    const registry = createCommandRegistry();
    registry.register("sdk", () => [
      command("off", TOOLS, { enabledWhen: () => false }),
      command("on", TOOLS, { enabledWhen: () => true }),
    ]);

    expect(ids(registry.commands())).toEqual(["on"]);
  });

  it("removes a source when it is unregistered, once, and leaves the others", () => {
    const registry = createCommandRegistry();
    registry.register("sdk", () => [command("a")]);
    const unregister = registry.register("host", () => [command("b")]);

    unregister();
    unregister();

    expect(ids(registry.commands())).toEqual(["a"]);
  });

  it("treats the same source registered twice as two registrations", () => {
    const registry = createCommandRegistry();
    const source = () => [command("a")];
    const first = registry.register("host", source);
    registry.register("host", source);

    first();

    expect(ids(registry.commands())).toEqual(["a"]);
  });

  it("orders commands by group order, then by registration, whatever the source order", () => {
    const registry = createCommandRegistry();
    registry.register("sdk", () => [
      command("layer-1", LAYERS),
      command("tool-1"),
      command("layer-2", LAYERS),
      command("tool-2"),
    ]);

    expect(ids(registry.commands())).toEqual([
      "tool-1",
      "tool-2",
      "layer-1",
      "layer-2",
    ]);
  });

  it("lets a host command join an SDK group and take its title and order", () => {
    const registry = createCommandRegistry();
    registry.register("sdk", () => [command("tool"), command("layer", LAYERS)]);
    registry.register("host", () => [
      command("host-layer", { id: "layers", title: "Mine", order: 0 }),
    ]);

    const result = registry.commands();

    expect(ids(result)).toEqual(["tool", "layer", "host-layer"]);
    expect(result.map((entry) => entry.group)).toEqual([TOOLS, LAYERS, LAYERS]);
  });

  it("sorts a host-only group after every SDK group, by order then first use", () => {
    const registry = createCommandRegistry();
    const late: MapCommandGroup = { id: "late", title: "Late", order: 5 };
    const early: MapCommandGroup = { id: "early", title: "Early", order: -9 };
    const alsoEarly: MapCommandGroup = { id: "also", title: "Also", order: -9 };
    registry.register("host", () => [
      command("late", late),
      command("early", early),
      command("also", alsoEarly),
    ]);
    registry.register("sdk", () => [command("layer", LAYERS)]);

    expect(ids(registry.commands())).toEqual([
      "layer",
      "early",
      "also",
      "late",
    ]);
  });

  it("takes a host group's title and order from the first command that names it", () => {
    const registry = createCommandRegistry();
    registry.register("host", () => [
      command("a", { id: "mine", title: "First", order: 3 }),
      command("b", { id: "mine", title: "Second", order: 1 }),
    ]);

    expect(registry.commands().map((entry) => entry.group)).toEqual([
      { id: "mine", title: "First", order: 3 },
      { id: "mine", title: "First", order: 3 },
    ]);
  });

  it("takes a host-only group's title and order from its first enabled command", () => {
    const registry = createCommandRegistry();
    registry.register("host", () => [
      command(
        "a",
        { id: "mine", title: "First", order: 1 },
        { enabledWhen: () => false },
      ),
      command("b", { id: "mine", title: "Second", order: 2 }),
    ]);

    expect(registry.commands().map((entry) => entry.group)).toEqual([
      { id: "mine", title: "Second", order: 2 },
    ]);
  });

  it("removes the first registration when it is unregistered", () => {
    const registry = createCommandRegistry();
    const unregister = registry.register("sdk", () => [command("a")]);

    unregister();

    expect(registry.commands()).toEqual([]);
  });

  it("passes the optional fields and run through unchanged", () => {
    const registry = createCommandRegistry();
    const reason = () => "No";
    const run = () => undefined;
    const added = command("a", TOOLS, {
      unavailableReason: reason,
      detail: "On",
      keywords: ["x", "y"],
      run,
    });
    registry.register("sdk", () => [added]);

    expect(registry.commands()[0]).toEqual(added);
    expect(registry.commands()[0]?.unavailableReason).toBe(reason);
    expect(registry.commands()[0]?.run).toBe(run);
  });

  it("never reads enabledWhen of a command a host replaced", () => {
    const registry = createCommandRegistry();
    registry.register("sdk", () => [
      command("a", TOOLS, {
        enabledWhen: () => {
          throw new Error("read");
        },
      }),
    ]);
    registry.register("host", () => [command("a")]);

    expect(ids(registry.commands())).toEqual(["a"]);
  });
});
