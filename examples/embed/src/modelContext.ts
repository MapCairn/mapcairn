// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useEffect, useLayoutEffect, useRef } from "react";

/** The result of a WebMCP tool: plain text the calling agent reads. */
export interface ModelContextToolResult {
  readonly content: readonly { readonly type: "text"; readonly text: string }[];
}

/** A WebMCP tool as the page defines it. */
export interface ModelContextToolDefinition {
  /** The name an agent calls the tool by. */
  readonly name: string;
  /** What the tool does and when to use it, written for the calling agent. */
  readonly description: string;
  /** A JSON Schema object for the argument `execute` receives. */
  readonly inputSchema: Readonly<Record<string, unknown>>;
  /**
   * Runs the tool with the input the calling agent gave. The agent controls
   * that input, so it is `unknown`: check it against `inputSchema` (with a
   * type guard) before use.
   */
  readonly execute: (
    input: unknown,
  ) => Promise<ModelContextToolResult> | ModelContextToolResult;
}

/** The part of the browser's `document.modelContext` the page uses. */
interface ModelContextProvider {
  registerTool(
    tool: ModelContextToolDefinition,
    options: { readonly signal: AbortSignal },
  ): Promise<void>;
}

/** The document's WebMCP entry point, or undefined without WebMCP. */
function modelContextOf(): ModelContextProvider | undefined {
  const provider: unknown = Reflect.get(document, "modelContext");
  return provider ? (provider as ModelContextProvider) : undefined;
}

/**
 * Registers a WebMCP tool so an agent in the browser can call it. It does
 * nothing where `document.modelContext` is missing, and a registration the
 * browser refuses is logged with the tool's name and never thrown into the page.
 * @returns The function that removes the tool again.
 */
export function registerModelContextTool(
  definition: ModelContextToolDefinition,
): () => void {
  const controller = new AbortController();
  const modelContext = modelContextOf();
  if (!modelContext) {
    return () => controller.abort();
  }
  try {
    modelContext
      .registerTool(definition, { signal: controller.signal })
      .catch((error: unknown) => {
        console.error(
          `registerTool was refused for the tool "${definition.name}"`,
          error,
        );
      });
  } catch (error) {
    console.error(
      `registerTool threw for the tool "${definition.name}"`,
      error,
    );
  }
  return () => controller.abort();
}

/**
 * Registers a tool for as long as the component is mounted, and again only when
 * the tool's name changes. A tool that runs is always the latest `execute`.
 */
export function useModelContextTool(definition: ModelContextToolDefinition) {
  const latest = useRef(definition.execute);
  // Set after the commit, so a render React throws away leaves nothing here.
  useLayoutEffect(() => {
    latest.current = definition.execute;
  }, [definition.execute]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the name is the trigger; the rest of the definition is read once, and `execute` through the ref.
  useEffect(
    () =>
      registerModelContextTool({
        name: definition.name,
        description: definition.description,
        inputSchema: definition.inputSchema,
        execute: (input) => latest.current(input),
      }),
    [definition.name],
  );
}
