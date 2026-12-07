// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  createMessageStore,
  type DrawShape,
  FakeMapAdapter,
  FakeMapHost,
  FakeMessageCatalogue,
  type LatLng,
} from "@mapcairn/core";
import { fireEvent, screen } from "@testing-library/dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMountSessions } from "../../element/mountSessions";
import { definePrivateElements } from "../../lit/elements";
import { type MountedLeaf, mountLeaf } from "../../lit/mountLeaf";
import type { PrivateElementTags } from "../../lit/privateElements";
import { elementHost } from "./DrawToolbar.css";
import type { DrawToolbarElement } from "./DrawToolbarElement";
import { createDrawReader } from "./drawReader";
import type { DrawSession } from "./drawSession";
import { drawToolbarContent } from "./drawToolbarContent";
import { type DrawToolbarPartProps, drawToolbarPart } from "./drawToolbarPart";
import type { DrawToolbarProps } from "./drawToolbarProps";
import type { DrawView } from "./drawView";

let tags: PrivateElementTags;

beforeAll(() => {
  tags = definePrivateElements();
});

const p = (lng: number, lat: number): LatLng => ({ lat, lng });
const TRIANGLE = [p(2.35, 48.85), p(2.36, 48.85), p(2.35, 48.86)];
const MESSAGES = new FakeMessageCatalogue();

let toolbar: MountedLeaf<"draw", DrawToolbarProps> | undefined;
let stop: (() => void) | undefined;

type Handlers = Partial<Pick<DrawToolbarProps, "onDone" | "onOpenShapes">>;

/** The toolbar over a real drawing on a mounted fake map, drawn again as the shapes change, as the chrome does. */
async function draw(handlers: Handlers = {}) {
  const adapter = new FakeMapAdapter();
  await adapter.mount(new FakeMapHost(), {
    basemap: {
      id: "x",
      name: "X",
      source: { kind: "vector", styleUrl: "https://x.test/style" },
      minZoom: 0,
      maxZoom: 20,
      thumbnail: "",
      attribution: [],
      appearance: "light",
    },
    reducedMotion: true,
    view: { center: p(2.3522, 48.8566), zoom: 14, bearing: 0 },
  });
  const services = createFakeServices();
  const sessions = createMountSessions({
    services,
    messageStore: createMessageStore(services),
    label: undefined,
    draw: {
      active: () => true,
      getAdapter: () => adapter,
      linkedShapes: () => undefined,
    },
    layers: { initial: undefined },
  });
  const session: DrawSession = sessions.draw;
  const stopSession = session.start();
  session.setMode("polygon");
  const reader = createDrawReader(session);
  const read = () =>
    reader.read({
      units: "metric",
      active: true,
      projection: services.settings.get().projection,
      messages: MESSAGES,
    });
  let latest: Handlers = handlers;
  const propsOf = (): DrawToolbarProps => ({
    focus: { register: () => undefined } as never,
    content: drawToolbarContent(MESSAGES, "Drawing"),
    messages: MESSAGES,
    direction: "ltr",
    draw: read(),
    onDone: () => undefined,
    onOpenShapes: () => undefined,
    ...latest,
  });
  const mounted = mountLeaf(tags, drawToolbarPart, propsOf());
  toolbar = mounted;
  document.body.append(mounted.element);
  const unsubscribe = session.subscribe(() => mounted.update(propsOf()));
  stop = () => {
    unsubscribe();
    stopSession();
    sessions.dispose();
  };
  // The switch inside the toolbar draws a microtask later.
  await screen.findByRole("radiogroup", { name: "Shape to draw" });
  return {
    element: mounted.element,
    /** The drawing as the toolbar reads it, and the action the tests take on the map's behalf. */
    session: { addPoint: read().addPoint, getSnapshot: read },
    update: (next: Handlers) => {
      latest = next;
      mounted.update(propsOf());
    },
  };
}

afterEach(() => {
  toolbar?.destroy();
  stop?.();
  toolbar = undefined;
  stop = undefined;
});

const button = (name: string) => screen.getByRole("button", { name });

