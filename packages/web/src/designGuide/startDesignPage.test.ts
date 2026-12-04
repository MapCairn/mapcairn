// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices, type Services } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FontGateResult } from "./fontGate";
import { startDesignPage } from "./startDesignPage";

/** What the guide's server markup holds, as far as the script reads it. */
const PAGE = `
  <a href="#design-guide-main" data-skip-link>Skip to content</a>
  <div data-theme-control><span>Loading the theme control</span></div>
  <p data-testid="font-gate" data-font-loaded="pending">
    <span data-font-gate-icon><svg><path d=""></path></svg></span>
    <span data-font-gate-message>Checking which font is rendering</span>
  </p>
  <main id="design-guide-main" tabindex="-1">
    <div data-example-map data-label="Example map"><p>Loading the map</p></div>
    <div data-example-map></div>
  </main>`;

/** A stand-in for the element, which keeps what the page sets on it. */
class StandIn extends HTMLElement {
  services: unknown;
  messageStore: unknown;
}

if (customElements.get("mapcairn-map") === undefined) {
  customElements.define("mapcairn-map", StandIn);
}

const loaded = (): Promise<FontGateResult> =>
  Promise.resolve({ loaded: true, reason: "" });

function start(
  services: Services = createFakeServices(),
  checkFont: () => Promise<FontGateResult> = loaded,
) {
  const installErrorReporting = vi.fn(() => () => undefined);
  const defineElement = vi.fn();
  startDesignPage({
    document,
    createServices: () => services,
    defineElement,
    installErrorReporting,
    checkFont,
  });
  return { services, installErrorReporting, defineElement };
}

/** Lets the font check's promise chain settle. */
async function settle(): Promise<void> {
  await new Promise((done) => setTimeout(done, 0));
}

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("dir");
});

describe("startDesignPage", () => {
  it("installs error reporting before it builds the services, so a failure building them is reported", () => {
    const order: string[] = [];
    const failure = new Error("services failed");

    expect(() =>
      startDesignPage({
        document,
        createServices: () => {
          order.push("services");
          throw failure;
        },
        defineElement: vi.fn(),
        installErrorReporting: () => {
          order.push("reporting");
          return () => undefined;
        },
        checkFont: loaded,
      }),
    ).toThrow(failure);
    expect(order).toEqual(["reporting", "services"]);
  });

  it("starts reporting errors before it does anything else", () => {
    document.body.innerHTML = PAGE;
    const { installErrorReporting } = start();
    expect(installErrorReporting).toHaveBeenCalledOnce();
  });

  it("puts the theme control where the server left its loading text, with the stored choice selected", () => {
    document.body.innerHTML = PAGE;
    const services = createFakeServices();
    services.settings.set({ theme: "light" });
    start(services);

    const group = document.querySelector('[role="radiogroup"]');
    expect(group?.getAttribute("aria-label")).toBe("Theme");
    expect(document.body).not.toHaveTextContent("Loading the theme control");
    const checked = [...document.querySelectorAll("input")].filter(
      (input) => input.checked,
    );
    expect(checked.map((input) => input.value)).toEqual(["light"]);
  });

  it("stores a choice through the settings service and follows the setting from elsewhere", () => {
    document.body.innerHTML = PAGE;
    const { services } = start();
    const dark = document.querySelector<HTMLInputElement>(
      'input[value="dark"]',
    );
    dark?.click();
    expect(services.settings.get().theme).toBe("dark");

    services.settings.set({ theme: "system" });
    const checked = [...document.querySelectorAll("input")].filter(
      (input) => input.checked,
    );
    expect(checked.map((input) => input.value)).toEqual(["system"]);
  });

  it("shows the font gate's result as data and in words", async () => {
    document.body.innerHTML = PAGE;
    start();
    await settle();
    const gate = document.querySelector('[data-testid="font-gate"]');
    expect(gate).toHaveAttribute("data-font-loaded", "true");
    expect(gate).toHaveTextContent("IBM Plex Sans loaded");
  });

  it("shows a font that did not load, with the reason", async () => {
    document.body.innerHTML = PAGE;
    start(createFakeServices(), () =>
      Promise.resolve({ loaded: false, reason: "Weight 600 is not loaded." }),
    );
    await settle();
    const gate = document.querySelector('[data-testid="font-gate"]');
    expect(gate).toHaveAttribute("data-font-loaded", "false");
    expect(gate).toHaveTextContent("Weight 600 is not loaded.");
  });

  it("reports a check that throws as a font that did not load", async () => {
    document.body.innerHTML = PAGE;
    start(createFakeServices(), () => Promise.reject(new Error("broken")));
    await settle();
    const gate = document.querySelector('[data-testid="font-gate"]');
    expect(gate).toHaveAttribute("data-font-loaded", "false");
    expect(gate).toHaveTextContent("The font check failed.");
  });

  it("draws a map in each box, with the label the box asks for, the host's services and one message store", () => {
    document.body.innerHTML = PAGE;
    const { services, defineElement } = start();

    const maps = [
      ...document.querySelectorAll<StandIn>(
        "[data-example-map] > mapcairn-map",
      ),
    ];
    expect(maps).toHaveLength(2);
    expect(maps.map((map) => map.getAttribute("label"))).toEqual([
      "Example map",
      null,
    ]);
    expect(maps[0]?.services).toBe(services);
    expect(maps[0]?.messageStore).toBe(maps[1]?.messageStore);
    expect(maps[0]?.getAttribute("tools")).toBe("search");
    expect(maps[0]?.hasAttribute("main-landmark")).toBe(false);
    expect(document.body).not.toHaveTextContent("Loading the map");
    expect(defineElement).toHaveBeenCalled();
  });

  it("leaves out what the page does not have, so one script serves both pages", () => {
    document.body.innerHTML = `<main><div data-example-map data-label="First"></div></main>`;
    expect(() => start()).not.toThrow();
    expect(document.querySelectorAll("mapcairn-map")).toHaveLength(1);
  });
});
