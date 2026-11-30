// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { privateElements } from "../lit/privateElements";
import { elementHost } from "../panels/Section/Section.css";
import { ServicesProvider } from "../services";
import { CatalogueStatus } from "./CatalogueStatus";
import type { CatalogueView } from "./catalogueView";
import { TurnOffAll, TurnOffGroup } from "./TurnOffActions";
import { TurnOffRowElement } from "./TurnOffRowElement";
import type { DataLayers } from "./useDataLayers";

function fakeLayers(turnedOff: DataLayers["turnedOff"] = null) {
  const calls = {
    turnOff: vi.fn(),
    undoTurnOff: vi.fn(),
    holdUndo: vi.fn(),
    releaseUndo: vi.fn(),
  };
  return {
    layers: { turnedOff, ...calls } as unknown as DataLayers,
    calls,
  };
}

function renderWith(ui: React.ReactElement) {
  return render(
    <ServicesProvider services={createFakeServices()}>{ui}</ServicesProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Turn off all layers, drawn by its private element", () => {
  it("draws one element and nothing else of its own, with the host that adds no box", () => {
    const { layers } = fakeLayers();
    const { container } = renderWith(
      <TurnOffAll layers={layers} ids={["a", "b"]} />,
    );

    const host = container.firstElementChild;
    expect(host?.localName).toMatch(/^mapcairn-turn-off-row-\d+$/);
    expect(host?.className).toBe(elementHost);
    expect(container.children).toHaveLength(1);
    expect(host?.firstElementChild).toBe(
      screen.getByRole("button", { name: /Turn off all/ }).parentElement,
    );
  });

  it("turns off the layers it was given, as they are when it is pressed", () => {
    const { layers, calls } = fakeLayers();
    const view = renderWith(<TurnOffAll layers={layers} ids={["a", "b"]} />);
    view.rerender(
      <ServicesProvider services={createFakeServices()}>
        <TurnOffAll layers={layers} ids={["a", "b", "c"]} />
      </ServicesProvider>,
    );

    screen.getByRole("button", { name: /Turn off all/ }).click();

    expect(calls.turnOff).toHaveBeenCalledExactlyOnceWith(["a", "b", "c"]);
  });

  it("is disabled, not hidden, with no layer on, and does nothing when pressed", () => {
    const { layers, calls } = fakeLayers();
    renderWith(<TurnOffAll layers={layers} ids={[]} />);

    const button = screen.getByRole("button", { name: /Turn off all/ });
    button.click();

    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(calls.turnOff).not.toHaveBeenCalled();
  });

  it("shows the status of a batch that covered every layer, and not that of a group's", () => {
    const all = fakeLayers({ count: 2, ids: ["a", "b"], group: null });
    const view = renderWith(<TurnOffAll layers={all.layers} ids={[]} />);
    expect(screen.getByText("Turned off 2 layers.")).toBeInTheDocument();
    view.unmount();

    const group = fakeLayers({ count: 2, ids: ["a", "b"], group: "samples" });
    renderWith(<TurnOffAll layers={group.layers} ids={[]} />);

    expect(screen.queryByText(/^Turned off/)).toBeNull();
  });

  it("hands Undo, and the holds, to the layers", () => {
    const { layers, calls } = fakeLayers({ count: 2, ids: ["a"], group: null });
    renderWith(<TurnOffAll layers={layers} ids={[]} />);

    const undo = screen.getByRole("button", { name: /^Undo/ });
    undo.click();
    undo.focus();
    undo.blur();

    expect(calls.undoTurnOff).toHaveBeenCalledOnce();
    expect(calls.holdUndo).toHaveBeenCalledWith("focus");
    expect(calls.releaseUndo).toHaveBeenCalledWith("focus");
  });

  it("draws nothing before the elements have loaded", () => {
    const { layers } = fakeLayers();
    vi.spyOn(privateElements, "state").mockReturnValue({ status: "loading" });
    const { container } = renderWith(
      <TurnOffAll layers={layers} ids={["a"]} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("draws the element again only when what the row says changes", () => {
    const draw = vi.spyOn(
      TurnOffRowElement.prototype as unknown as { render(): unknown },
      "render",
    );
    const { layers } = fakeLayers();
    let bump: () => void = () => {};
    function Parent() {
      const [, setCount] = useState(0);
      bump = () => setCount((count) => count + 1);
      return <TurnOffAll layers={layers} ids={["a"]} />;
    }
    renderWith(<Parent />);
    const drawn = draw.mock.calls.length;

    act(() => bump());
    act(() => bump());

    expect(draw.mock.calls.length).toBe(drawn);
  });
});

describe("Turn off the layers of a group, drawn by its private element", () => {
  const props = { group: "samples", heading: "Samples", ids: ["a", "b"] };

  it("turns off its layers and says which group asked", () => {
    const { layers, calls } = fakeLayers();
    renderWith(<TurnOffGroup layers={layers} holdsUndo={false} {...props} />);

    screen.getByRole("button", { name: "Turn off 2 in Samples" }).click();

    expect(calls.turnOff).toHaveBeenCalledExactlyOnceWith(["a", "b"], {
      group: "samples",
    });
  });

  it("draws nothing when no layer of the group is on and it holds no Undo", () => {
    const { layers } = fakeLayers({ count: 1, ids: ["x"], group: "other" });
    const { container } = renderWith(
      <TurnOffGroup layers={layers} holdsUndo={false} {...props} ids={[]} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("shows its status and Undo, named for the group, when the offer is its own", () => {
    const { layers } = fakeLayers({
      count: 2,
      ids: ["a", "b"],
      group: "samples",
    });
    renderWith(<TurnOffGroup layers={layers} holdsUndo {...props} ids={[]} />);

    expect(screen.getByText("Turned off 2 in Samples.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Undo/ })).toHaveAccessibleName(
      "Undo turning off 2 in Samples",
    );
    expect(screen.queryByRole("button", { name: /^Turn off/ })).toBeNull();
  });

  it("draws nothing before the elements have loaded", () => {
    const { layers } = fakeLayers();
    vi.spyOn(privateElements, "state").mockReturnValue({ status: "loading" });
    const { container } = renderWith(
      <TurnOffGroup layers={layers} holdsUndo={false} {...props} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});

describe("the catalogue status, drawn by its private element", () => {
  const failed: CatalogueView = {
    status: "failed",
    skipped: 0,
    refresh: "idle",
    failed: true,
    awaited: true,
  };

  it("draws one element with the host that adds no box, even while it says nothing", () => {
    const ready: CatalogueView = { ...failed, status: "ready", failed: false };
    const { container } = renderWith(
      <CatalogueStatus
        catalogue={ready}
        layerCount={3}
        onRetry={() => {}}
        onRecovered={() => {}}
      />,
    );

    const host = container.firstElementChild;
    expect(host?.localName).toMatch(/^mapcairn-catalogue-status-\d+$/);
    expect(host?.className).toBe(elementHost);
    expect(host).toBeEmptyDOMElement();
  });

  it("hands the element the words of the active language, and asks the catalogue to retry when Try again is pressed", () => {
    const onRetry = vi.fn();
    renderWith(
      <CatalogueStatus
        catalogue={failed}
        layerCount={0}
        onRetry={onRetry}
        onRecovered={() => {}}
      />,
    );

    expect(screen.getByText("Layers could not be loaded.")).toBeInTheDocument();
    screen.getByRole("button", { name: "Try again" }).click();

    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("says a failed refresh in its own words", () => {
    renderWith(
      <CatalogueStatus
        catalogue={{ ...failed, status: "ready", refresh: "failed" }}
        layerCount={3}
        onRetry={() => {}}
        onRecovered={() => {}}
      />,
    );

    expect(
      screen.getByText("Layers could not be updated. Showing the last list."),
    ).toBeInTheDocument();
  });

  it("says how many definitions were left out", () => {
    renderWith(
      <CatalogueStatus
        catalogue={{ ...failed, status: "ready", failed: false, skipped: 3 }}
        layerCount={3}
        onRetry={() => {}}
        onRecovered={() => {}}
      />,
    );

    expect(screen.getByTestId("catalogue-skipped")).toHaveTextContent(
      "3 layers could not be shown",
    );
  });

  it("hands on focus through onRecovered when Try again goes while it had focus", () => {
    const onRecovered = vi.fn();
    const view = renderWith(
      <CatalogueStatus
        catalogue={failed}
        layerCount={0}
        onRetry={() => {}}
        onRecovered={onRecovered}
      />,
    );
    screen.getByRole("button", { name: "Try again" }).focus();

    view.rerender(
      <ServicesProvider services={createFakeServices()}>
        <CatalogueStatus
          catalogue={{ ...failed, status: "ready", failed: false }}
          layerCount={3}
          onRetry={() => {}}
          onRecovered={onRecovered}
        />
      </ServicesProvider>,
    );

    expect(onRecovered).toHaveBeenCalledOnce();
  });

  it("draws nothing before the elements have loaded", () => {
    vi.spyOn(privateElements, "state").mockReturnValue({ status: "loading" });
    const { container } = renderWith(
      <CatalogueStatus
        catalogue={failed}
        layerCount={0}
        onRetry={() => {}}
        onRecovered={() => {}}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
