// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { startHostPage } from "./startHostPage";

afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  document.title = "";
});

/** Dependencies that record what the starter did and in what order. */
function dependencies(language = "af") {
  const calls: string[] = [];
  return {
    calls,
    deps: {
      document,
      installErrorReporting: vi.fn(() => {
        calls.push("report");
        return () => undefined;
      }),
      resolveLanguage: vi.fn(() => {
        calls.push("resolve");
        return language;
      }),
      reload: vi.fn(),
    },
  };
}

describe("startHostPage", () => {
  it("starts error reporting before it touches the page, so a fault while showing the language is reported", () => {
    const { calls, deps } = dependencies();
    startHostPage(deps);
    expect(calls).toEqual(["report", "resolve"]);
  });

  it("shows the page in the language the visitor's device resolves to", () => {
    document.body.innerHTML =
      '<main><p>English</p><template data-language="af" data-title="Titel"><p>Afrikaans</p></template></main>';
    startHostPage(dependencies("af").deps);
    expect(document.documentElement.lang).toBe("af");
    expect(document.querySelector("main p")?.textContent).toBe("Afrikaans");
    expect(document.title).toBe("Titel");
  });

  it("leaves English as the server wrote it for an English visitor", () => {
    document.body.innerHTML =
      '<main><p>English</p><template data-language="af"><p>Afrikaans</p></template></main>';
    startHostPage(dependencies("en-GB").deps);
    expect(document.querySelector("main p")?.textContent).toBe("English");
    expect(document.documentElement.lang).toBe("en-GB");
  });

  it("reloads the page when a reload button is pressed, including one the language swap brought in", () => {
    document.body.innerHTML =
      '<main><template data-language="af"><button type="button" data-reload><span>Laai weer</span></button></template></main>';
    const { deps } = dependencies("af");
    startHostPage(deps);
    document.querySelector("span")?.click();
    expect(deps.reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload for a click elsewhere on the page", () => {
    document.body.innerHTML =
      '<main><button type="button" id="other">x</button><p>y</p></main>';
    const { deps } = dependencies("en-GB");
    startHostPage(deps);
    document.querySelector<HTMLElement>("#other")?.click();
    document.querySelector("p")?.click();
    document.body.click();
    expect(deps.reload).not.toHaveBeenCalled();
  });

  it("does not stop the page's own script when no language can be resolved to a template", () => {
    document.body.innerHTML = "<main><p>English</p></main>";
    expect(() => startHostPage(dependencies("af").deps)).not.toThrow();
    expect(document.querySelector("p")?.textContent).toBe("English");
  });
});
