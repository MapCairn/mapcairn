// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compile, processVanillaFile } from "@vanilla-extract/integration";
import { beforeAll, describe, expect, it } from "vitest";
import { checkThemeContrast, type ThemeOverride } from "./checkThemeContrast";
import {
  compositeOver,
  contrastRatio,
  parseColor,
  toHex,
  toOklch,
} from "./contrast";
import {
  createThemeStylesheet,
  type ThemeStylesheet,
} from "./createThemeStylesheet";
import { surfaceBlurSupported, tokens } from "./tokens.css";
import * as tokenValues from "./tokenValues";
import { themeValues } from "./tokenValues";

const here = dirname(fileURLToPath(import.meta.url));

/** One rule of the generated sheet, with the at-rules around it. */
interface Rule {
  conditions: string[];
  selector: string;
  declarations: Record<string, string>;
}

/**
 * Reads the sheet the generator writes: one at-rule or selector per line
 * ending in `{`, one declaration per line, `}` alone. It reads that layout
 * only, which is the point: a change to it is a change to look at.
 */
function readRules(css: string): Rule[] {
  const rules: Rule[] = [];
  const stack: string[] = [];
  let current: Rule | undefined;
  for (const raw of css.split("\n")) {
    const line = raw.trim();
    if (line === "") {
      continue;
    }
    if (line.endsWith("{")) {
      const prelude = line.slice(0, -1).trim();
      if (prelude.startsWith("@")) {
        stack.push(prelude);
      } else {
        current = {
          conditions: [...stack],
          selector: prelude,
          declarations: {},
        };
        rules.push(current);
      }
    } else if (line === "}") {
      if (current) {
        current = undefined;
      } else {
        stack.pop();
      }
    } else if (current) {
      const [name, value] = line.replace(/;$/, "").split(/:\s*/);
      current.declarations[name ?? ""] = value ?? "";
    }
  }
  return rules;
}

/** The custom property name behind a `tokens.color` reference. */
function nameOf(reference: string): string {
  const match = /^var\((--[\w-]+)\)$/.exec(reference);
  return match?.[1] ?? "";
}

function passed(result: ThemeStylesheet): { css: string } {
  if (!result.ok) {
    const failing = result.findings.filter((finding) => !finding.passes);
    throw new Error(
      `refused: ${JSON.stringify({ failing, invalid: result.invalid, invalidScope: result.invalidScope })}`,
    );
  }
  return result;
}

const brand: ThemeOverride = {
  color: {
    light: {
      accent: "#0b5c3a",
      accentTint: "#d9efe4",
    },
    dark: { accent: "#7fd9aa", accentTint: "#17382a" },
  },
};

const GUARDS = [
  "(not (prefers-contrast: more))",
  "(not (forced-colors: active))",
];
const guarded = (...extra: string[]): string =>
  `@media ${[...extra, ...GUARDS].join(" and ")}`;

