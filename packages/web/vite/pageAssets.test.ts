// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  collectPageAssets,
  PAGE_ASSETS_MODULE,
  pageAssets,
} from "./pageAssets";

interface FakeChunk {
  readonly type: "chunk";
  readonly fileName: string;
  readonly facadeModuleId: string | null;
  readonly imports: readonly string[];
  readonly dynamicImports: readonly string[];
  readonly viteMetadata?: { readonly importedCss: ReadonlySet<string> };
}

function chunk(
  fileName: string,
  options: {
    facade?: string;
    imports?: string[];
    dynamicImports?: string[];
    css?: string[];
  } = {},
): FakeChunk {
  return {
    type: "chunk",
    fileName,
    facadeModuleId: options.facade ?? null,
    imports: options.imports ?? [],
    dynamicImports: options.dynamicImports ?? [],
    viteMetadata: { importedCss: new Set(options.css ?? []) },
  };
}

const ENTRIES = {
  privacy: "src/client/privacy.ts",
  error: "src/client/error.ts",
  product: "src/client/product.ts",
} as const;

/** A module only a dynamic import reaches, which the privacy entry asks to have preloaded. */
const PRELOADED = { privacy: ["/map/src/lit/elements.ts"] } as const;

/** A bundle where both entries share a chunk, and only one chunk holds styles besides them. */
function bundle() {
  return {
    "assets/js/page-privacy-a.js": chunk("assets/js/page-privacy-a.js", {
      facade: "/repo/packages/web/src/client/privacy.ts",
      imports: ["assets/js/shared-b.js"],
      dynamicImports: ["assets/js/later-z.js"],
      css: ["assets/css/page-privacy-a.css"],
    }),
    "assets/js/page-error-c.js": chunk("assets/js/page-error-c.js", {
      facade: "/repo/packages/web/src/client/error.ts",
      imports: ["assets/js/shared-b.js"],
    }),
    "assets/js/page-product-e.js": chunk("assets/js/page-product-e.js", {
      facade: "/repo/packages/web/src/client/product.ts",
      imports: ["assets/js/deep-d.js"],
    }),
    "assets/js/page-map-f.js": chunk("assets/js/page-map-f.js", {
      facade: "/repo/packages/web/src/client/map.ts",
      imports: ["assets/js/shared-b.js"],
    }),
    "assets/js/shared-b.js": chunk("assets/js/shared-b.js", {
      imports: ["assets/js/deep-d.js"],
      css: ["assets/css/shared-b.css"],
    }),
    "assets/js/deep-d.js": chunk("assets/js/deep-d.js", {
      css: ["assets/css/shared-b.css", "assets/css/deep-d.css"],
    }),
    "assets/js/later-z.js": chunk("assets/js/later-z.js", {
      css: ["assets/css/later-z.css"],
    }),
    "assets/js/elements-e.js": chunk("assets/js/elements-e.js", {
      facade: "/repo/packages/map/src/lit/elements.ts",
      css: ["assets/css/elements-e.css"],
    }),
    "assets/css/shared-b.css": {
      type: "asset",
      fileName: "assets/css/shared-b.css",
    },
  };
}

