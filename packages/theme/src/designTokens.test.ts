// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  buildDesignTokens,
  colourOf,
  dimensionOf,
  EXTENSION_KEY,
  run,
  serialiseDesignTokens,
  shadowOf,
  splitTopLevel,
  TOKENS_FILE,
  UNEXPRESSIBLE_TOKENS,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../scripts/designTokens.mjs";
import {
  checkThemeContrast,
  parseColour,
  toHex,
  tokens,
  tokenValues,
} from "./index";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);

const inputs = {
  tokenValues,
  parseColour,
  toHex,
  findings: checkThemeContrast({}).findings,
};
const colours = { parseColour, toHex };

type Node = Record<string, unknown>;

/** Every token below a group, by its path. A token is an object with a `$value`. */
function tokensIn(group: Node, prefix: string[] = []): Map<string, Node> {
  const found = new Map<string, Node>();
  for (const [name, child] of Object.entries(group)) {
    if (name.startsWith("$")) {
      continue;
    }
    const at = [...prefix, name];
    if (typeof child === "object" && child !== null && "$value" in child) {
      found.set(at.join("."), child as Node);
    } else {
      for (const [key, nested] of tokensIn(child as Node, at)) {
        found.set(key, nested);
      }
    }
  }
  return found;
}

/** The paths of the leaves of the `tokens` contract, such as `type.body.size`. */
function contractPaths(group: object, prefix: string[] = []): string[] {
  return Object.entries(group).flatMap(([name, child]) =>
    typeof child === "string"
      ? [[...prefix, name].join(".")]
      : contractPaths(child as object, [...prefix, name]),
  );
}

const file = buildDesignTokens(inputs) as Node;
const light = tokensIn(file.light as Node);
const dark = tokensIn(file.dark as Node);
const global = tokensIn(file.global as Node);

describe("the committed token file", () => {
  it("is what the theme package's values generate, so it cannot drift", () => {
    expect(readFileSync(path.join(REPO, TOKENS_FILE), "utf8")).toBe(
      serialiseDesignTokens(file),
    );
  });

  it("has a token for every custom property of the contract, in both themes where it changes with the theme", () => {
    const themed = new Set(["colour", "shadow", "effect"]);
    const contract = contractPaths(tokens);
    const expectedThemed = contract.filter((at) =>
      themed.has(at.split(".")[0]),
    );
    const expectedGlobal = contract.filter(
      (at) =>
        !(
          themed.has(at.split(".")[0]) ||
          Object.hasOwn(UNEXPRESSIBLE_TOKENS, at)
        ),
    );
    expect([...light.keys()].sort()).toEqual([...expectedThemed].sort());
    expect([...dark.keys()].sort()).toEqual([...expectedThemed].sort());
    expect([...global.keys()].sort()).toEqual([...expectedGlobal].sort());
  });

  it("names only tokens that exist in the contract", () => {
    const contract = new Set(contractPaths(tokens));
    for (const at of [...light.keys(), ...dark.keys(), ...global.keys()]) {
      expect(contract.has(at), at).toBe(true);
    }
  });

  it("leaves out only the tokens it says it cannot express", () => {
    for (const at of Object.keys(UNEXPRESSIBLE_TOKENS)) {
      expect(contractPaths(tokens)).toContain(at);
      expect(global.has(at)).toBe(false);
    }
  });
});

/** Whether a value has the shape the format gives its type. */
function isDimension(value: unknown, units: string[]): boolean {
  const { value: amount, unit } = value as { value: unknown; unit: unknown };
  return typeof amount === "number" && units.includes(unit as string);
}

function isColour(value: unknown): boolean {
  const colour = value as {
    colorSpace: unknown;
    components: unknown[];
    alpha?: unknown;
    hex?: unknown;
  };
  const alphaFine =
    colour.alpha === undefined ||
    (typeof colour.alpha === "number" && colour.alpha >= 0 && colour.alpha < 1);
  return (
    ["oklch", "srgb"].includes(colour.colorSpace as string) &&
    colour.components.length === 3 &&
    colour.components.every((part) => typeof part === "number") &&
    alphaFine &&
    /^#[0-9a-f]{6}$/.test(colour.hex as string)
  );
}

