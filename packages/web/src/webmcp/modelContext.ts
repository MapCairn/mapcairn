// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useEffect, useLayoutEffect, useRef } from "react";

/** One block of a WebMCP tool's result: plain text the calling agent reads. */
export interface ModelContextToolContentBlock {
  readonly type: "text";
  readonly text: string;
}

/** What a WebMCP tool's `execute` resolves to. */
export interface ModelContextToolResult {
  readonly content: readonly ModelContextToolContentBlock[];
}

/** A WebMCP tool as the page defines it. */
export interface ModelContextToolDefinition<TInput = unknown> {
  /** The name an agent calls the tool by. */
  readonly name: string;
  /** What the tool does and when to use it, written for the calling agent. */
  readonly description: string;
  /** A JSON Schema object for the one argument `execute` receives. */
  readonly inputSchema: Readonly<Record<string, unknown>>;
  /** Runs the tool. */
  readonly execute: (
    input: TInput,
  ) => Promise<ModelContextToolResult> | ModelContextToolResult;
}

/** The part of the browser's `document.modelContext` the page uses. */
interface ModelContextProvider {
  registerTool(
    tool: {
      readonly name: string;
      readonly description: string;
      readonly inputSchema: Readonly<Record<string, unknown>>;
      readonly execute: (input: unknown) => Promise<ModelContextToolResult>;
    },
    options: { readonly signal: AbortSignal },
  ): Promise<void>;
}

/** The document's WebMCP entry point, or undefined without WebMCP and on a server. */
function modelContextOf(): ModelContextProvider | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  const provider: unknown = Reflect.get(document, "modelContext");
  return provider ? (provider as ModelContextProvider) : undefined;
}

/**
 * Registers a WebMCP tool so an agent in the browser can call it. It does
 * nothing where `document.modelContext` is missing. A registration the browser
 * refuses, or one that throws (for example a schema it rejects), is logged with
 * the tool's name and never thrown into the page, because WebMCP only adds to
 * the page.
 * @returns The function that removes the tool again.
 */
export function registerModelContextTool<TInput>(
  definition: ModelContextToolDefinition<TInput>,
): () => void {
  const modelContext = modelContextOf();
  const controller = new AbortController();
  if (!modelContext) {
    return () => controller.abort();
  }
  const { name, description, inputSchema, execute } = definition;
  try {
    modelContext
      .registerTool(
        {
          name,
          description,
          inputSchema,
          execute: async (input) => execute(input as TInput),
        },
        { signal: controller.signal },
      )
      .catch((error: unknown) => {
        console.error(`registerTool was refused for the tool "${name}"`, error);
      });
  } catch (error) {
    console.error(`registerTool threw for the tool "${name}"`, error);
  }
  return () => controller.abort();
}

/**
 * Registers a tool for as long as the component is mounted. It registers again
 * only when the tool's name changes; the description and schema are read when it
 * registers, and a tool that runs is always the latest `execute`, so it may read
 * the component's current state. A `null` definition registers nothing.
 */
export function useModelContextTool<TInput>(
  definition: ModelContextToolDefinition<TInput> | null,
): void {
  const latest = useRef(definition?.execute);
  // Set after the commit, so a render React throws away leaves nothing here.
  useLayoutEffect(() => {
    latest.current = definition?.execute;
  }, [definition?.execute]);
  const name = definition?.name;

  // biome-ignore lint/correctness/useExhaustiveDependencies: the name is the trigger; the rest of the definition is read once, and `execute` through the ref.
  useEffect(() => {
    if (!definition) {
      return;
    }
    return registerModelContextTool<TInput>({
      name: definition.name,
      description: definition.description,
      inputSchema: definition.inputSchema,
      execute: (input) => {
        const execute = latest.current;
        if (!execute) {
          throw new Error(
            `The model context tool "${definition.name}" is no longer available.`,
          );
        }
        return execute(input);
      },
    });
  }, [name]);
}
