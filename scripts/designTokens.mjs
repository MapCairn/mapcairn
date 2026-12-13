// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isEntryPoint } from "./entryPoint.mjs";

/**
 * Generates `packages/theme/tokens.json`, the design tokens in the Design
 * Tokens Community Group format (the `$value` and `$type` JSON a design tool or
 * a build script reads), from the values `@mapcairn/theme` exports. The file is
 * never edited by hand: `update` writes it and `check` fails when the committed
 * file differs from what the package's values give, so it cannot drift.
 *
 *   node scripts/designTokens.mjs update
 *   node scripts/designTokens.mjs check
 *
 * Both read the built package (`packages/theme/dist`), so `pnpm run
 * tokens:update` and `pnpm run tokens:check` build the SDK packages first.
 *
 * The file has three token sets. `light` and `dark` hold what changes with the
 * theme (colour roles, shadows, the backdrop blur); `global` holds the rest
 * (space, radius, type, size, focus, motion and layers). A token's path in
 * its set is the path of the same token in the `tokens` contract
 * (`colour.surface`, `space.md`, `type.body.size`), which is also how the
 * custom properties are named in the source; the custom property names the
 * build generates are private and change between releases.
 *
 * Two units have no DTCG dimension, so they are numbers with the unit named
 * in the `com.mapcairn` extension: tracking (`em`) and the round radius
 * (`%`). The backdrop blur is a `blur()` and a `saturate()` filter, so it is
 * the blur radius with the CSS value beside it. `motion.spring` is a CSS
 * `linear()` easing, which the format cannot express, and is left out
 * ({@link UNEXPRESSIBLE_TOKENS}).
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** The committed file, relative to the repository. */
export const TOKENS_FILE = "packages/theme/tokens.json";

/** The extension key a token carries MapCairn's own data under (the format asks for a reverse-domain name). */
export const EXTENSION_KEY = "com.mapcairn";

/**
 * The tokens of the contract that the file leaves out, by their path in it,
 * each with the reason. A test reads this list, so a token missing from the
 * file for any other reason fails.
 *
 * @type {Record<string, string>}
 */
export const UNEXPRESSIBLE_TOKENS = {
  "motion.spring":
    "A CSS linear() easing, which the format's cubic bezier cannot express.",
};

/** The themes, in the order the file lists them. */
const THEMES = /** @type {const} */ (["light", "dark"]);

/** The decimal places a contrast ratio is written to, always rounded down. */
const RATIO_DECIMALS = 2;

/**
 * @typedef {object} TokenInputs What the generator reads from `@mapcairn/theme`.
 * @property {Record<string, any>} tokenValues The package's `tokenValues` export.
 * @property {(colour: string) => { r: number, g: number, b: number, a: number }} parseColour
 * @property {(colour: { r: number, g: number, b: number, a: number }) => string} toHex
 * @property {readonly {
 *   theme: string,
 *   foreground: string,
 *   background: string,
 *   kind: string,
 *   ratio: number,
 *   required: number,
 * }[]} findings The contrast findings of `checkThemeContrast({})`.
 */

/**
 * A number from a CSS number token.
 *
 * @param {string} text
 * @param {string} what What is being read, for the error.
 * @returns {number}
 */
function numberOf(text, what) {
  const value = Number(text);
  if (text.trim() === "" || !Number.isFinite(value)) {
    throw new Error(`${what}: "${text}" is not a number`);
  }
  return value;
}

/**
 * A DTCG dimension from a CSS length in `px` or `rem`; a bare `0` is `0px`.
 *
 * @param {string} css
 * @returns {{ value: number, unit: "px" | "rem" }}
 */
export function dimensionOf(css) {
  if (css === "0") {
    return { value: 0, unit: "px" };
  }
  const match = /^(-?\d*\.?\d+)(px|rem)$/.exec(css);
  if (match === null) {
    throw new Error(`"${css}" is not a length in px or rem`);
  }
  return {
    value: numberOf(match[1], css),
    unit: /** @type {"px" | "rem"} */ (match[2]),
  };
}

/**
 * Splits a list on the commas that are not inside brackets or quotes.
 *
 * @param {string} text
 * @returns {string[]}
 */
