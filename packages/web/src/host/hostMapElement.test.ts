// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices, createMessageStore } from "@mapcairn/core";
import type { MapCairnMapElement } from "@mapcairn/map";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createHostMapElement } from "./hostMapElement";

/** A stand-in for the element, which keeps what the page sets on it. */
class StandIn extends HTMLElement {
  services: unknown;
  messageStore: unknown;
  notes: unknown;
}

if (customElements.get("mapcairn-map") === undefined) {
  customElements.define("mapcairn-map", StandIn);
}

function deps() {
  const services = createFakeServices();
  return {
    document,
    services,
    messageStore: createMessageStore(services),
    defineElement: vi.fn(),
  };
}

afterEach(() => {
  document.documentElement.removeAttribute("dir");
});

describe("createHostMapElement", () => {
  it("defines the element before making one", () => {
    const given = deps();
    const order: string[] = [];
    given.defineElement.mockImplementation(() => order.push("define"));
    const create = vi.spyOn(document, "createElement");
    create.mockImplementation((...args) => {
      order.push("create");
      return Document.prototype.createElement.apply(document, args);
    });

    createHostMapElement(given);

    expect(order).toEqual(["define", "create"]);
    create.mockRestore();
  });

  it("gives the element the host's services and message store", () => {
    const given = deps();
    const element = createHostMapElement(given) as MapCairnMapElement;

    expect(element.services).toBe(given.services);
    expect(element.messageStore).toBe(given.messageStore);
  });

  it("writes attributes: text and numbers as text, true as a boolean attribute, and nothing for false or undefined", () => {
    const element = createHostMapElement(deps(), {
      attributes: {
        tools: "search",
        zoom: 2,
        "main-landmark": true,
        label: undefined,
        hidden: false,
      },
    });

    expect(element.getAttribute("tools")).toBe("search");
    expect(element.getAttribute("zoom")).toBe("2");
    expect(element.getAttribute("main-landmark")).toBe("");
    expect(element.hasAttribute("label")).toBe(false);
    expect(element.hasAttribute("hidden")).toBe(false);
  });

  it("gives the element its object properties and its class, with the host's services winning over a property of the same name", () => {
    const given = deps();
    const notes = { privacy: "host.notes.privacy" };
    const element = createHostMapElement(given, {
      properties: { notes, services: undefined } as never,
      className: "stage",
    }) as MapCairnMapElement;

    expect(element.notes).toBe(notes);
    expect(element.services).toBe(given.services);
    expect(element.className).toBe("stage");
  });

  it("is given the page's reading direction, left to right when it names none, and follows it", async () => {
    const element = createHostMapElement(deps());
    expect(element.getAttribute("dir")).toBe("ltr");

    document.documentElement.dir = "rtl";
    await vi.waitFor(() => expect(element.getAttribute("dir")).toBe("rtl"));

    document.documentElement.dir = "ltr";
    await vi.waitFor(() => expect(element.getAttribute("dir")).toBe("ltr"));
  });

  it("starts from a right-to-left page", () => {
    document.documentElement.dir = "rtl";

    expect(createHostMapElement(deps()).getAttribute("dir")).toBe("rtl");
  });
});