/** Whether a value is well formed for its `$type`. */
function wellFormed(type: string, value: unknown): boolean {
  switch (type) {
    case "color":
      return isColour(value);
    case "dimension":
      return isDimension(value, ["px", "rem"]);
    case "duration":
      return isDimension(value, ["ms"]);
    case "number":
    case "fontWeight":
      return typeof value === "number";
    case "fontFamily":
      return (
        Array.isArray(value) &&
        value.length > 0 &&
        value.every((name) => typeof name === "string" && name !== "")
      );
    case "cubicBezier":
      return (
        Array.isArray(value) &&
        value.length === 4 &&
        value.every((point) => typeof point === "number")
      );
    case "shadow":
      return (
        Array.isArray(value) &&
        value.length > 0 &&
        value.every(
          (layer) =>
            isColour(layer.color) &&
            ["offsetX", "offsetY", "blur", "spread"].every((part) =>
              isDimension(layer[part], ["px", "rem"]),
            ) &&
            (layer.inset === undefined || layer.inset === true),
        )
      );
    default:
      return false;
  }
}

describe("the Design Tokens Community Group shape", () => {
  const every = [light, dark, global].flatMap((set) => [...set]);

  it("gives every token a known $type and a $value of that type's shape", () => {
    expect(every.length).toBeGreaterThan(100);
    for (const [at, entry] of every) {
      expect(typeof entry.$type, at).toBe("string");
      expect(wellFormed(entry.$type as string, entry.$value), at).toBe(true);
    }
  });

  it("names groups and tokens without the characters a reference reserves", () => {
    for (const [at] of every) {
      for (const part of at.split(".")) {
        expect(part, at).toMatch(/^[A-Za-z][A-Za-z0-9]*$/);
      }
    }
    for (const set of ["light", "dark", "global"]) {
      expect(set).toMatch(/^[a-z]+$/);
    }
  });

  it("has only references that resolve, and uses none today", () => {
    const paths = new Set(
      ["light", "dark", "global"].flatMap((set) =>
        [...tokensIn(file[set] as Node)].map(([at]) => `${set}.${at}`),
      ),
    );
    for (const [at, entry] of every) {
      const value = entry.$value;
      if (typeof value === "string" && /^\{.*\}$/.test(value)) {
        expect(paths.has(value.slice(1, -1)), at).toBe(true);
      }
    }
  });

  it("gives light and dark the same tokens", () => {
    expect([...light.keys()]).toEqual([...dark.keys()]);
    for (const [at, entry] of light) {
      expect(entry.$type, at).toBe(dark.get(at)?.$type);
    }
  });

  it("takes values from the theme package, not from a second copy", () => {
    expect(global.get("space.md")?.$value).toEqual({ value: 16, unit: "px" });
    expect(global.get("type.body.size")?.$value).toEqual({
      value: 0.9375,
      unit: "rem",
    });
    expect(global.get("layer.sheet")?.$value).toBe(
      Number(tokenValues.zIndex.sheet),
    );
    expect(global.get("motion.duration.base")?.$value).toEqual({
      value: 200,
      unit: "ms",
    });
    expect(global.get("motion.easing")?.$value).toEqual([0.2, 0, 0, 1]);
    expect(global.get("type.family")?.$value).toEqual([
      "IBM Plex Sans Variable",
      "IBM Plex Sans Fallback",
      "system-ui",
      "-apple-system",
      "Segoe UI",
      "Roboto",
      "sans-serif",
    ]);
  });

  it("writes the colours in oklch with a hex fallback, and keeps translucency as alpha", () => {
    expect(light.get("colour.text")?.$value).toEqual({
      colorSpace: "oklch",
      components: [0.22, 0.01, 250],
      hex: toHex({ ...parseColour("oklch(0.22 0.01 250)"), a: 1 }),
    });
    expect(light.get("colour.surface")?.$value).toMatchObject({ alpha: 0.92 });
    expect(light.get("colour.chromeBorder")?.$value).toMatchObject({
      colorSpace: "srgb",
      alpha: 0,
    });
  });

  it("keeps a layer's inset flag and a unit the format has no dimension for", () => {
    const layers = dark.get("shadow.floating")?.$value as Node[];
    expect(layers).toHaveLength(3);
    expect(layers[2]).toMatchObject({ inset: true });
    expect(layers[0]).not.toHaveProperty("inset");
    expect(global.get("radius.round")).toEqual({
      $type: "number",
      $value: 50,
      $extensions: { [EXTENSION_KEY]: { unit: "%" } },
    });
    expect(global.get("type.small.tracking")?.$extensions).toEqual({
      [EXTENSION_KEY]: { unit: "em" },
    });
    expect(light.get("effect.blur")?.$extensions).toEqual({
      [EXTENSION_KEY]: { css: tokenValues.blurValue },
    });
  });
});

