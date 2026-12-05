// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type ModelContextToolDefinition,
  registerModelContextTool,
  useModelContextTool,
} from "./modelContext";

function stubModelContext() {
  const registerTool = vi
    .fn<
      (
        tool: ModelContextToolDefinition,
        options: { signal: AbortSignal },
      ) => Promise<void>
    >()
    .mockResolvedValue(undefined);
  Object.defineProperty(document, "modelContext", {
    configurable: true,
    value: { registerTool },
  });
  return registerTool;
}

function makeTool(
  overrides: Partial<ModelContextToolDefinition> = {},
): ModelContextToolDefinition {
  return {
    name: "example-tool",
    description: "An example tool.",
    inputSchema: { type: "object", properties: {} },
    execute: () => ({ content: [{ type: "text", text: "ok" }] }),
    ...overrides,
  };
}

afterEach(() => {
  Reflect.deleteProperty(document, "modelContext");
  vi.restoreAllMocks();
});

describe("registerModelContextTool", () => {
  it("registers the tool and removes it with the function it returns", () => {
    const registerTool = stubModelContext();
    const tool = makeTool();

    const unregister = registerModelContextTool(tool);

    expect(registerTool).toHaveBeenCalledTimes(1);
    const [registered, options] = registerTool.mock.calls[0] ?? [];
    expect(registered).toBe(tool);
    expect(options?.signal.aborted).toBe(false);
    unregister();
    expect(options?.signal.aborted).toBe(true);
  });

  it("does nothing where WebMCP is unavailable", () => {
    expect(() => registerModelContextTool(makeTool())()).not.toThrow();
  });

  it("logs a refused registration with the tool's name and goes on", async () => {
    const error = new DOMException("denied", "NotAllowedError");
    stubModelContext().mockRejectedValue(error);
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    registerModelContextTool(makeTool());

    await vi.waitFor(() =>
      expect(consoleError).toHaveBeenCalledWith(
        expect.stringContaining("example-tool"),
        error,
      ),
    );
  });

  it("logs a registration that throws with the tool's name and goes on", () => {
    const error = new Error("Permissions-Policy denies tools");
    stubModelContext().mockImplementation(() => {
      throw error;
    });
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    expect(() => registerModelContextTool(makeTool())).not.toThrow();
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining("example-tool"),
      error,
    );
  });
});

describe("useModelContextTool", () => {
  it("registers once and removes the tool on unmount", () => {
    const registerTool = stubModelContext();
    const { unmount } = renderHook(() => useModelContextTool(makeTool()));

    expect(registerTool).toHaveBeenCalledTimes(1);
    const signal = registerTool.mock.calls[0]?.[1].signal;
    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it("registers again, removing the first, when the name changes", () => {
    const registerTool = stubModelContext();
    const { rerender } = renderHook(
      ({ name }) => useModelContextTool(makeTool({ name })),
      { initialProps: { name: "tool-a" } },
    );
    const first = registerTool.mock.calls[0]?.[1].signal;

    rerender({ name: "tool-b" });

    expect(first?.aborted).toBe(true);
    expect(registerTool).toHaveBeenCalledTimes(2);
    expect(registerTool.mock.calls[1]?.[0].name).toBe("tool-b");
  });

  it("passes the calling agent's input to execute", async () => {
    const registerTool = stubModelContext();
    const execute = vi.fn().mockReturnValue({ content: [] });
    renderHook(() => useModelContextTool(makeTool({ execute })));

    await registerTool.mock.calls[0]?.[0].execute({ place: "Cape Town" });

    expect(execute).toHaveBeenCalledWith({ place: "Cape Town" });
  });

  it("calls the latest execute without registering again", async () => {
    const registerTool = stubModelContext();
    const first = vi.fn().mockReturnValue({ content: [] });
    const second = vi.fn().mockReturnValue({ content: [] });
    const { rerender } = renderHook(
      ({ execute }) => useModelContextTool(makeTool({ execute })),
      { initialProps: { execute: first } },
    );

    rerender({ execute: second });
    await registerTool.mock.calls[0]?.[0].execute(undefined);

    expect(registerTool).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