describe("createThemeStylesheet", () => {
  it("returns the CSS and the findings for a passing override", () => {
    const result = createThemeStylesheet(brand, { scope: ".brand" });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings.every((finding) => finding.passes)).toBe(true);
    expect(result.css).toContain(".brand");
  });

  it("writes an empty stylesheet when no color, font or shape is set", () => {
    expect(createThemeStylesheet({}, { scope: ".brand" })).toEqual(
      expect.objectContaining({ ok: true, css: "" }),
    );
    expect(createThemeStylesheet({ color: {} }, { scope: ".brand" }).css).toBe(
      "",
    );
  });

  it("writes each theme's values into its own context, under the high-contrast guards", () => {
    const { css } = passed(createThemeStylesheet(brand, { scope: ".brand" }));
    const rules = readRules(css).filter(
      (rule) => !rule.conditions.some((c) => c.startsWith("@supports")),
    );
    const accent = nameOf(tokens.color.accent);

    expect(
      rules
        .filter((rule) => accent in rule.declarations)
        .map(({ selector, conditions, declarations }) => ({
          selector,
          conditions,
          accent: declarations[accent],
        })),
    ).toEqual([
      {
        selector: ':root[data-theme="light"] .brand:not([data-theme])',
        conditions: [guarded()],
        accent: "#0b5c3a",
      },
      {
        selector: ":root:not([data-theme]) .brand:not([data-theme])",
        conditions: [guarded("(not (prefers-color-scheme: dark))")],
        accent: "#0b5c3a",
      },
      {
        selector: ':root .brand[data-theme="light"]',
        conditions: [guarded()],
        accent: "#0b5c3a",
      },
      {
        selector: ':root[data-theme="dark"] .brand:not([data-theme])',
        conditions: [guarded()],
        accent: "#7fd9aa",
      },
      {
        selector: ":root:not([data-theme]) .brand:not([data-theme])",
        conditions: [guarded("(prefers-color-scheme: dark)")],
        accent: "#7fd9aa",
      },
      {
        selector: ':root .brand[data-theme="dark"]',
        conditions: [guarded()],
        accent: "#7fd9aa",
      },
    ]);
  });

  it("matches an #id scope on its own theme attribute, or on the page's while it has none", () => {
    const { css } = passed(createThemeStylesheet(brand, { scope: "#map" }));
    const accent = nameOf(tokens.color.accent);

    expect(
      readRules(css)
        .filter((rule) => accent in rule.declarations)
        .map((rule) => rule.selector),
    ).toEqual([
      ':root[data-theme="light"] #map:not([data-theme])',
      ":root:not([data-theme]) #map:not([data-theme])",
      ':root #map[data-theme="light"]',
      ':root[data-theme="dark"] #map:not([data-theme])',
      ":root:not([data-theme]) #map:not([data-theme])",
      ':root #map[data-theme="dark"]',
    ]);
  });

  it("puts every rule inside the guards, so high contrast and forced colors keep the SDK values", () => {
    const { css } = passed(createThemeStylesheet(brand, { scope: "#host" }));
    const rules = readRules(css);

    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) {
      expect(
        rule.conditions.some((condition) =>
          GUARDS.every((guard) => condition.includes(guard)),
        ),
        rule.selector,
      ).toBe(true);
    }
  });

  it("does not let a role set for one theme reach the other", () => {
    const { css } = passed(
      createThemeStylesheet(
        { color: { light: { accent: "#0b5c3a", accentTint: "#d9efe4" } } },
        { scope: ".brand" },
      ),
    );
    const accent = nameOf(tokens.color.accent);
    const setting = readRules(css).filter(
      (rule) => accent in rule.declarations,
    );

    expect(setting.map((rule) => rule.selector)).toEqual([
      ':root[data-theme="light"] .brand:not([data-theme])',
      ":root:not([data-theme]) .brand:not([data-theme])",
      ':root .brand[data-theme="light"]',
    ]);
    expect(setting[1]?.conditions.join(" ")).toContain(
      "not (prefers-color-scheme: dark)",
    );
    expect(css).not.toContain('data-theme="dark"');
  });

  it("scopes two sheets independently", () => {
    const first = passed(createThemeStylesheet(brand, { scope: ".first" })).css;
    const second = passed(
      createThemeStylesheet(
        { color: { light: { accent: "#7a3b00", accentTint: "#fbe6d2" } } },
        { scope: "#second" },
      ),
    ).css;

    expect(first).toContain(".first");
    expect(first).not.toContain("#second");
    expect(second).toContain("#second");
    expect(second).not.toContain(".first");
    expect(second).not.toContain("#0b5c3a");
  });

  it("raises the specificity for the root scope so link order does not matter", () => {
    const { css } = passed(createThemeStylesheet(brand, { scope: ":root" }));
    const selectors = new Set(readRules(css).map((rule) => rule.selector));

    expect(selectors).toEqual(
      new Set([
        ':root:root[data-theme="light"]',
        ':root:root[data-theme="dark"]',
        ":root:root:not([data-theme])",
      ]),
    );
  });

  it("writes a color in a normalized form, with its alpha", () => {
    const { css } = passed(
      createThemeStylesheet(
        {
          color: {
            light: {
              surface: "oklch(1 0 0 / 0.9)",
              hairline: "rgb(0 0 0 / 0.2)",
              accent: "rgb(11, 92, 58)",
            },
          },
        },
        { scope: ".brand" },
      ),
    );
    const values = readRules(css).flatMap((rule) =>
      Object.values(rule.declarations),
    );

    expect(values).toContain("#0b5c3a");
    expect(values).toContain("#ffffffe6");
    expect(values).toContain("#00000033");
  });

  describe("opaque surfaces", () => {
    const override: ThemeOverride = {
      color: {
        light: { surface: "oklch(0.98 0.01 150 / 0.95)" },
        dark: { surface: "oklch(0.2 0.02 150 / 0.95)" },
      },
    };
    const rules = readRules(
      passed(createThemeStylesheet(override, { scope: ".brand" })).css,
    );
    const surface = nameOf(tokens.color.surface);
    const raised = nameOf(tokens.color.surfaceRaised);
    const inner = nameOf(tokens.color.focusRingInner);

    it("flattens the surface over the theme's page background", () => {
      const expected = toHex(
        compositeOver(
          toHex(parseColor("oklch(0.98 0.01 150 / 0.95)")),
          themeValues.light.color.pageBackground,
        ),
      );
      const reduced = rules.find(
        (rule) =>
          rule.selector === ':root .brand[data-theme="light"]' &&
          rule.conditions.some((c) =>
            c.includes("prefers-reduced-transparency"),
          ),
      );

      expect(reduced?.declarations[surface]).toBe(expected);
      expect(reduced?.declarations[inner]).toBeUndefined();
      expect(expected).toMatch(/^#[0-9a-f]{6}$/);
    });

    it("uses it where backdrop-filter is not supported", () => {
      const unsupported = rules.filter((rule) =>
        rule.conditions.some(
          (c) => c === `@supports not (${surfaceBlurSupported})`,
        ),
      );

      expect(unsupported).toHaveLength(6);
      for (const rule of unsupported) {
        expect(rule.declarations[surface]).toMatch(/^#[0-9a-f]{6}$/);
      }
    });

    it("leaves the surface alone for a role the host did not set", () => {
      const reduced = rules.filter((rule) =>
        rule.conditions.some((c) => c.includes("prefers-reduced-transparency")),
      );

      expect(reduced.length).toBe(6);
      expect(reduced.every((rule) => !(raised in rule.declarations))).toBe(
        true,
      );
    });

    it("sets the inner focus ring to the opaque surface unless the host chose one", () => {
      const base = rules.find(
        (rule) =>
          rule.selector === ':root .brand[data-theme="dark"]' &&
          rule.conditions.length === 1 &&
          !rule.conditions[0]?.includes("color-scheme"),
      );
      const flattened = toHex(
        compositeOver(
          toHex(parseColor("oklch(0.2 0.02 150 / 0.95)")),
          themeValues.dark.color.pageBackground,
        ),
      );

      expect(base?.declarations[inner]).toBe(flattened);

      const explicit = readRules(
        passed(
          createThemeStylesheet(
            {
              color: {
                dark: {
                  surface: "oklch(0.2 0.02 150 / 0.95)",
                  focusRingInner: "#101010",
                },
              },
            },
            { scope: ".brand" },
          ),
        ).css,
      );
      expect(
        explicit.find((rule) => inner in rule.declarations)?.declarations[
          inner
        ],
      ).toBe("#101010");
    });
  });

  it("reports findings for the values it writes, not the values it was given", () => {
    const result = createThemeStylesheet(brand, { scope: ".brand" });
    const { css } = passed(result);
    const written = Object.assign(
      {},
      ...readRules(css)
        .filter((rule) => rule.selector.includes('"light"'))
        .map((rule) => rule.declarations),
    ) as Record<string, string>;
    const rewritten = checkThemeContrast({
      color: {
        light: {
          accent: written[nameOf(tokens.color.accent)] ?? "",
          accentTint: written[nameOf(tokens.color.accentTint)] ?? "",
        },
        dark: brand.color?.dark ?? {},
      },
    });

    expect(result.ok && result.findings).toEqual(rewritten.findings);
  });

  describe("a theme below WCAG 2.2 AA", () => {
    const weak: ThemeOverride = {
      color: { light: { text: "#bbbbbb", accent: "#0b5c3a" } },
    };

    it("is refused with the findings and no CSS", () => {
      const result = createThemeStylesheet(weak, { scope: ".brand" });

      expect(result.ok).toBe(false);
      expect(result.css).toBeUndefined();
      if (result.ok) {
        return;
      }
      expect(result.invalidScope).toBe(false);
      expect(result.invalid).toEqual([]);
      expect(result.findings).toContainEqual(
        expect.objectContaining({ foreground: "text", passes: false }),
      );
    });

    it("is refused for a derived inner ring that fails", () => {
      const result = createThemeStylesheet(
        {
          color: {
            light: {
              surface: "#101010",
              text: "#ffffff",
              textMuted: "#e0e0e0",
            },
          },
        },
        { scope: ".brand" },
      );

      expect(result.ok).toBe(false);
      expect(result.css).toBeUndefined();
    });
  });

  describe("an override that cannot be used", () => {
    const hostile = [
      "red; } body { display: none",
      "url(https://example.invalid/x)",
      "#fff } .x { color: red",
      "var(--other)",
      "expression(alert(1))",
      "oklch(0.5 0.2 30 / 0.5); }",
      "\\72 ed",
    ];

    it.each(hostile)("refuses the color %s and writes no CSS", (value) => {
      const result = createThemeStylesheet(
        { color: { light: { accent: value } } },
        { scope: ".brand" },
      );

      expect(result.ok).toBe(false);
      expect(result.css).toBeUndefined();
      if (!result.ok) {
        expect(result.invalid).toContainEqual(
          expect.objectContaining({ role: "accent", value }),
        );
      }
    });

    it("refuses an unknown role, an unknown key and a wrong shape", () => {
      for (const override of [
        { color: { light: { chromeBorder: "#000000" } } },
        { color: { light: { pageBackground: "#000000" } } },
        { spacing: { md: "8px" } },
        { color: { sepia: {} } },
        { color: [] },
        null,
        "dark",
      ]) {
        const result = createThemeStylesheet(override as ThemeOverride, {
          scope: ".brand",
        });

        expect(result.ok, JSON.stringify(override)).toBe(false);
        expect(result.css).toBeUndefined();
        expect(result.ok || result.invalid.length).toBeGreaterThan(0);
      }
    });

    it("skips a role set to undefined, as the check does", () => {
      const result = createThemeStylesheet(
        {
          color: {
            light: {
              text: undefined,
              accent: "#0b5c3a",
              accentTint: "#d9efe4",
            },
          },
        },
        { scope: ".brand" },
      );

      expect(result.ok).toBe(true);
      expect(result.css).toContain("#0b5c3a");
    });

    it("refuses a tint that leaves a selected row's muted text and the switch edge below AA", () => {
      const result = createThemeStylesheet(
        { color: { light: { accentTint: "#709080", accent: "#000000" } } },
        { scope: ".brand" },
      );

      expect(result.ok).toBe(false);
      expect(result.css).toBeUndefined();
      expect(
        !result.ok &&
          result.findings.filter(
            (finding) => !finding.passes && finding.background === "accentTint",
          ),
      ).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ foreground: "textMuted" }),
          expect.objectContaining({ foreground: "controlBoundary" }),
        ]),
      );
    });

    it("refuses a translucent role that must be opaque", () => {
      const result = createThemeStylesheet(
        { color: { light: { accent: "#0b5c3a80" } } },
        { scope: ".brand" },
      );

      expect(result.ok).toBe(false);
    });

    it("is total: an override that throws is refused, not thrown", () => {
      const reads = { count: 0 };
      const trap = {
        get color(): never {
          reads.count += 1;
          throw new Error("boom");
        },
      };

      const result = createThemeStylesheet(trap as ThemeOverride, {
        scope: ".brand",
      });

      expect(result.ok).toBe(false);
      expect(result.css).toBeUndefined();
    });

    it("refuses a value that reads differently the second time, and writes nothing", () => {
      let reads = 0;
      const color = {
        get accent(): string {
          reads += 1;
          return reads === 1 ? "#0b5c3a" : "red; } body { x: y";
        },
      };

      const result = createThemeStylesheet(
        { color: { light: color } } as ThemeOverride,
        { scope: ".brand" },
      );

      expect(result.ok).toBe(false);
      expect(result.css).toBeUndefined();
    });
  });

  describe("the scope", () => {
    it.each([".brand", "#host", ":root", ".brand-2", "#a_b"])(
      "accepts %s",
      (scope) => {
        expect(createThemeStylesheet(brand, { scope }).ok).toBe(true);
      },
    );

    it.each([
      "",
      ".a, .b",
      ".a .b",
      ".a > .b",
      ".a{}",
      ".a;",
      "body",
      "*",
      "[data-x]",
      ".a:hover",
      "html",
      ".a }",
      ".1a",
      "#",
      ".",
      ".a\\.b",
      ".a\n.b",
      "@import url(x)",
      ".é",
      ":root, body",
      "url(x)",
    ])("refuses %j", (scope) => {
      const result = createThemeStylesheet(brand, { scope });

      expect(result.ok).toBe(false);
      expect(result.css).toBeUndefined();
      expect(!result.ok && result.invalidScope).toBe(true);
    });

    it("refuses a scope that is not a string, or options that cannot be read", () => {
      for (const options of [
        { scope: 4 },
        { scope: undefined },
        {},
        null,
        undefined,
        {
          get scope(): never {
            throw new Error("boom");
          },
        },
      ]) {
        const result = createThemeStylesheet(
          brand,
          options as unknown as { scope: string },
        );

        expect(result.ok).toBe(false);
        expect(!result.ok && result.invalidScope).toBe(true);
      }
    });

    it("still reports the findings when only the scope is wrong", () => {
      const result = createThemeStylesheet(brand, { scope: "body" });

      expect(result.ok).toBe(false);
      expect(!result.ok && result.findings.length).toBeGreaterThan(0);
    });
  });

  describe("shape", () => {
    const radiusRoles = ["pill", "sheet", "control", "inner"] as const;
    const radiusNames = radiusRoles.map((role) => nameOf(tokens.radius[role]));

    it.each(["square", "round"] as const)(
      "writes the four radii of the %s preset once for the scope, outside the high-contrast conditions",
      (shape) => {
        const { css } = passed(
          createThemeStylesheet({ shape }, { scope: ".brand" }),
        );
        const [rule, ...others] = readRules(css);

        expect(others).toEqual([]);
        expect(rule?.selector).toBe(":root .brand");
        expect(rule?.conditions).toEqual([]);
        expect(Object.keys(rule?.declarations ?? {}).sort()).toEqual(
          [...radiusNames].sort(),
        );
        expect(css).not.toContain("@media");
      },
    );

    it("makes square corners smaller and round corners larger than the default, in the same order of size", () => {
      const radii = (shape: "square" | "round"): number[] => {
        const { css } = passed(
          createThemeStylesheet({ shape }, { scope: ".brand" }),
        );
        const declarations = readRules(css)[0]?.declarations ?? {};
        return radiusNames.map((name) =>
          Number.parseFloat(declarations[name] ?? ""),
        );
      };
      const base = radiusRoles.map((role) =>
        Number.parseFloat(tokenValues.radius[role]),
      );

      for (const [index, value] of radii("square").entries()) {
        expect(value, radiusRoles[index]).toBeLessThan(base[index] ?? 0);
      }
      for (const [index, value] of radii("round").entries()) {
        expect(value, radiusRoles[index]).toBeGreaterThanOrEqual(
          base[index] ?? 0,
        );
      }
    });

    it("keeps the pill a pill in the round preset: no larger than half its height", () => {
      const { css } = passed(
        createThemeStylesheet({ shape: "round" }, { scope: ".brand" }),
      );
      const pill = readRules(css)[0]?.declarations[nameOf(tokens.radius.pill)];

      expect(pill).toBe(tokenValues.radius.pill);
      expect(Number.parseFloat(pill ?? "") * 2).toBeLessThanOrEqual(
        Number.parseFloat(tokenValues.size.control) * 16,
      );
    });

    it("never writes the circular role, so a circle stays a circle", () => {
      for (const shape of ["square", "round"] as const) {
        const { css } = passed(
          createThemeStylesheet({ shape }, { scope: ".brand" }),
        );

        expect(css).not.toContain(nameOf(tokens.radius.round));
      }
    });

    it("writes nothing for the default preset", () => {
      expect(
        createThemeStylesheet({ shape: "default" }, { scope: ".brand" }),
      ).toEqual(expect.objectContaining({ ok: true, css: "" }));
    });

    it("raises the specificity for the root scope", () => {
      const { css } = passed(
        createThemeStylesheet({ shape: "round" }, { scope: ":root" }),
      );

      expect(readRules(css).map((rule) => rule.selector)).toEqual([
        ":root:root",
      ]);
    });

    it("writes the font and the shape in one rule, beside the colors", () => {
      const { css } = passed(
        createThemeStylesheet(
          { ...brand, fontFamily: "Inter", shape: "square" },
          { scope: "#map" },
        ),
      );
      const plain = readRules(css).filter(
        (rule) => rule.conditions.length === 0,
      );

      expect(plain).toHaveLength(1);
      expect(Object.keys(plain[0]?.declarations ?? {}).sort()).toEqual(
        [...radiusNames, nameOf(tokens.type.family)].sort(),
      );
      expect(readRules(css).length).toBeGreaterThan(1);
    });

    it("leaves the color findings as they are", () => {
      const withShape = createThemeStylesheet(
        { ...brand, shape: "round" },
        { scope: "#map" },
      );

      expect(withShape.findings).toEqual(
        createThemeStylesheet(brand, { scope: "#map" }).findings,
      );
    });

    it.each([
      "pill",
      "Round",
      "",
      " square",
      "__proto__",
      "constructor",
      "round; } body { display: none",
      "url(x)",
    ])("refuses %j as unparseable and writes no CSS", (value) => {
      const result = createThemeStylesheet({ shape: value } as never, {
        scope: ".brand",
      });

      expect(result.ok).toBe(false);
      expect(result.css).toBeUndefined();
      expect(!result.ok && result.invalid).toEqual([
        { theme: null, role: "shape", value, reason: "unparseable" },
      ]);
    });

    it.each([42, null, {}, ["round"], true])(
      "refuses %j as malformed",
      (value) => {
        const result = createThemeStylesheet({ shape: value } as never, {
          scope: ".brand",
        });

        expect(!result.ok && result.invalid).toEqual([
          { theme: null, role: "shape", value, reason: "malformed" },
        ]);
      },
    );

    it("skips a shape set to undefined", () => {
      expect(
        createThemeStylesheet({ shape: undefined }, { scope: ".brand" }),
      ).toEqual(expect.objectContaining({ ok: true, css: "" }));
    });

    it("reports a refused shape and a refused font together", () => {
      const result = createThemeStylesheet(
        { shape: "oval", fontFamily: "x;" } as never,
        { scope: ".brand" },
      );

      expect(!result.ok && result.invalid.map((entry) => entry.role)).toEqual([
        "fontFamily",
        "shape",
      ]);
    });

    it("refuses a shape whose getter throws, without throwing", () => {
      const override = {
        get shape(): string {
          throw new Error("boom");
        },
      };

      expect(
        createThemeStylesheet(override as never, { scope: ".brand" }).ok,
      ).toBe(false);
    });
  });

  describe("fontFamily", () => {
    const familyName = nameOf(tokens.type.family);
    const brandFont = '"Brand Sans", system-ui, sans-serif';

    it("writes the family once for the scope, followed by the SDK's own stack", () => {
      const { css } = passed(
        createThemeStylesheet({ fontFamily: brandFont }, { scope: ".brand" }),
      );

      expect(readRules(css)).toEqual([
        {
          conditions: [],
          selector: ":root .brand",
          declarations: {
            [familyName]: `${brandFont}, ${tokenValues.fontFamily}`,
          },
        },
      ]);
    });

    it("raises the specificity for the root scope", () => {
      const { css } = passed(
        createThemeStylesheet({ fontFamily: brandFont }, { scope: ":root" }),
      );

      expect(readRules(css).map((rule) => rule.selector)).toEqual([
        ":root:root",
      ]);
    });

    it("is not held back for high contrast or forced colors", () => {
      const { css } = passed(
        createThemeStylesheet({ fontFamily: brandFont }, { scope: "#map" }),
      );

      expect(css).not.toContain("@media");
    });

    it("writes the list normalized, so spacing in the input cannot reach the sheet", () => {
      const { css } = passed(
        createThemeStylesheet(
          { fontFamily: "  Inter ,serif " },
          { scope: "#map" },
        ),
      );

      expect(readRules(css)[0]?.declarations[familyName]).toBe(
        `Inter, serif, ${tokenValues.fontFamily}`,
      );
    });

    it("writes only the colors when no font is given, and only the font when no color is", () => {
      const colorOnly = passed(createThemeStylesheet(brand, { scope: "#map" }));
      const fontOnly = passed(
        createThemeStylesheet({ fontFamily: brandFont }, { scope: "#map" }),
      );

      expect(colorOnly.css).not.toContain(familyName);
      expect(fontOnly.css).not.toContain(nameOf(tokens.color.accent));
      expect(fontOnly.css).not.toContain("accent");
    });

    it("writes the font beside the colors in one sheet", () => {
      const { css } = passed(
        createThemeStylesheet(
          { ...brand, fontFamily: brandFont },
          { scope: "#map" },
        ),
      );
      const rules = readRules(css);

      expect(
        rules.filter((rule) => familyName in rule.declarations),
      ).toHaveLength(1);
      expect(
        rules.some((rule) => nameOf(tokens.color.accent) in rule.declarations),
      ).toBe(true);
    });

    it("skips a font set to undefined", () => {
      expect(
        createThemeStylesheet({ fontFamily: undefined }, { scope: "#map" }),
      ).toEqual(expect.objectContaining({ ok: true, css: "" }));
    });

    it("does not change the contrast findings", () => {
      const withFont = createThemeStylesheet(
        { ...brand, fontFamily: brandFont },
        { scope: "#map" },
      );

      expect(withFont.findings.length).toBeGreaterThan(0);
      expect(withFont.findings).toEqual(
        createThemeStylesheet(brand, { scope: "#map" }).findings,
      );
    });

    const hostile = [
      "Inter; } body { display: none",
      "url(https://example.invalid/font.woff2)",
      "var(--brand-font)",
      "Inter /* x */",
      "Inter,\nserif",
      "Inter</style><script>alert(1)</script>",
      "Inter !important",
      '"\\72 ed"',
      "inherit",
    ];

    it.each(hostile)(
      "refuses %j, names the field and writes no CSS",
      (value) => {
        const result = createThemeStylesheet(
          { fontFamily: value },
          { scope: ".brand" },
        );

        expect(result.ok).toBe(false);
        expect(result.css).toBeUndefined();
        expect(!result.ok && result.invalid).toEqual([
          { theme: null, role: "fontFamily", value, reason: "unparseable" },
        ]);
      },
    );

    it("reports a value that is not a string as malformed", () => {
      const result = createThemeStylesheet({ fontFamily: 42 } as never, {
        scope: ".brand",
      });

      expect(!result.ok && result.invalid).toEqual([
        { theme: null, role: "fontFamily", value: 42, reason: "malformed" },
      ]);
    });

    it("reports a refused font together with a refused color and scope", () => {
      const result = createThemeStylesheet(
        { fontFamily: "x;", color: { light: { accent: "nope" } } },
        { scope: "body" },
      );

      expect(result.ok).toBe(false);
      expect(!result.ok && result.invalid.map((entry) => entry.role)).toEqual([
        "accent",
        "fontFamily",
      ]);
      expect(!result.ok && result.invalidScope).toBe(true);
    });

    it("lists no font when a refusal is only about color", () => {
      const result = createThemeStylesheet(
        { fontFamily: brandFont, color: { light: { accent: "#ffff00" } } },
        { scope: ".brand" },
      );

      expect(result.ok).toBe(false);
      expect(!result.ok && result.invalid).toEqual([]);
    });

    it("refuses a font whose getter throws, without throwing", () => {
      const override = {
        get fontFamily(): string {
          throw new Error("boom");
        },
      };

      expect(() =>
        createThemeStylesheet(override as ThemeOverride, { scope: ".brand" }),
      ).not.toThrow();
      expect(
        createThemeStylesheet(override as ThemeOverride, { scope: ".brand" })
          .ok,
      ).toBe(false);
    });
  });

  describe("custom property names", () => {
    let compiled = "";

    beforeAll(async () => {
      const filePath = resolve(here, "tokens.css.ts");
      const source = await compile({ filePath, cwd: resolve(here, "..") });
      compiled = await processVanillaFile({
        source: source.source,
        filePath,
        identOption: "debug",
        serializeVirtualCssPath: async ({ source: css }) => `/*css*/${css}\n`,
      });
    });

    it("writes only names that tokens.css declares", () => {
      const defaults = (theme: "light" | "dark"): Record<string, string> =>
        Object.fromEntries(
          roleNames.map((role) => [role, themeValues[theme].color[role]]),
        );
      const { css } = passed(
        createThemeStylesheet(
          { color: { light: defaults("light"), dark: defaults("dark") } },
          { scope: ".brand" },
        ),
      );
      const used = new Set(css.match(/--[\w-]+(?=:)/g));
      const derivedNames = [tokens.color.accentFill, tokens.color.selectedRow];

      expect(used.size).toBe(roleNames.length + derivedNames.length);
      for (const name of used) {
        expect(compiled, name).toContain(`${name}:`);
      }
      for (const reference of [
        ...roleNames.map((role) => tokens.color[role]),
        ...derivedNames,
      ]) {
        expect(used).toContain(nameOf(reference));
      }
    });

    it("writes the font through the name tokens.css declares for the family", () => {
      const { css } = passed(
        createThemeStylesheet({ fontFamily: "Inter" }, { scope: ".brand" }),
      );
      const name = nameOf(tokens.type.family);

      expect(css.match(/--[\w-]+(?=:)/g)).toEqual([name]);
      expect(compiled).toContain(`${name}:`);
    });
  });

  it("does not parse the colors it writes as anything but what it was given", () => {
    const { css } = passed(createThemeStylesheet(brand, { scope: ".brand" }));
    const written = css.match(/#[0-9a-f]{6,8}(?=;)/g) ?? [];

    expect(written.length).toBeGreaterThan(0);
    for (const color of written) {
      expect(parseColor(color).a).toBeLessThanOrEqual(1);
    }
    expect(css).not.toMatch(/url\(|expression|@import|<|\\/);
  });
});