describe("the contrast carried by the colour roles", () => {
  it("never claims more than the package measures, and every pair it lists is met", () => {
    for (const [theme, set] of [
      ["light", light],
      ["dark", dark],
    ] as const) {
      for (const [at, entry] of set) {
        const role = at.replace("colour.", "");
        const measured = inputs.findings.filter(
          (finding) => finding.theme === theme && finding.foreground === role,
        );
        const listed = (
          entry.$extensions as
            | Record<string, { contrast: Record<string, number | string>[] }>
            | undefined
        )?.[EXTENSION_KEY]?.contrast;
        expect(listed === undefined, at).toBe(measured.length === 0);
        for (const pair of listed ?? []) {
          const lowest = Math.min(
            ...measured
              .filter((finding) => finding.background === pair.against)
              .map((finding) => finding.ratio),
          );
          expect(pair.ratio as number, at).toBeLessThanOrEqual(lowest);
          expect(lowest - (pair.ratio as number), at).toBeLessThan(0.01);
          expect(pair.ratio as number, at).toBeGreaterThanOrEqual(
            pair.required as number,
          );
        }
      }
    }
  });

  it("says it in the description, so a tool that shows only the description shows it", () => {
    expect(light.get("colour.text")?.$description).toMatch(
      /^Lowest measured contrast: \d+\.\d\d?:1 on surface \(needs 4\.5:1\)/,
    );
    expect(light.get("colour.mapBackground")?.$description).toBeUndefined();
  });
});

describe("reading CSS values", () => {
  it("reads lengths in px and rem, and a bare zero", () => {
    expect(dimensionOf("12px")).toEqual({ value: 12, unit: "px" });
    expect(dimensionOf("0.5rem")).toEqual({ value: 0.5, unit: "rem" });
    expect(dimensionOf("0")).toEqual({ value: 0, unit: "px" });
    expect(() => dimensionOf("50%")).toThrow(/not a length/);
  });

  it("splits a list only at the commas outside brackets and quotes", () => {
    expect(splitTopLevel('"A, B", c(1, 2), d')).toEqual([
      '"A, B"',
      "c(1, 2)",
      "d",
    ]);
  });

  it("reads a hex colour as sRGB", () => {
    expect(colourOf("#ff0000", colours)).toEqual({
      colorSpace: "srgb",
      components: [1, 0, 0],
      hex: "#ff0000",
    });
  });

  it("reads shadow layers with and without a spread", () => {
    const [layer] = shadowOf("0 1px 2px 3px oklch(0 0 0 / 0.5)", colours);
    expect(layer.spread).toEqual({ value: 3, unit: "px" });
    expect(shadowOf("0 1px 2px oklch(0 0 0)", colours)[0].spread).toEqual({
      value: 0,
      unit: "px",
    });
    expect(() => shadowOf("nonsense", colours)).toThrow(/not a shadow layer/);
  });

  it("refuses a value it cannot express rather than writing a wrong one", () => {
    const bad = (values: Partial<typeof tokenValues>) =>
      buildDesignTokens({
        ...inputs,
        tokenValues: { ...tokenValues, ...values },
      });
    expect(() => bad({ blurValue: "none" })).toThrow(/blur\(\)/);
    expect(() =>
      bad({ motion: { ...tokenValues.motion, easing: "ease" } }),
    ).toThrow(/cubic-bezier/);
    expect(() =>
      bad({
        motion: {
          ...tokenValues.motion,
          duration: { fast: "1s", base: "1s", slow: "1s" },
        },
      }),
    ).toThrow(/duration/);
    expect(() =>
      bad({ zIndex: { ...tokenValues.zIndex, map: "high" } }),
    ).toThrow(/not a number/);
    expect(() =>
      bad({ nonLatinType: { ...tokenValues.nonLatinType, tracking: "1px" } }),
    ).toThrow(/em or %/);
  });
});

describe("update and check", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "design-tokens-"));
    mkdirSync(path.join(root, "packages", "theme"), { recursive: true });
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("writes the file, and then finds it up to date", () => {
    expect(run({ mode: "check", root, inputs }).ok).toBe(false);
    expect(run({ mode: "update", root, inputs }).ok).toBe(true);
    expect(readFileSync(path.join(root, TOKENS_FILE), "utf8")).toBe(
      serialiseDesignTokens(file),
    );
    expect(run({ mode: "check", root, inputs })).toMatchObject({ ok: true });
  });

  it("fails and says how to fix it when the file was edited by hand", () => {
    run({ mode: "update", root, inputs });
    writeFileSync(path.join(root, TOKENS_FILE), "{}\n");
    const result = run({ mode: "check", root, inputs });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("pnpm run tokens:update");
  });

  it("refuses a mode it does not know", () => {
    expect(run({ mode: "", root, inputs }).ok).toBe(false);
  });
});
