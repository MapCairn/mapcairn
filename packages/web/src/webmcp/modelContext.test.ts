// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type ModelContextToolDefinition,
  registerModelContextTool,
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
