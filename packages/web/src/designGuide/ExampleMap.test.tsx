// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import type { MapCairnMapElement } from "@mapcairn/map";
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HostProvider, useHostMessageStore } from "../host/HostProvider";
import { ExampleMap } from "./ExampleMap";

/**
 * A stand-in for the element the host defines: it declares the properties the
 * page sets, which React 19 sets only on a property the element has. The real
 * element is covered in `packages/map` and by the browser tests.
 */
vi.mock("@mapcairn/map", async (importOriginal) => {
  const original = await importOriginal<object>();
  return {
    ...original,
    defineMapCairnElement: () => {
      if (customElements.get("mapcairn-map") !== undefined) {
        return;
      }
      customElements.define(
        "mapcairn-map",
        class extends HTMLElement {
          services: unknown;
          messageStore: unknown;
        },
      );
    },
  };
});

afterEach(() => {
  document.documentElement.removeAttribute("dir");
});

function renderMap(props: { label?: string } = {}) {
  const services = createFakeServices();
  let store: unknown;
  function Probe() {
    store = useHostMessageStore();
    return null;
  }
  const view = render(
    <HostProvider services={services}>
      <Probe />
      <ExampleMap {...props} />
    </HostProvider>,
  );
  const element = view.container.querySelector(
    "mapcairn-map",
  ) as unknown as MapCairnMapElement;
  return { services, store, element };
}

describe("ExampleMap", () => {
  it("is given the host's services and the host's one message store", () => {
    const { element, services, store } = renderMap();

    expect(element.services).toBe(services);
    expect(element.messageStore).toBe(store);
  });

  it("draws the world with the search tool, and sets no main landmark", () => {
    const { element } = renderMap();

    expect(element.getAttribute("tools")).toBe("search");
    expect(element.getAttribute("zoom")).toBe("1");
    expect(element.hasAttribute("main-landmark")).toBe(false);
  });

  it("names the map when given a label, and leaves it unnamed otherwise", () => {
    expect(renderMap({ label: "First" }).element.getAttribute("label")).toBe(
      "First",
    );
    expect(renderMap().element.hasAttribute("label")).toBe(false);
  });

  it("follows the page's reading direction", () => {
    document.documentElement.setAttribute("dir", "rtl");

    expect(renderMap().element.getAttribute("dir")).toBe("rtl");
  });
});
