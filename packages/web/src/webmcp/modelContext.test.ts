// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type ModelContextToolDefinition,
  registerModelContextTool,
  useModelContextTool,
} from "./modelContext";

interface Registered {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  readonly execute: (input: unknown) => Promise<unknown>;
}

function stubModelContext() {
  const registerTool = vi
    .fn<
      (tool: Registered, options?: { signal?: AbortSignal }) => Promise<void>
    >()
    .mockResolvedValue(undefined);
  Object.defineProperty(document, "modelContext", {
    configurable: true,
    value: { registerTool },
  });
  return registerTool;
}

function clearModelContext() {
  Reflect.deleteProperty(document, "modelContext");
}

function makeTool(
  overrides: Partial<ModelContextToolDefinition<{ value: string }>> = {},
): ModelContextToolDefinition<{ value: string }> {
  return {
    name: "example-tool",
    description: "An example tool.",
    inputSchema: {
      type: "object",
      properties: { value: { type: "string" } },
      required: ["value"],
    },
    execute: () => ({ content: [{ type: "text", text: "ok" }] }),
    ...overrides,
  };
}

afterEach(() => {
  clearModelContext();
  vi.restoreAllMocks();
});

describe("registerModelContextTool", () => {
  it("registers the tool with document.modelContext and returns what removes it", () => {
    const registerTool = stubModelContext();
    const tool = makeTool();

    const unregister = registerModelContextTool(tool);

    expect(registerTool).toHaveBeenCalledTimes(1);
    const [registered, options] = registerTool.mock.calls[0] ?? [];
    expect(registered).toMatchObject({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    });
    expect(options?.signal?.aborted).toBe(false);
    unregister();
    expect(options?.signal?.aborted).toBe(true);
  });

  it("passes the input to execute and returns its result", async () => {
    const registerTool = stubModelContext();
    registerModelContextTool(
      makeTool({
        execute: ({ value }) => ({ content: [{ type: "text", text: value }] }),
      }),
    );

    const [registered] = registerTool.mock.calls[0] ?? [];
    expect(await registered?.execute({ value: "x" })).toEqual({
      content: [{ type: "text", text: "x" }],
    });
  });

  it("does nothing where WebMCP is unavailable", () => {
    clearModelContext();
    expect(() => registerModelContextTool(makeTool())()).not.toThrow();
  });

  it("logs a rejected registration with the tool's name and goes on", async () => {
    const error = new DOMException("denied", "NotAllowedError");
    const registerTool = stubModelContext();
    registerTool.mockRejectedValue(error);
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
    const registerTool = stubModelContext();
    registerTool.mockImplementation(() => {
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
  it("registers once and aborts the registration on unmount", () => {
    const registerTool = stubModelContext();
    const { unmount } = renderHook(() => useModelContextTool(makeTool()));

    expect(registerTool).toHaveBeenCalledTimes(1);
    const signal = registerTool.mock.calls[0]?.[1]?.signal;
    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it("registers nothing for a null definition", () => {
    const registerTool = stubModelContext();
    renderHook(() => useModelContextTool(null));
    expect(registerTool).not.toHaveBeenCalled();
  });

  it("does not register again when only the execute closure changes, and calls the latest one", async () => {
    const registerTool = stubModelContext();
    const first = vi.fn().mockReturnValue({ content: [] });
    const second = vi.fn().mockReturnValue({ content: [] });
    const { rerender } = renderHook(
      ({ execute }) => useModelContextTool(makeTool({ execute })),
      { initialProps: { execute: first } },
    );

    rerender({ execute: second });

    expect(registerTool).toHaveBeenCalledTimes(1);
    await registerTool.mock.calls[0]?.[0].execute({ value: "x" });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith({ value: "x" });
  });

  it("registers again, aborting the first, when the name changes", () => {
    const registerTool = stubModelContext();
    const { rerender } = renderHook(
      ({ name }) => useModelContextTool(makeTool({ name })),
      { initialProps: { name: "tool-a" } },
    );
    const firstSignal = registerTool.mock.calls[0]?.[1]?.signal;

    rerender({ name: "tool-b" });

    expect(firstSignal?.aborted).toBe(true);
    expect(registerTool).toHaveBeenCalledTimes(2);
    expect(registerTool.mock.calls[1]?.[0].name).toBe("tool-b");
  });

  it("unregisters when the definition becomes null, and the old call then fails", async () => {
    const registerTool = stubModelContext();
    const { rerender } = renderHook(
      ({
        tool,
      }: {
        tool: ModelContextToolDefinition<{ value: string }> | null;
      }) => useModelContextTool(tool),
      {
        initialProps: {
          tool: makeTool() as ModelContextToolDefinition<{
            value: string;
          }> | null,
        },
      },
    );
    const signal = registerTool.mock.calls[0]?.[1]?.signal;

    rerender({ tool: null });

    expect(signal?.aborted).toBe(true);
    await expect(
      registerTool.mock.calls[0]?.[0].execute({ value: "x" }),
    ).rejects.toThrow(/no longer available/);
  });
});