describe("collectPageAssets", () => {
  it("gives each entry its hashed script address", () => {
    const assets = collectPageAssets(bundle() as never, ENTRIES);
    expect(assets.privacy.script).toBe("/assets/js/page-privacy-a.js");
    expect(assets.error.script).toBe("/assets/js/page-error-c.js");
  });

  it("lists every chunk the entry imports, however deep, and not the entry itself", () => {
    const { privacy, error } = collectPageAssets(bundle() as never, ENTRIES);
    expect(privacy.preload).toEqual([
      "/assets/js/deep-d.js",
      "/assets/js/shared-b.js",
    ]);
    expect(error.preload).toEqual([
      "/assets/js/deep-d.js",
      "/assets/js/shared-b.js",
    ]);
  });

  it("does not preload a chunk only a dynamic import reaches, nor take its styles", () => {
    const { privacy } = collectPageAssets(bundle() as never, ENTRIES);
    expect(privacy.preload).not.toContain("/assets/js/later-z.js");
    expect(privacy.css).not.toContain("/assets/css/later-z.css");
  });

  it("collects the styles of the entry and its imports once each, what is imported before what imports it", () => {
    const { privacy, error } = collectPageAssets(bundle() as never, ENTRIES);
    expect(privacy.css).toEqual([
      "/assets/css/shared-b.css",
      "/assets/css/deep-d.css",
      "/assets/css/page-privacy-a.css",
    ]);
    expect(error.css).toEqual([
      "/assets/css/shared-b.css",
      "/assets/css/deep-d.css",
    ]);
  });

  it("preloads the chunk of a module an entry names, which only a dynamic import reaches, after the chunks it imports", () => {
    const { privacy, error } = collectPageAssets(
      bundle() as never,
      ENTRIES,
      PRELOADED,
    );
    expect(privacy.preload).toEqual([
      "/assets/js/deep-d.js",
      "/assets/js/shared-b.js",
      "/assets/js/elements-e.js",
    ]);
    expect(error.preload).not.toContain("/assets/js/elements-e.js");
    expect(error.css).not.toContain("/assets/css/elements-e.css");
  });

  it("links the stylesheet of such a chunk after the page's own, so the server's skeleton is styled from the first paint", () => {
    const { privacy } = collectPageAssets(
      bundle() as never,
      ENTRIES,
      PRELOADED,
    );
    expect(privacy.css).toEqual([
      "/assets/css/shared-b.css",
      "/assets/css/deep-d.css",
      "/assets/css/page-privacy-a.css",
      "/assets/css/elements-e.css",
    ]);
  });

  it("fails, naming the page and the module, when a module an entry names has no chunk of its own", () => {
    const merged = bundle() as Record<string, unknown>;
    delete merged["assets/js/elements-e.js"];
    expect(() =>
      collectPageAssets(merged as never, ENTRIES, PRELOADED),
    ).toThrow(/privacy.*map\/src\/lit\/elements\.ts.*no chunk of its own/s);
  });

  it("marks the assets as built, not served from source", () => {
    expect(collectPageAssets(bundle() as never, ENTRIES).privacy.dev).toBe(
      false,
    );
  });

  it("copes with a chunk that has no style metadata and with Windows paths", () => {
    const withoutMetadata = {
      "assets/js/page-privacy-a.js": {
        type: "chunk",
        fileName: "assets/js/page-privacy-a.js",
        facadeModuleId: "C:\\repo\\packages\\web\\src\\client\\privacy.ts",
        imports: [],
        dynamicImports: [],
      },
      "assets/js/page-error-c.js": chunk("assets/js/page-error-c.js", {
        facade: "/repo/packages/web/src/client/error.ts",
      }),
      "assets/js/page-product-e.js": chunk("assets/js/page-product-e.js", {
        facade: "/repo/packages/web/src/client/product.ts",
      }),
    };
    expect(
      collectPageAssets(withoutMetadata as never, ENTRIES).privacy.css,
    ).toEqual([]);
  });

  it("fails, naming the page, when an entry has no chunk, so a page never ships without its script", () => {
    const missing = bundle() as Record<string, unknown>;
    delete missing["assets/js/page-error-c.js"];
    expect(() => collectPageAssets(missing as never, ENTRIES)).toThrow(
      /error.*src\/client\/error\.ts/s,
    );
  });
});

