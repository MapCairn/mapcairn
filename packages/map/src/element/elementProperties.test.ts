// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineElement } from "./defineElement";
import { harness, mount } from "./elementTestHarness";
import type { ElementMount, MapCairnMapElement } from "./elementTypes";
import { MapCairnError } from "./MapCairnError";
import type { MapCairnOptions } from "./types";

let names = 0;

interface Setup {
  readonly name: string;
  readonly options: MapCairnOptions[];
}

/** Defines an element under a fresh name that mounts with the fake engine. */
function setup(wrap?: (mountFn: ElementMount) => ElementMount): Setup {
  names += 1;
  const name = `test-props-${names}`;
  const tools = harness();
  const options: MapCairnOptions[] = [];
  const draw: ElementMount = (element, given, slots) => {
    options.push(given);
    return mount(element, given, tools.dependencies, slots);
  };
  defineElement(name, {
    definition: "a test",
    waitsForServices: false,
    mount: wrap === undefined ? draw : wrap(draw),
  });
  return { name, options };
}

function make(
  { name }: Setup,
  attributes: Record<string, string> = {},
): MapCairnMapElement {
  const element = document.createElement(name) as MapCairnMapElement;
  element.getBoundingClientRect = () =>
    ({ height: 300, width: 400 }) as DOMRect;
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  return element;
}

