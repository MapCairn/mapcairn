// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  GATE_ICON_ATTRIBUTE,
  GATE_ICON_PATHS,
  GATE_MESSAGE_ATTRIBUTE,
  gateMessage,
  gateState,
  showFontGate,
} from "./fontGateView";

/** A gate as the server writes it. */
function gate(): HTMLElement {
  const element = document.createElement("p");
  element.dataset.fontLoaded = "pending";
  element.innerHTML = `<span ${GATE_ICON_ATTRIBUTE}><svg><path d="${GATE_ICON_PATHS.pending}"></path></svg></span><span ${GATE_MESSAGE_ATTRIBUTE}>${gateMessage(null)}</span>`;
  return element;
}

describe("gateState", () => {
  it("is pending until there is a result, then true or false", () => {
    expect(gateState(null)).toBe("pending");
    expect(gateState({ loaded: true, reason: "" })).toBe("true");
    expect(gateState({ loaded: false, reason: "x" })).toBe("false");
  });
});

describe("gateMessage", () => {
  it("says what the check is doing and what it found, with the reason for a failure", () => {
    expect(gateMessage(null)).toBe("Checking which font is rendering");
    expect(gateMessage({ loaded: true, reason: "" })).toBe(
      "IBM Plex Sans loaded",
    );
    expect(
      gateMessage({ loaded: false, reason: "Weight 600 is not loaded." }),
    ).toBe(
      "IBM Plex Sans did not load. The page is showing the fallback face. Weight 600 is not loaded.",
    );
  });
});

describe("showFontGate", () => {
  it("shows a loaded font as data, in words and with the tick", () => {
    const element = gate();
    showFontGate(element, { loaded: true, reason: "" });

    expect(element).toHaveAttribute("data-font-loaded", "true");
    expect(element).toHaveTextContent("IBM Plex Sans loaded");
    expect(element.querySelector("path")?.getAttribute("d")).toBe(
      GATE_ICON_PATHS.true,
    );
  });

  it("shows a font that did not load, with the reason and the warning", () => {
    const element = gate();
    showFontGate(element, {
      loaded: false,
      reason: "Weight 600 is not loaded.",
    });

    expect(element).toHaveAttribute("data-font-loaded", "false");
    expect(element).toHaveTextContent("Weight 600 is not loaded.");
    expect(element.querySelector("path")?.getAttribute("d")).toBe(
      GATE_ICON_PATHS.false,
    );
  });

  it("gives each state its own icon, so the icon says it without the colour", () => {
    expect(new Set(Object.values(GATE_ICON_PATHS)).size).toBe(3);
    expect(Object.values(GATE_ICON_PATHS).every((path) => path !== "")).toBe(
      true,
    );
  });
});