export function splitTopLevel(text) {
  /** @type {string[]} */
  const parts = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quote !== "") {
      quote = character === quote ? "" : quote;
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth -= 1;
    } else if (character === "," && depth === 0) {
      parts.push(text.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts;
}

/**
 * A DTCG colour value: the colour in its own space (`oklch` for the theme's
 * colours, `srgb` for hex) with a six-digit hex fallback for tools that read
 * only sRGB, and an `alpha` when it is translucent.
 *
 * @param {string} css An `oklch()` colour, a hex colour or `transparent`.
 * @param {Pick<TokenInputs, "parseColour" | "toHex">} colours
 * @returns {Record<string, unknown>}
 */
export function colourOf(css, { parseColour, toHex }) {
  const rgba = parseColour(css);
  const hex = toHex({ ...rgba, a: 1 });
  const oklch = /^oklch\(\s*(\S+)\s+(\S+)\s+(\S+)(?:\s*\/\s*(\S+))?\s*\)$/.exec(
    css,
  );
  if (oklch !== null) {
    return {
      colorSpace: "oklch",
      components: [
        numberOf(oklch[1], css),
        numberOf(oklch[2], css),
        numberOf(oklch[3], css),
      ],
      ...(oklch[4] === undefined || numberOf(oklch[4], css) === 1
        ? {}
        : { alpha: numberOf(oklch[4], css) }),
      hex,
    };
  }
  const channel = (/** @type {number} */ byte) =>
    Number((byte / 255).toFixed(4));
  return {
    colorSpace: "srgb",
    components: [channel(rgba.r), channel(rgba.g), channel(rgba.b)],
    ...(rgba.a < 1 ? { alpha: rgba.a } : {}),
    hex,
  };
}

/**
 * A DTCG shadow value, one object for each layer of a CSS `box-shadow`.
 *
 * @param {string} css Layers of `offset-x offset-y blur [spread] colour`, with an optional leading `inset`.
 * @param {Pick<TokenInputs, "parseColour" | "toHex">} colours
 * @returns {Record<string, unknown>[]}
 */
export function shadowOf(css, colours) {
  return splitTopLevel(css).map((layer) => {
    const match =
      /^(inset\s+)?(\S+)\s+(\S+)\s+(\S+)(?:\s+(\S+))?\s+(oklch\(.*\))$/.exec(
        layer,
      );
    if (match === null) {
      throw new Error(`"${layer}" is not a shadow layer`);
    }
    const [, inset, x, y, blur, fourth, colour] = match;
    // With three lengths the fourth group is empty and the colour follows.
    const spread = fourth === undefined ? "0" : fourth;
    return {
      color: colourOf(colour, colours),
      offsetX: dimensionOf(x),
      offsetY: dimensionOf(y),
      blur: dimensionOf(blur),
      spread: dimensionOf(spread),
      ...(inset === undefined ? {} : { inset: true }),
    };
  });
}

/**
 * A token: its type and value, and what else it carries.
 *
 * @param {string} type The DTCG type.
 * @param {unknown} value
 * @param {Record<string, unknown>} [more] `$description` or `$extensions`.
 * @returns {Record<string, unknown>}
 */
function token(type, value, more = {}) {
  return { $type: type, $value: value, ...more };
}

/**
 * A number with a unit the format has no dimension for, with the unit in the
 * extension.
 *
 * @param {string} css A number with an optional `em` or `%`.
 * @returns {Record<string, unknown>}
 */
function numberWithUnit(css) {
  const match = /^(-?\d*\.?\d+)(em|%)?$/.exec(css);
  if (match === null) {
    throw new Error(`"${css}" is not a number with an em or % unit`);
  }
  const unit = match[2];
  return token(
    "number",
    numberOf(match[1], css),
    unit === undefined ? {} : { $extensions: { [EXTENSION_KEY]: { unit } } },
  );
}

/**
 * A DTCG duration from a CSS time in milliseconds.
 *
 * @param {string} css
 * @returns {{ value: number, unit: "ms" }}
 */
function durationOf(css) {
  const match = /^(\d*\.?\d+)ms$/.exec(css);
  if (match === null) {
    throw new Error(`"${css}" is not a duration in ms`);
  }
  return { value: numberOf(match[1], css), unit: "ms" };
}

/**
 * A DTCG cubic bezier from a CSS `cubic-bezier()`.
 *
 * @param {string} css
 * @returns {number[]}
 */
function cubicBezierOf(css) {
  const match = /^cubic-bezier\(([^)]*)\)$/.exec(css);
  const points = (match?.[1] ?? "").split(",").map((point) => point.trim());
  const bezierPoints = 4;
  if (match === null || points.length !== bezierPoints) {
    throw new Error(`"${css}" is not a cubic-bezier of four numbers`);
  }
  return points.map((point) => numberOf(point, css));
}