describe("createThemeStylesheet accent shorthand", () => {
  const accentName = nameOf(tokens.color.accent);
  const accentTintName = nameOf(tokens.color.accentTint);
  const accentContrastName = nameOf(tokens.color.accentContrast);
  const focusRingName = nameOf(tokens.color.focusRing);

  /** The value a theme's data-theme rule writes for one property. */
  function written(css: string, theme: string, property: string): string {
    const rule = readRules(css).find(
      (item) =>
        item.selector === `:root:root[data-theme="${theme}"]` &&
        item.conditions.length === 1,
    );
    return rule?.declarations[property] ?? "";
  }

  it("writes the accent, tint, text on accent and focus ring from one color", () => {
    const result = createThemeStylesheet(
      { accent: "#0b5c3a", fontFamily: '"Brand Sans", sans-serif' },
      { scope: ":root" },
    );
    const { css } = passed(result);

    expect(written(css, "light", accentName)).toBe("#0b5c3a");
    expect(written(css, "light", focusRingName)).toBe("#0b5c3a");
    expect(written(css, "light", accentContrastName)).toBe("#ffffff");
    expect(written(css, "light", accentTintName)).toMatch(/^#[0-9a-f]{6}$/);
    expect(written(css, "dark", accentName)).not.toBe("#0b5c3a");
    expect(css).toContain('"Brand Sans", sans-serif');
  });

  it("reports each role it chose in the derived list, matching what it wrote", () => {
    const result = createThemeStylesheet(
      { accent: "#2e8b57" },
      { scope: ":root" },
    );
    const { css } = passed(result);
    const derived = result.ok ? (result.derived ?? []) : [];

    // Four roles the search settles and the fill pair, in each theme.
    expect(derived).toHaveLength(12);
    for (const entry of derived) {
      const name = nameOf(tokens.color[entry.role]);
      expect(written(css, entry.theme, name)).toBe(entry.value);
    }
    expect(
      derived.find(
        (entry) => entry.theme === "light" && entry.role === "accent",
      )?.source,
    ).toBe("moved");
  });

  it("lists only the fill pair in derived when no accent shorthand is set", () => {
    const result = createThemeStylesheet(brand, { scope: ":root" });

    expect(
      (result.ok ? result.derived : []).map((entry) => entry.role).sort(),
    ).toEqual(["accentFill", "accentFill", "selectedRow", "selectedRow"]);
  });

  it("has an empty derived list when nothing the accent drives is set", () => {
    const result = createThemeStylesheet(
      { color: { light: { text: "#111111" } } },
      { scope: ":root" },
    );

    expect(result.ok && result.derived).toEqual([]);
  });

  it.each(["#0b2545", "#0b5c3a", "#2e8b57", "#d62828", "#ffd60a", "#00ff00"])(
    "accepts %s and every pair it writes passes in both themes",
    (accent) => {
      const result = createThemeStylesheet({ accent }, { scope: ":root" });
      const { css } = passed(result);

      expect(result.findings.every((finding) => finding.passes)).toBe(true);
      const color = {
        light: Object.fromEntries(
          (
            ["accent", "accentTint", "accentContrast", "focusRing"] as const
          ).map((role) => [
            role,
            written(css, "light", nameOf(tokens.color[role])),
          ]),
        ),
        dark: Object.fromEntries(
          (
            ["accent", "accentTint", "accentContrast", "focusRing"] as const
          ).map((role) => [
            role,
            written(css, "dark", nameOf(tokens.color[role])),
          ]),
        ),
      };
      const check = checkThemeContrast({ color });
      expect(check.invalid).toEqual([]);
      expect(check.findings.filter((finding) => !finding.passes)).toEqual([]);
    },
  );

  it("is deterministic", () => {
    const first = createThemeStylesheet({ accent: "#d62828" }, { scope: ".a" });
    const second = createThemeStylesheet(
      { accent: "#d62828" },
      { scope: ".a" },
    );

    expect(second).toEqual(first);
  });

  it("lets a role set in color win over the shorthand", () => {
    const result = createThemeStylesheet(
      {
        accent: "#d62828",
        color: { light: { accentTint: "#d9efe4", accent: "#0b5c3a" } },
      },
      { scope: ":root" },
    );
    const { css } = passed(result);

    expect(written(css, "light", accentName)).toBe("#0b5c3a");
    expect(written(css, "light", accentTintName)).toBe("#d9efe4");
  });

  it("refuses an accent role that fails and names the nearest passing color", () => {
    const result = createThemeStylesheet(
      { accent: "#0b5c3a", color: { light: { accent: "#7fd9aa" } } },
      { scope: ":root" },
    );

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.css).toBeUndefined();
    expect(result.failures).toEqual([
      expect.objectContaining({
        theme: "light",
        role: "accent",
        nearest: expect.stringMatching(/^#[0-9a-f]{6}$/),
        message: expect.stringContaining("nearest color that passes"),
      }),
    ]);
  });

  it("refuses with a clear message when no lightness passes", () => {
    const result = createThemeStylesheet(
      {
        accent: "#0b5c3a",
        color: { light: { surface: "#595959", surfaceRaised: "#595959" } },
      },
      { scope: ":root" },
    );

    expect(result.ok).toBe(false);
    expect(!result.ok && result.failures?.[0]?.message).toMatch(
      /no lightness/i,
    );
  });

  it.each([
    ["not a color", "unparseable"],
    [42, "unparseable"],
    ["#0b5c3a80", "translucent"],
    ["oklch(0.7 0.4 150)", "out-of-gamut"],
  ])("lists an accent of %j as invalid (%s)", (accent, reason) => {
    const result = createThemeStylesheet(
      { accent } as unknown as ThemeOverride,
      { scope: ":root" },
    );

    expect(result).toMatchObject({
      ok: false,
      css: undefined,
      invalid: [{ theme: null, role: "accent", value: accent, reason }],
    });
  });

  it("reports a bad accent together with a bad scope", () => {
    const result = createThemeStylesheet({ accent: "nope" }, { scope: "body" });

    expect(result).toMatchObject({
      ok: false,
      invalidScope: true,
      invalid: [{ role: "accent", reason: "unparseable" }],
    });
  });

  it("measures a refused accent unmoved, so the findings show what fails", () => {
    const result = createThemeStylesheet(
      {
        accent: "#0b5c3a",
        color: { light: { surface: "#595959", surfaceRaised: "#595959" } },
      },
      { scope: ":root" },
    );

    expect(!result.ok && result.findings).toContainEqual(
      expect.objectContaining({
        theme: "light",
        foreground: "accent",
        passes: false,
      }),
    );
  });

  it("names the pair when a color set outside the accent's roles is the cause", () => {
    const result = createThemeStylesheet(
      { accent: "#0b5c3a", color: { light: { textMuted: "#aaaaaa" } } },
      { scope: ":root" },
    );

    expect(!result.ok && result.failures).toEqual([
      expect.objectContaining({
        theme: "light",
        pair: expect.objectContaining({
          foreground: "textMuted",
          background: "accentTint",
        }),
      }),
    ]);
  });

  it("has no failures on a refusal that is not about the accent", () => {
    const result = createThemeStylesheet({}, { scope: "body" });

    expect(!result.ok && result.failures).toEqual([]);
  });

  it("reports an accent that cannot be read through checkThemeContrast, without a second entry", () => {
    const result = createThemeStylesheet(
      { accent: "nope" },
      { scope: ":root" },
    );

    expect(!result.ok && result.invalid).toHaveLength(1);
  });
});

const roleNames = [
  "surface",
  "surfaceRaised",
  "text",
  "textMuted",
  "accent",
  "accentTint",
  "accentContrast",
  "hairline",
  "controlBoundary",
  "danger",
  "dangerTint",
  "scrim",
  "focusRing",
  "focusRingInner",
] as const;

describe("createThemeStylesheet filled controls and the selected row", () => {
  const fillName = nameOf(tokens.color.accentFill);
  const rowName = nameOf(tokens.color.selectedRow);

  /** The value a scope's own rule for a theme writes for one property. */
  function writtenFor(css: string, theme: string, property: string): string {
    const rule = readRules(css).find(
      (item) =>
        item.selector ===
          `:root[data-theme="${theme}"] .brand:not([data-theme])` &&
        item.conditions.length === 1,
    );
    return rule?.declarations[property] ?? "";
  }

  const { color } = themeValues.dark;
  /** A surface flattened over every backdrop the theme check uses. */
  const flattened = (surface: string) =>
    Object.values(tokenValues.representativeBackdrops).map((backdrop) =>
      compositeOver(surface, backdrop),
    );

  /** Whether a dark pair holds against the roles it is measured with. */
  function expectDarkPairHolds(css: string, roles: typeof color = color): void {
    const fill = writtenFor(css, "dark", fillName);
    const row = writtenFor(css, "dark", rowName);
    expect(contrastRatio(roles.accentContrast, fill)).toBeGreaterThanOrEqual(
      4.5,
    );
    for (const under of [
      ...flattened(roles.surface),
      ...flattened(roles.surfaceRaised),
    ]) {
      expect(contrastRatio(fill, under)).toBeGreaterThanOrEqual(3);
    }
    for (const text of [roles.accent, roles.text, roles.textMuted]) {
      expect(contrastRatio(text, row)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(roles.controlBoundary, row)).toBeGreaterThanOrEqual(3);
  }

  it("follows a role-by-role light accent and tint, as aliases", () => {
    const { css } = passed(createThemeStylesheet(brand, { scope: ".brand" }));
    expect(writtenFor(css, "light", fillName)).toBe("#0b5c3a");
    expect(writtenFor(css, "light", rowName)).toBe("#d9efe4");
  });

  it("derives the dark pair from the host's dark accent, in its hue, holding AA", () => {
    const { css } = passed(createThemeStylesheet(brand, { scope: ".brand" }));
    const fill = writtenFor(css, "dark", fillName);
    const row = writtenFor(css, "dark", rowName);
    const accentHue = toOklch(parseColor("#7fd9aa")).hue;

    expect(fill).toMatch(/^#[0-9a-f]{6}$/);
    expect(row).toMatch(/^#[0-9a-f]{6}$/);
    expect(toOklch(parseColor(fill)).hue).toBeCloseTo(accentHue, -1);
    expect(toOklch(parseColor(row)).hue).toBeCloseTo(accentHue, -1);
    expectDarkPairHolds(css, {
      ...color,
      ...brand.color?.dark,
    } as typeof color);
  });

  it("works the dark pair out again when a role it is measured against changes", () => {
    const override = {
      color: { dark: { text: "#f2f2f2", textMuted: "#d0d0d0" } },
    };
    const { css, derived } = passed(
      createThemeStylesheet(override, { scope: ".brand" }),
    );
    expectDarkPairHolds(css, {
      ...color,
      ...override.color.dark,
    } as typeof color);
    expect(derived.map((entry) => `${entry.theme} ${entry.role}`)).toEqual([
      "dark accentFill",
      "dark selectedRow",
    ]);
  });

  it("lists every pair value it writes in derived, and only those", () => {
    const { css, derived } = passed(
      createThemeStylesheet(brand, { scope: ".brand" }),
    );
    const pairs = derived.filter(
      (entry) => entry.role === "accentFill" || entry.role === "selectedRow",
    );
    expect(pairs).toHaveLength(4);
    for (const entry of pairs) {
      expect(entry.source).toBe("derived");
      expect(
        writtenFor(css, entry.theme, nameOf(tokens.color[entry.role])),
      ).toBe(entry.value);
    }
  });

  it("takes the fill from an explicit accent over the shorthand's", () => {
    const { css } = passed(
      createThemeStylesheet(
        {
          accent: "#6b2f8a",
          color: { light: { accent: "#0b5c3a" }, dark: { accent: "#7fd9aa" } },
        },
        { scope: ".brand" },
      ),
    );
    expect(writtenFor(css, "light", fillName)).toBe("#0b5c3a");
    // Pine's green, not the shorthand's purple.
    const pineHue = toOklch(parseColor("#7fd9aa")).hue;
    expect(
      toOklch(parseColor(writtenFor(css, "dark", fillName))).hue,
    ).toBeCloseTo(pineHue, -1);
  });

  it("writes the pair from the accent shorthand too", () => {
    const { css } = passed(
      createThemeStylesheet({ accent: "#6b2f8a" }, { scope: ".brand" }),
    );
    expect(writtenFor(css, "light", fillName)).toBe(
      writtenFor(css, "light", nameOf(tokens.color.accent)),
    );
    expect(writtenFor(css, "light", rowName)).toBe(
      writtenFor(css, "light", nameOf(tokens.color.accentTint)),
    );
    expect(writtenFor(css, "dark", fillName)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("leaves the pair alone when the accent and its tint are the SDK's", () => {
    const { css } = passed(
      createThemeStylesheet(
        { color: { light: { text: "#111111" } } },
        { scope: ".brand" },
      ),
    );
    expect(css).not.toContain(fillName);
    expect(css).not.toContain(rowName);
  });
});

describe("a translucent text role in the dark theme", () => {
  it.each(["text", "textMuted", "controlBoundary", "accentContrast"] as const)(
    "is measured as it is seen: %s",
    (role) => {
      const written = { ...themeValues.dark.color }[role];
      const { r, g, b } = parseColor(written);
      const result = createThemeStylesheet(
        {
          color: {
            dark: { accent: "#8ab4f8", [role]: `rgba(${r}, ${g}, ${b}, 0.99)` },
          },
        },
        { scope: ".brand" },
      );
      expect(result.ok ? [] : result.findings.filter((f) => !f.passes)).toEqual(
        [],
      );
      expect(result.ok).toBe(true);
    },
  );
});