describe("pageAssets", () => {
  /** The plugin's hooks, called as Vite calls them in one environment. */
  function hooks(plugin: ReturnType<typeof pageAssets>) {
    const call = (
      name: string,
      environment: { name: string; mode: string },
      ...args: unknown[]
    ) =>
      (plugin as unknown as Record<string, (...all: unknown[]) => unknown>)[
        name
      ]?.call({ environment }, ...args);
    return {
      call,
      load: (environment: { name: string; mode: string }) =>
        JSON.parse(
          String(
            (call("load", environment, `\0${PAGE_ASSETS_MODULE}`) as string)
              .replace(/^export default /, "")
              .replace(/;$/, ""),
          ),
        ) as Record<string, { script: string; dev: boolean }> | null,
    };
  }

  const CLIENT_BUILD = { name: "client", mode: "build" };
  const SSR_BUILD = { name: "ssr", mode: "build" };

  it("builds the client environment before the Worker's, which the Cloudflare plugin builds after it", async () => {
    const built: string[] = [];
    const client = { name: "client", isBuilt: false };
    const builder = {
      environments: { client, ssr: { name: "ssr", isBuilt: false } },
      build: async (environment: { name: string }) => {
        built.push(environment.name);
      },
    };
    const { buildApp } = pageAssets() as unknown as {
      buildApp: {
        order: string;
        handler: (builder: unknown) => Promise<void>;
      };
    };

    await buildApp.handler(builder);

    expect(buildApp.order).toBe("pre");
    expect(built).toEqual(["client"]);
  });

  it("is shared across the environments, so the server build sees what the client built", () => {
    expect(pageAssets().sharedDuringBuild).toBe(true);
  });

  it("resolves only its own virtual module", () => {
    const plugin = pageAssets() as unknown as {
      resolveId: (id: string) => string | undefined;
    };
    expect(plugin.resolveId(PAGE_ASSETS_MODULE)).toBe(
      `\0${PAGE_ASSETS_MODULE}`,
    );
    expect(plugin.resolveId("./other")).toBeUndefined();
  });

  /** The inputs the plugin gives the client build, for a mode. */
  function clientInputs(mode: string): Record<string, string> {
    const config = hooks(pageAssets()).call(
      "config",
      CLIENT_BUILD,
      { root: "/repo/packages/web" },
      { mode, command: "build" },
    ) as {
      environments: {
        client: {
          build: { rolldownOptions: { input: Record<string, string> } };
        };
      };
    };
    return config.environments.client.build.rolldownOptions.input;
  }

  it("makes one entry per page the client build's inputs, each named for its chunk", () => {
    expect(clientInputs("production")).toEqual({
      "page-privacy": "/repo/packages/web/src/client/privacy.ts",
      "page-error": "/repo/packages/web/src/client/error.ts",
      "page-product": "/repo/packages/web/src/client/product.ts",
      "page-map": "/repo/packages/web/src/client/map.ts",
    });
  });

  it("takes the working folder as the root when the configuration names none", () => {
    const config = hooks(pageAssets()).call(
      "config",
      CLIENT_BUILD,
      {},
      { mode: "production", command: "build" },
    ) as {
      environments: {
        client: {
          build: { rolldownOptions: { input: Record<string, string> } };
        };
      };
    };
    expect(
      config.environments.client.build.rolldownOptions.input["page-map"],
    ).toBe(join(process.cwd(), "src/client/map.ts"));
  });

  it("adds the style guide's entry in an e2e or development build only", () => {
    for (const mode of ["e2e", "development"]) {
      expect(clientInputs(mode)["page-design"], mode).toBe(
        "/repo/packages/web/src/client/design.ts",
      );
    }
    for (const mode of ["production", "staging"]) {
      expect(Object.keys(clientInputs(mode)), mode).not.toContain(
        "page-design",
      );
    }
  });

  it("answers the server build with what the client build wrote, once it has", () => {
    const plugin = hooks(pageAssets());
    plugin.call("writeBundle", CLIENT_BUILD, {}, bundle());
    expect(plugin.load(SSR_BUILD)?.privacy?.script).toBe(
      "/assets/js/page-privacy-a.js",
    );
  });

  it("answers null before the client has built, and in the client build itself", () => {
    const plugin = hooks(pageAssets());
    expect(plugin.load(SSR_BUILD)).toBeNull();
    plugin.call("writeBundle", CLIENT_BUILD, {}, bundle());
    expect(plugin.load(CLIENT_BUILD)).toBeNull();
  });

  it("serves the entries from source in dev, with Vite's own client first, and the style guide's too", () => {
    const plugin = hooks(pageAssets());
    plugin.call("configResolved", SSR_BUILD, {
      root: "/repo",
      mode: "development",
    });
    const loaded = plugin.load({ name: "ssr", mode: "dev" });
    expect(loaded?.privacy).toMatchObject({
      script: "/src/client/privacy.ts",
      dev: true,
    });
    expect(loaded?.design).toMatchObject({
      script: "/src/client/design.ts",
      dev: true,
    });
  });

  it("names no style guide entry in a production build's assets", () => {
    const plugin = hooks(pageAssets());
    plugin.call("configResolved", SSR_BUILD, {
      root: "/repo",
      mode: "production",
    });
    plugin.call("writeBundle", CLIENT_BUILD, {}, bundle());
    expect(Object.keys(plugin.load(SSR_BUILD) ?? {})).toEqual([
      "privacy",
      "error",
      "product",
      "map",
    ]);
  });

  it("gives the map's entry the elements chunk to preload, after what it imports", () => {
    const plugin = hooks(pageAssets());
    plugin.call("writeBundle", CLIENT_BUILD, {}, bundle());
    expect(
      (
        plugin.load(SSR_BUILD) as unknown as Record<
          string,
          { preload: string[] }
        >
      ).map?.preload,
    ).toEqual([
      "/assets/js/deep-d.js",
      "/assets/js/shared-b.js",
      "/assets/js/elements-e.js",
    ]);
  });

  it("reads the bundle in writeBundle of the client only", () => {
    const plugin = hooks(pageAssets());
    expect(() => plugin.call("writeBundle", SSR_BUILD, {}, {})).not.toThrow();
    expect(plugin.load(SSR_BUILD)).toBeNull();
  });
});