/**
 * The names in a CSS font stack, without quotes.
 *
 * @param {string} css
 * @returns {string[]}
 */
function fontFamilyOf(css) {
  return splitTopLevel(css).map((name) => name.replace(/^(["'])(.*)\1$/, "$2"));
}

/**
 * The contrast measured for each colour role, as the extension and the
 * description the role carries. A pair is measured over every map backdrop
 * where the surface is translucent, so the ratio is the lowest of them,
 * rounded down so the file never claims more than was measured.
 *
 * @param {TokenInputs["findings"]} findings
 * @param {string} theme
 * @param {string} role
 * @returns {Record<string, unknown>}
 */
function contrastOf(findings, theme, role) {
  /** @type {Map<string, { kind: string, ratio: number, required: number }>} */
  const worst = new Map();
  for (const finding of findings) {
    if (finding.theme !== theme || finding.foreground !== role) {
      continue;
    }
    const known = worst.get(finding.background);
    if (known === undefined || finding.ratio < known.ratio) {
      worst.set(finding.background, {
        kind: finding.kind,
        ratio: finding.ratio,
        required: finding.required,
      });
    }
  }
  if (worst.size === 0) {
    return {};
  }
  const scale = 10 ** RATIO_DECIMALS;
  const pairs = [...worst].map(([against, { kind, ratio, required }]) => ({
    against,
    kind,
    ratio: Math.floor(ratio * scale) / scale,
    required,
  }));
  return {
    $description: `Lowest measured contrast: ${pairs
      .map(
        ({ against, ratio, required }) =>
          `${ratio}:1 on ${against} (needs ${required}:1)`,
      )
      .join(", ")}.`,
    $extensions: { [EXTENSION_KEY]: { contrast: pairs } },
  };
}

/**
 * One theme's set: the colour roles with their measured contrast, the two
 * shadows and the backdrop blur.
 *
 * @param {TokenInputs} inputs
 * @param {string} theme
 * @returns {Record<string, unknown>}
 */
function themeSet(inputs, theme) {
  const { tokenValues } = inputs;
  const { colour, shadow } = tokenValues.themeValues[theme];
  const colours = Object.fromEntries(
    tokenValues.colourRoleNames.map((role) => [
      role,
      token(
        "color",
        colourOf(colour[role], inputs),
        contrastOf(inputs.findings, theme, role),
      ),
    ]),
  );
  const blurRadius = /^blur\(([^)]+)\)/.exec(tokenValues.blurValue);
  if (blurRadius === null) {
    throw new Error(`"${tokenValues.blurValue}" does not start with a blur()`);
  }
  return {
    colour: colours,
    shadow: Object.fromEntries(
      Object.entries(shadow).map(([name, css]) => [
        name,
        token("shadow", shadowOf(/** @type {string} */ (css), inputs)),
      ]),
    ),
    effect: {
      blur: token("dimension", dimensionOf(blurRadius[1]), {
        $extensions: { [EXTENSION_KEY]: { css: tokenValues.blurValue } },
      }),
    },
  };
}

/**
 * The tokens of a record of CSS lengths.
 *
 * @param {Record<string, string>} lengths
 * @returns {Record<string, unknown>}
 */
function dimensions(lengths) {
  return Object.fromEntries(
    Object.entries(lengths).map(([name, css]) => [
      name,
      token("dimension", dimensionOf(css)),
    ]),
  );
}

/**
 * The type scale: size, line height and tracking for each step, then the
 * script-aware tracking and line heights.
 *
 * @param {Record<string, any>} tokenValues
 * @returns {Record<string, unknown>}
 */
function typeSet(tokenValues) {
  const steps = Object.fromEntries(
    Object.entries(tokenValues.typeScale).map(([step, scale]) => [
      step,
      {
        size: token("dimension", dimensionOf(scale.size)),
        lineHeight: token("number", numberOf(scale.lineHeight, step)),
        tracking: numberWithUnit(scale.tracking),
      },
    ]),
  );
  const { nonLatinType } = tokenValues;
  return {
    family: token("fontFamily", fontFamilyOf(tokenValues.fontFamily)),
    familyMono: token("fontFamily", fontFamilyOf(tokenValues.fontFamilyMono)),
    weight: Object.fromEntries(
      Object.entries(tokenValues.fontWeight).map(([name, weight]) => [
        name,
        token("fontWeight", numberOf(/** @type {string} */ (weight), name)),
      ]),
    ),
    ...steps,
    nonLatin: {
      tracking: numberWithUnit(nonLatinType.tracking),
      lineHeight: Object.fromEntries(
        Object.entries(nonLatinType.lineHeight).map(([step, height]) => [
          step,
          token("number", numberOf(/** @type {string} */ (height), step)),
        ]),
      ),
    },
  };
}

/**
 * The set of everything that does not change with the theme.
 *
 * @param {Record<string, any>} tokenValues
 * @returns {Record<string, unknown>}
 */
function globalSet(tokenValues) {
  const { motion, focusWidth, radius } = tokenValues;
  return {
    space: dimensions({ ...tokenValues.space, inset: tokenValues.inset }),
    radius: Object.fromEntries(
      Object.entries(radius).map(([name, css]) => [
        name,
        /^-?\d*\.?\d+%$/.test(/** @type {string} */ (css))
          ? numberWithUnit(/** @type {string} */ (css))
          : token("dimension", dimensionOf(/** @type {string} */ (css))),
      ]),
    ),
    type: typeSet(tokenValues),
    size: dimensions(tokenValues.size),
    focus: dimensions({
      innerWidth: focusWidth.inner,
      outerWidth: focusWidth.outer,
    }),
    motion: {
      duration: Object.fromEntries(
        Object.entries(motion.duration).map(([name, css]) => [
          name,
          token("duration", durationOf(/** @type {string} */ (css))),
        ]),
      ),
      easing: token("cubicBezier", cubicBezierOf(motion.easing)),
    },
    layer: Object.fromEntries(
      Object.entries(tokenValues.zIndex).map(([name, level]) => [
        name,
        token("number", numberOf(/** @type {string} */ (level), name)),
      ]),
    ),
  };
}

/**
 * The whole token file as an object.
 *
 * @param {TokenInputs} inputs
 * @returns {Record<string, unknown>}
 */
export function buildDesignTokens(inputs) {
  return {
    $description:
      "MapCairn design tokens in the Design Tokens Community Group format. Generated from @mapcairn/theme: do not edit it by hand. The light and dark sets hold what changes with the theme and the global set holds the rest. A token's path in its set is its path in the tokens contract.",
    ...Object.fromEntries(
      THEMES.map((theme) => [theme, themeSet(inputs, theme)]),
    ),
    global: globalSet(inputs.tokenValues),
  };
}

/**
 * The text of the committed file for a token object.
 *
 * @param {Record<string, unknown>} tokens
 * @returns {string}
 */
export function serialiseDesignTokens(tokens) {
  return `${JSON.stringify(tokens, null, 2)}\n`;
}

/**
 * Loads what the generator reads from the built theme package.
 *
 * @param {string} [root] The repository folder.
 * @returns {Promise<TokenInputs>}
 */
export async function loadInputs(root = ROOT) {
  const entry = path.join(root, "packages", "theme", "dist", "index.js");
  const theme = await import(pathToFileURL(entry).href);
  return {
    tokenValues: theme.tokenValues,
    parseColour: theme.parseColour,
    toHex: theme.toHex,
    findings: theme.checkThemeContrast({}).findings,
  };
}

/**
 * Writes or checks the committed token file.
 *
 * @param {object} input
 * @param {string} input.mode `update` writes the file; `check` compares it.
 * @param {string} [input.root] The repository folder.
 * @param {TokenInputs} input.inputs What the theme package gives.
 * @returns {{ ok: boolean, message: string }}
 */
export function run({ mode, root = ROOT, inputs }) {
  const file = path.join(root, TOKENS_FILE);
  const text = serialiseDesignTokens(buildDesignTokens(inputs));
  if (mode === "update") {
    writeFileSync(file, text);
    return { ok: true, message: `${TOKENS_FILE} written` };
  }
  if (mode !== "check") {
    return { ok: false, message: "Use `update` or `check`." };
  }
  let committed = "";
  try {
    committed = readFileSync(file, "utf8");
  } catch {
    committed = "";
  }
  return committed === text
    ? { ok: true, message: `${TOKENS_FILE} is up to date` }
    : {
        ok: false,
        message: `${TOKENS_FILE} differs from the theme package's values: run pnpm run tokens:update and commit the result`,
      };
}

if (isEntryPoint(import.meta.url)) {
  const result = run({
    mode: process.argv[2] ?? "",
    inputs: await loadInputs(),
  });
  console.log(result.message);
  process.exitCode = result.ok ? 0 : 1;
}