/** Lets every microtask the element queued run, however deep. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe.each([
  ["basemap", "dark"],
  ["theme", "dark"],
  ["label", "Depots"],
  ["language", "en-GB"],
] as const)("the %s property", (name, value) => {
  const write = (element: MapCairnMapElement, to: unknown) =>
    Reflect.set(element, name, to);

  it("reads the attribute, and is undefined without one", () => {
    const element = make(setup());
    expect(element[name]).toBeUndefined();
    element.setAttribute(name, value);
    expect(element[name]).toBe(value);
  });

  it("writes the attribute, and removes it for undefined or null", () => {
    const element = make(setup());
    write(element, value);
    expect(element.getAttribute(name)).toBe(value);
    write(element, undefined);
    expect(element.hasAttribute(name)).toBe(false);
    write(element, value);
    write(element, null);
    expect(element.hasAttribute(name)).toBe(false);
  });
});

describe("the properties as a map is drawn", () => {
  it("gives what was set before the element connected to the map", async () => {
    const test = setup();
    const element = make(test);
    element.basemap = "dark";
    element.theme = "dark";
    element.label = "Depots";
    element.language = "en-GB";
    element.tools = ["draw", "settings"];
    document.body.append(element);
    await settle();
    expect(test.options[0]).toEqual({
      basemap: "dark",
      theme: "dark",
      label: "Depots",
      language: "en-GB",
      tools: ["draw", "settings"],
    });
  });

  it("keeps what a page set before the element was defined", async () => {
    names += 1;
    const name = `test-props-late-${names}`;
    const element = document.createElement(name) as MapCairnMapElement;
    element.getBoundingClientRect = () =>
      ({ height: 300, width: 400 }) as DOMRect;
    Object.assign(element, {
      basemap: "dark",
      theme: "light",
      label: "Early",
      language: "en-GB",
      tools: ["search"],
    });
    document.body.append(element);
    await settle();
    const tools = harness();
    const options: MapCairnOptions[] = [];
    defineElement(name, {
      definition: "a test",
      waitsForServices: false,
      mount: (host, given) => {
        options.push(given);
        return mount(host, given, tools.dependencies);
      },
    });
    await settle();
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({
      basemap: "dark",
      theme: "light",
      label: "Early",
      language: "en-GB",
      tools: ["search"],
    });
    expect(Object.hasOwn(element, "tools")).toBe(false);
    expect(element.getAttribute("tools")).toBe("search");
  });

  it("changes a showing map's theme, and back to system when it is unset", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    await settle();
    const handle = element.map;
    expect(handle).toBeDefined();
    const update = vi.spyOn(handle as never, "update");
    element.theme = "dark";
    expect(update).toHaveBeenLastCalledWith({ theme: "dark" });
    element.theme = undefined;
    expect(update).toHaveBeenLastCalledWith({ theme: "system" });
    expect(test.options).toHaveLength(1);
  });

  it("draws the map again when the label changes", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    await settle();
    element.label = "Depots";
    await settle();
    expect(test.options).toHaveLength(2);
    expect(test.options[1]?.label).toBe("Depots");
  });
});

describe("the tools property", () => {
  it("reads as an array, and as undefined without the attribute", () => {
    const element = make(setup());
    expect(element.tools).toBeUndefined();
    element.setAttribute("tools", " draw  settings ");
    expect(element.tools).toEqual(["draw", "settings"]);
    element.setAttribute("tools", "");
    expect(element.tools).toEqual([]);
  });

  it("writes an array as space-separated text, and keeps an empty one apart from none", () => {
    const element = make(setup());
    element.tools = ["draw", "settings"];
    expect(element.getAttribute("tools")).toBe("draw settings");
    element.tools = [];
    expect(element.getAttribute("tools")).toBe("");
    element.tools = undefined;
    expect(element.hasAttribute("tools")).toBe(false);
  });

  it("takes text too, as a framework that sets properties may give it", () => {
    const element = make(setup());
    Reflect.set(element, "tools", "draw settings");
    expect(element.getAttribute("tools")).toBe("draw settings");
    expect(element.tools).toEqual(["draw", "settings"]);
  });

  it("is the same map whether set as an array or as text", async () => {
    const test = setup();
    const fromArray = make(test);
    fromArray.tools = ["draw"];
    const fromText = make(test);
    Reflect.set(fromText, "tools", "draw");
    document.body.append(fromArray, fromText);
    await settle();
    expect(test.options[0]?.tools).toEqual(["draw"]);
    expect(test.options[1]?.tools).toEqual(["draw"]);
  });

  it("reports an unknown tool as mapcairn-error, as the attribute does", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const element = make(setup());
    element.tools = ["warp-drive"] as never;
    const seen = vi.fn();
    element.addEventListener("mapcairn-error", seen);
    document.body.append(element);
    await settle();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen.mock.calls[0]?.[0].detail).toBeInstanceOf(MapCairnError);
  });
});

describe("the mapcairn-ready event", () => {
  /** Counts the event on the element and on a parent, to check it bubbles. */
  function listen(element: MapCairnMapElement) {
    const onElement = vi.fn();
    const onParent = vi.fn();
    element.addEventListener("mapcairn-ready", onElement);
    element.parentElement?.addEventListener("mapcairn-ready", onParent);
    return { onElement, onParent };
  }

  it("is sent once the map is interactive, bubbling and composed, with no detail", async () => {
    const test = setup();
    const element = make(test);
    const section = document.createElement("section");
    document.body.append(section);
    section.append(element);
    const { onElement, onParent } = listen(element);
    expect(onElement).not.toHaveBeenCalled();
    await settle();
    await element.map?.ready;
    await settle();
    expect(onElement).toHaveBeenCalledTimes(1);
    expect(onParent).toHaveBeenCalledTimes(1);
    const event = onElement.mock.calls[0]?.[0] as CustomEvent;
    expect(event).toBeInstanceOf(CustomEvent);
    expect(event.bubbles).toBe(true);
    expect(event.composed).toBe(true);
    expect(event.detail).toBeNull();
  });

  it("is sent only when the map has resolved ready, not when it is drawn", async () => {
    let resolve: () => void = () => {};
    const test = setup((draw) => (host, given, slots) => {
      const handle = draw(host, given, slots);
      return {
        ...handle,
        ready: new Promise<void>((done) => {
          resolve = done;
        }),
      } as typeof handle;
    });
    const element = make(test);
    document.body.append(element);
    const seen = vi.fn();
    element.addEventListener("mapcairn-ready", seen);
    await settle();
    expect(seen).not.toHaveBeenCalled();
    resolve();
    await settle();
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("is sent again for the map drawn after a redraw, and again after a return", async () => {
    const test = setup();
    const element = make(test);
    document.body.append(element);
    const seen = vi.fn();
    element.addEventListener("mapcairn-ready", seen);
    await settle();
    await vi.waitFor(() => expect(seen).toHaveBeenCalledTimes(1));
    element.label = "Again";
    await settle();
    await vi.waitFor(() => expect(seen).toHaveBeenCalledTimes(2));
    element.remove();
    await settle();
    expect(seen).toHaveBeenCalledTimes(2);
    document.body.append(element);
    await settle();
    await vi.waitFor(() => expect(seen).toHaveBeenCalledTimes(3));
  });

  it("is not sent for a map that was removed before it was ready", async () => {
    let resolve: () => void = () => {};
    const test = setup((draw) => (host, given, slots) => {
      const handle = draw(host, given, slots);
      return {
        ...handle,
        ready: new Promise<void>((done) => {
          resolve = done;
        }),
      } as typeof handle;
    });
    const element = make(test);
    document.body.append(element);
    const seen = vi.fn();
    element.addEventListener("mapcairn-ready", seen);
    await settle();
    element.remove();
    await settle();
    resolve();
    await settle();
    expect(seen).not.toHaveBeenCalled();
  });

  it("is not sent for a map whose ready rejects, as a failed start does", async () => {
    const test = setup((draw) => (host, given, slots) => {
      const handle = draw(host, given, slots);
      return {
        ...handle,
        ready: Promise.reject(new Error("The engine could not start.")),
      } as typeof handle;
    });
    const element = make(test);
    document.body.append(element);
    const seen = vi.fn();
    element.addEventListener("mapcairn-ready", seen);
    await settle();
    expect(seen).not.toHaveBeenCalled();
  });
});
