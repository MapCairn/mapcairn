// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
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