describe("the draw toolbar as a part", () => {
  it("is drawn in a host that makes no box, as a landmark with the name it was given", async () => {
    const { element } = await draw();

    expect(element.className).toBe(elementHost);
    expect(screen.getByRole("toolbar", { name: "Draw" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Drawing" })).toBeInTheDocument();
  });

  it("changes what is drawn from the shape switch, and its hint follows", async () => {
    const { session } = await draw();

    fireEvent.click(screen.getByRole("radio", { name: "Circle" }));

    expect(session.getSnapshot().mode).toBe("circle");
    await vi.waitFor(() =>
      expect(screen.getByRole("radio", { name: "Circle" })).toHaveAttribute(
        "aria-checked",
        "true",
      ),
    );
    expect(screen.getByText(/a point on the edge/)).toBeInTheDocument();
  });

  it("shows the name and measures of the shape being drawn", async () => {
    const { session } = await draw();
    expect(screen.getByTestId("draw-status")).toHaveTextContent(
      "Nothing drawn yet",
    );

    for (const point of TRIANGLE) {
      session.addPoint(point);
    }

    expect(screen.getByTestId("draw-status")).toHaveTextContent(
      "Area 1, 3 points",
    );
    expect(screen.getByTestId("draw-measure").textContent).toMatch(/ha|m²/);
  });

  it("adds a point at the map centre from its button", async () => {
    const { session } = await draw();

    fireEvent.click(button("Add point at map centre"));

    expect(session.getSnapshot().draft?.vertices).toHaveLength(1);
  });

  it("undoes and redoes, disabled when there is nothing to do", async () => {
    const { session } = await draw();
    expect(button("Undo")).toHaveAttribute("aria-disabled", "true");
    expect(button("Redo")).toHaveAttribute("aria-disabled", "true");
    session.addPoint(TRIANGLE[0] as LatLng);
    session.addPoint(TRIANGLE[1] as LatLng);
    expect(button("Undo")).not.toHaveAttribute("aria-disabled");

    fireEvent.click(button("Undo"));
    expect(session.getSnapshot().draft?.vertices).toHaveLength(1);
    fireEvent.click(button("Redo"));

    expect(session.getSnapshot().draft?.vertices).toHaveLength(2);
  });

  it("is one button for Finish and Done, which calls onDone only when no shape is being drawn", async () => {
    const onDone = vi.fn();
    const { session } = await draw({ onDone });
    const primary = screen.getByTestId("draw-done");
    expect(primary).toHaveTextContent("Done");
    fireEvent.click(primary);
    expect(onDone).toHaveBeenCalledTimes(1);

    for (const point of TRIANGLE) {
      session.addPoint(point);
    }
    expect(screen.getByTestId("draw-done")).toBe(primary);
    expect(primary).toHaveTextContent("Finish");
    fireEvent.click(primary);

    expect(session.getSnapshot().draft).toBeNull();
    expect(primary).toHaveTextContent("Done");
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("is one button for Cancel and Delete, disabled until there is a shape", async () => {
    const { session } = await draw();
    const remove = screen.getByTestId("draw-remove");
    expect(remove).toHaveAttribute("aria-disabled", "true");
    for (const point of TRIANGLE) {
      session.addPoint(point);
    }
    expect(remove).toHaveAccessibleName("Cancel shape");
    fireEvent.click(remove);
    expect(session.getSnapshot().shapes).toEqual([]);

    for (const point of TRIANGLE) {
      session.addPoint(point);
    }
    fireEvent.click(button("Finish"));
    expect(remove).toHaveAccessibleName("Delete shape");
    fireEvent.click(remove);

    expect(session.getSnapshot().shapes).toEqual([]);
  });

  it("names the group of a finished shape and steps through its points", async () => {
    const { session } = await draw();
    for (const point of TRIANGLE) {
      session.addPoint(point);
    }
    fireEvent.click(button("Finish"));
    expect(
      screen.getByRole("group", { name: /Area 1, 3 points/ }),
    ).toBeInTheDocument();

    fireEvent.click(button("Next point"));

    expect(screen.getByTestId("draw-selected-label")).toHaveTextContent(
      "Area 1, point 1 of 3",
    );
    expect(session.getSnapshot().selection?.vertex).toBe(0);
  });

  it("undoes with Control and Z from anywhere in the toolbar", async () => {
    const { session } = await draw();
    for (const point of TRIANGLE) {
      session.addPoint(point);
    }
    const event = new KeyboardEvent("keydown", {
      key: "z",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });

    button("Shapes and export").dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(session.getSnapshot().draft?.vertices).toHaveLength(2);
  });

  it("calls onOpenShapes from Shapes and export, and uses the callbacks of the latest update", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const { update } = await draw({ onOpenShapes: first });

    update({ onOpenShapes: second });
    fireEvent.click(button("Shapes and export"));

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});

const polygon = {
  id: "s1",
  kind: "polygon",
  label: "Shape 1",
  vertices: TRIANGLE,
  done: true,
} as DrawShape;

/** Only what `configure` reads of the drawing state; the rest is not touched here. */
function drawing(state: Partial<DrawView>): DrawView {
  return {
    mode: "polygon",
    draft: null,
    selected: null,
    selection: null,
    shapes: [],
    ...state,
  } as DrawView;
}

/** Runs `configure` on a plain object, so only what the part sets is seen. */
function configured(state: Partial<DrawView>): DrawToolbarElement {
  const element = {} as DrawToolbarElement;
  const props = {
    content: {},
    messages: new FakeMessageCatalogue(),
    direction: "ltr",
    draw: drawing(state),
    onDone: () => undefined,
    onOpenShapes: () => undefined,
  } as unknown as DrawToolbarPartProps;
  drawToolbarPart.configure(element, props);
  return element;
}

describe("drawToolbarPart.configure", () => {
  it("names the group of a selected polygon by the shape and its point count", () => {
    const element = configured({ selected: polygon });

    expect(element.groupKind).toBe("path");
    expect(element.groupLabel).toBe("Shape 1, 3 points");
    expect(element.selected).toBe(true);
    expect(element.vertexSelected).toBe(false);
  });

  it("names the group by the selected point when one is selected", () => {
    const element = configured({
      selected: polygon,
      selection: { vertex: 1 } as DrawView["selection"],
    });

    expect(element.groupLabel).toBe("Shape 1, point 2 of 3");
    expect(element.vertexSelected).toBe(true);
  });

  it("says whether any shape exists, which decides whether the hint still applies", () => {
    expect(configured({}).hasShapes).toBe(false);
    expect(configured({ shapes: [polygon] }).hasShapes).toBe(true);
  });

  it("has no group while a shape is being drawn", () => {
    const element = configured({
      selected: polygon,
      draft: polygon as DrawView["draft"],
    });

    expect(element.groupKind).toBe("none");
    expect(element.groupLabel).toBe("");
    expect(element.drawing).toBe(true);
  });
});
