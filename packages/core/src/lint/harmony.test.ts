// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error The scanner is dependency-free JavaScript with JSDoc types.
import { scanSource } from "../../../../scripts/harmony/rules.mjs";
// @ts-expect-error The scanner is dependency-free JavaScript with JSDoc types.
import {
  applyAllowList,
  isExemptSurface,
  listSourceFiles,
  scanRepo,
} from "../../../../scripts/harmony/scan.mjs";

/** One failing and one passing snippet for a rule. */
interface Case {
  readonly rule: string;
  readonly name: string;
  readonly file: string;
  readonly bad: string;
  readonly good: string;
}

const CSS = "packages/map/src/ui/Example/Example.css.ts";
const TSX = "packages/map/src/ui/Example/Example.tsx";
const TS = "packages/map/src/host/example.ts";

/** A Lit source file that renders `body`. */
const lit = (body: string): string =>
  `import { html, svg } from "lit";\nexport const view = (on: boolean, t: (key: string) => string) =>\n  html\`${body}\`;\n`;

const css = (body: string): string =>
  `import { style } from "@vanilla-extract/css";\nimport { focusRing, tokens } from "@mapcairn/theme";\nexport const a = style({\n${body}\n});\n`;

/**
 * A hit-area style `a` that removes its own outline, and a style `b` for the
 * visible part inside it, styled by `inner` while `a` has keyboard focus.
 */
const delegatedRing = (inner: string): string =>
  `${css('  selectors: { "&:focus-visible": { outline: "none" } },')}export const b = style({\n  selectors: { [\`\${a}:focus-visible > &\`]: ${inner} },\n});\n`;

const cases: readonly Case[] = [
  {
    rule: "logical-property",
    name: "a physical margin",
    file: CSS,
    bad: css("  marginLeft: tokens.space.sm,"),
    good: css("  marginInlineStart: tokens.space.sm,"),
  },
  {
    rule: "logical-property",
    name: "a physical padding",
    file: CSS,
    bad: css("  paddingRight: tokens.space.sm,"),
    good: css("  paddingInlineEnd: tokens.space.sm,"),
  },
  {
    rule: "logical-property",
    name: "a physical inset",
    file: CSS,
    bad: css('  right: 0,\n  position: "relative",'),
    good: css('  insetInlineEnd: 0,\n  position: "relative",'),
  },
  {
    rule: "logical-property",
    name: "a physical border",
    file: CSS,
    bad: css("  borderLeft: `1px solid ${tokens.color.hairline}`,"),
    good: css("  borderInlineStart: `1px solid ${tokens.color.hairline}`,"),
  },
  {
    rule: "logical-property",
    name: "a physical corner radius",
    file: CSS,
    bad: css("  borderTopLeftRadius: tokens.radius.sheet,"),
    good: css("  borderStartStartRadius: tokens.radius.sheet,"),
  },
  {
    rule: "logical-property",
    name: "left-aligned text",
    file: CSS,
    bad: css('  textAlign: "left",'),
    good: css('  textAlign: "start",'),
  },
  {
    rule: "logical-property",
    name: "a float",
    file: CSS,
    bad: css('  float: "right",'),
    good: css('  float: "inline-end",'),
  },
  {
    rule: "logical-property",
    name: "a physical transform origin",
    file: CSS,
    bad: css('  transformOrigin: "left center",'),
    good: css(
      `  transformOrigin: "left center",\n  selectors: { '[dir="rtl"] &': { transformOrigin: "right center" } },`,
    ),
  },
  {
    rule: "logical-property",
    name: "a gradient that runs to the right",
    file: CSS,
    bad: css("  backgroundImage: `linear-gradient(to right, red, blue)`,"),
    good: css("  backgroundImage: `linear-gradient(to bottom, red, blue)`,"),
  },
  {
    rule: "logical-property",
    name: "a horizontal translation that does not mirror",
    file: CSS,
    bad: css('  transform: "translateX(8px)",'),
    good: css(
      `  selectors: { '[dir="rtl"] &': { transform: "translateX(-8px)" } },`,
    ),
  },
  {
    rule: "logical-property",
    name: "a translation reversed only under :dir(rtl), which the build rewrites",
    file: CSS,
    bad: css(
      `  transform: "translateX(8px)",\n  selectors: { "&:dir(rtl)": { transform: "translateX(-8px)" } },`,
    ),
    good: css(
      `  transform: "translateX(8px)",\n  selectors: { '[dir="rtl"] &': { transform: "translateX(-8px)" } },`,
    ),
  },
  {
    rule: "colour-literal",
    name: "hex colour",
    file: CSS,
    bad: css('  color: "#ff0000",'),
    good: css("  color: tokens.color.text,"),
  },
  {
    rule: "colour-literal",
    name: "rgb colour in a template",
    file: CSS,
    bad: css("  boxShadow: `0 0 0 1px rgb(0 0 0 / 0.2)`,"),
    good: css("  boxShadow: `0 0 0 1px ${tokens.color.hairline}`,"),
  },
  {
    rule: "colour-literal",
    name: "hsl colour",
    file: CSS,
    bad: css('  background: "hsl(210 20% 90%)",'),
    good: css('  background: "transparent",'),
  },
  {
    rule: "colour-literal",
    name: "oklch colour",
    file: CSS,
    bad: css('  color: "oklch(0.5 0.1 250)",'),
    good: css('  color: "currentColor",'),
  },
  {
    rule: "colour-literal",
    name: "colour in a style prop",
    file: TSX,
    bad: `export const x = <div style={{ "--x": "#fff" }} />;`,
    good: `export const x = <div style={{ "--x": 1 }} />;`,
  },
  {
    rule: "radius",
    name: "off-scale radius",
    file: CSS,
    bad: css('  borderRadius: "12px",'),
    good: css("  borderRadius: tokens.radius.control,"),
  },
  {
    rule: "radius",
    name: "numeric radius",
    file: CSS,
    bad: css("  borderRadius: 8,"),
    good: css('  borderRadius: "50%",'),
  },
  {
    rule: "radius",
    name: "zero radius",
    file: CSS,
    bad: css('  borderTopLeftRadius: "0.5rem",'),
    good: css("  borderRadius: 0,"),
  },
  {
    rule: "spacing",
    name: "px padding",
    file: CSS,
    bad: css('  padding: "10px",'),
    good: css("  padding: tokens.space.md,"),
  },
  {
    rule: "spacing",
    name: "numeric margin",
    file: CSS,
    bad: css("  marginTop: 8,"),
    good: css("  marginTop: 0,"),
  },
  {
    rule: "spacing",
    name: "rem gap",
    file: CSS,
    bad: css('  gap: "0.75rem",'),
    good: css("  gap: `calc(${tokens.space.sm} * 2)`,"),
  },
  {
    rule: "spacing",
    name: "px inset",
    file: CSS,
    bad: css('  inset: "12px 0 0 0",'),
    good: css('  inset: "0 auto auto 50%",'),
  },
  {
    rule: "spacing",
    name: "3px border",
    file: CSS,
    bad: css('  border: "3px solid red",'),
    good: css("  border: `2px solid ${tokens.color.hairline}`,"),
  },
  {
    rule: "font-size",
    name: "literal font size",
    file: CSS,
    bad: css('  fontSize: "16px",'),
    good: css("  fontSize: tokens.type.body.size,"),
  },
  {
    rule: "font-size",
    name: "font size below 13px",
    file: CSS,
    bad: css("  fontSize: 12,"),
    good: css("  fontSize: tokens.type.small.size,"),
  },
  {
    rule: "font-size",
    name: "small rem font size",
    file: CSS,
    bad: css('  fontSize: "0.75rem",'),
    good: css('  fontSize: "inherit",'),
  },
  {
    rule: "font-family",
    name: "font family",
    file: CSS,
    bad: css('  fontFamily: "Arial, sans-serif",'),
    good: css("  fontFamily: tokens.type.family,"),
  },
  {
    rule: "font-family",
    name: "font shorthand",
    file: CSS,
    bad: css('  font: "14px Arial",'),
    good: css('  font: "inherit",'),
  },
  {
    rule: "font-family",
    name: "font feature settings",
    file: CSS,
    bad: css('  fontFeatureSettings: "tnum",'),
    good: css('  fontVariantNumeric: "tabular-nums",'),
  },
  {
    rule: "font-weight",
    name: "bold",
    file: CSS,
    bad: css("  fontWeight: 700,"),
    good: css("  fontWeight: tokens.type.weight.semibold,"),
  },
  {
    rule: "font-weight",
    name: "literal 600",
    file: CSS,
    bad: css("  fontWeight: 600,"),
    good: css("  fontWeight: tokens.type.weight.regular,"),
  },
  {
    rule: "z-index",
    name: "raw z-index",
    file: CSS,
    bad: css("  zIndex: 10,"),
    good: css('  zIndex: zLayer("chrome"),'),
  },
  {
    rule: "z-index",
    name: "string z-index",
    file: CSS,
    bad: css('  zIndex: "999",'),
    good: css("  zIndex: tokens.z.sheet,"),
  },
  {
    rule: "position",
    name: "absolute outside a floating surface",
    file: CSS,
    bad: css('  position: "absolute",'),
    good: css('  position: "relative",'),
  },
  {
    rule: "position",
    name: "fixed outside a floating surface",
    file: CSS,
    bad: css('  position: "fixed",'),
    good: css('  position: "sticky",'),
  },
  {
    rule: "outline",
    name: "outline none",
    file: CSS,
    bad: css('  selectors: { "&:focus": { outline: "none" } },'),
    good: css(
      '  selectors: { "&:focus": { outline: "none" }, "&:focus-visible": focusRing },',
    ),
  },
  {
    rule: "outline",
    name: "outline none on a hit area whose visible part carries the ring",
    file: CSS,
    bad: delegatedRing("{ backgroundColor: tokens.color.accent }"),
    good: delegatedRing("focusRing"),
  },
  {
    rule: "outline",
    name: "outline 0",
    file: CSS,
    bad: css("  outline: 0,"),
    good: css("  outline: `2px solid ${tokens.color.accent}`,"),
  },
  {
    rule: "outline",
    name: "outline-style none",
    file: CSS,
    bad: css('  outlineStyle: "none",'),
    good: css("  ...focusRing,\n  outlineStyle: 'none',"),
  },
  {
    rule: "motion",
    name: "literal transition duration",
    file: CSS,
    bad: css('  transition: "opacity 200ms ease",'),
    good: css(
      "  transition: `opacity ${tokens.motion.duration.base} ${tokens.motion.easing}`,",
    ),
  },
  {
    rule: "motion",
    name: "literal animation duration",
    file: CSS,
    bad: css("  animation: `${spin} 1s linear infinite`,"),
    good: css("  animation: `${spin} ${tokens.motion.duration.slow} linear`,"),
  },
  {
    rule: "motion",
    name: "literal transition-duration",
    file: CSS,
    bad: css('  transitionDuration: "0.3s",'),
    good: css('  transition: "none",'),
  },
  {
    rule: "engine-selector",
    name: "MapLibre selector in a style",
    file: CSS,
    bad: css('  selectors: { ".maplibregl-map &": { margin: 0 } },'),
    good: css('  selectors: { "&:hover": { margin: 0 } },'),
  },
  {
    rule: "engine-selector",
    name: "MapLibre selector in a script",
    file: TS,
    bad: `export const sel = ".maplibregl-canvas";`,
    good: `export const sel = ".mapcairn-canvas";`,
  },
  {
    rule: "inline-style",
    name: "style prop with a real property",
    file: TSX,
    bad: `export const x = <div style={{ top: 4 }} />;`,
    good: `export const x = <div style={{ "--fill": 4 }} />;`,
  },
  {
    rule: "inline-style",
    name: "style prop with a variable",
    file: TSX,
    bad: `export const x = <div style={styles} />;`,
    good: `export const x = <div className={cls} />;`,
  },
  {
    rule: "inline-style",
    name: "style prop on a component",
    file: TSX,
    bad: `export const x = <Track style={{ width: "10px" }} />;`,
    good: `export const x = <Track style={{ "--fill": fill } as CSSProperties} />;`,
  },
  {
    rule: "tab-index",
    name: "tabIndex above 0 in JSX",
    file: TSX,
    bad: `export const x = <div tabIndex={2} />;`,
    good: `export const x = <div tabIndex={-1} />;`,
  },
  {
    rule: "tab-index",
    name: "tabindex attribute in html",
    file: "packages/web/public/page.html",
    bad: `<div tabindex="3"></div>`,
    good: `<div tabindex="0"></div>`,
  },
  {
    rule: "tab-index",
    name: "tabIndex assigned in a script",
    file: TS,
    bad: `export const f = (el: HTMLElement) => { el.tabIndex = 5; };`,
    good: `export const f = (el: HTMLElement) => { el.tabIndex = -1; };`,
  },
  {
    rule: "viewport",
    name: "user-scalable=no",
    file: "packages/web/src/root.tsx",
    bad: `export const m = <meta name="viewport" content="width=device-width, user-scalable=no" />;`,
    good: `export const m = <meta name="viewport" content="width=device-width, initial-scale=1" />;`,
  },
  {
    rule: "viewport",
    name: "maximum-scale in html",
    file: "packages/web/index.html",
    bad: `<meta name="viewport" content="width=device-width, maximum-scale=1">`,
    good: `<meta name="viewport" content="width=device-width">`,
  },
  {
    rule: "live-region",
    name: "aria-live",
    file: TSX,
    bad: `export const x = <div aria-live="polite" />;`,
    good: `export const x = <div aria-live="off" />;`,
  },
  {
    rule: "live-region",
    name: 'role="status"',
    file: TSX,
    bad: `export const x = <p role="status">Saved</p>;`,
    good: `export const x = <p>Saved</p>;`,
  },
  {
    rule: "live-region",
    name: 'role="alert" in a script',
    file: TS,
    bad: `export const a = { role: "alert" };`,
    good: `export const a = { role: "group" };`,
  },
  {
    rule: "icon-sizing",
    name: "size on a icon",
    file: TSX,
    bad: `import { MagnifyingGlass } from "@phosphor-icons/react";\nexport const x = <MagnifyingGlass size={20} />;`,
    good: `import { MagnifyingGlass } from "@phosphor-icons/react";\nexport const x = <Icon icon={MagnifyingGlass} />;`,
  },
  {
    rule: "icon-sizing",
    name: "weight on an aliased icon",
    file: TSX,
    bad: `import { MagnifyingGlass as Magnifier } from "@phosphor-icons/react";\nexport const x = <Magnifier weight="bold" />;`,
    good: `import { MagnifyingGlass as Magnifier } from "@phosphor-icons/react";\nexport const x = <Magnifier className={cls} />;`,
  },
  {
    rule: "icon-sizing",
    name: "size on the Icon component",
    file: TSX,
    bad: `export const x = <Icon icon={MagnifyingGlass} size={32} />;`,
    good: `export const x = <IconButton icon={MagnifyingGlass} label="Search" size="compact" />;`,
  },
  {
    rule: "icon-only-button",
    name: "button with only an icon",
    file: TSX,
    bad: `import { X } from "@phosphor-icons/react";\nexport const b = <button type="button"><X /></button>;`,
    good: `import { X } from "@phosphor-icons/react";\nexport const b = <button type="button" aria-label="Close"><X /></button>;`,
  },
  {
    rule: "icon-only-button",
    name: "button with only an Icon",
    file: TSX,
    bad: `export const b = (\n  <button type="button">\n    <Icon icon={X} />\n  </button>\n);`,
    good: `export const b = (\n  <button type="button">\n    <Icon icon={X} />\n    Close\n  </button>\n);`,
  },
  {
    rule: "icon-only-button",
    name: "button with a bare svg",
    file: TSX,
    bad: `export const b = <button type="button"><svg viewBox="0 0 1 1"><path d="M0 0" /></svg></button>;`,
    good: `export const b = <button type="button" title="Close"><svg viewBox="0 0 1 1"><path d="M0 0" /></svg></button>;`,
  },
  {
    rule: "engine-control",
    name: "L.control",
    file: TS,
    bad: `export const c = (L: any) => L.control.zoom();`,
    good: `export const c = (L: any) => L.map("x", { zoomControl: false });`,
  },
  {
    rule: "engine-control",
    name: "addControl",
    file: TS,
    bad: `export const c = (map: any, ctl: unknown) => map.addControl(ctl);`,
    good: `export const c = (map: any) => map.remove();`,
  },
  {
    rule: "engine-control",
    name: "MapLibre NavigationControl",
    file: TS,
    bad: `export const c = (g: any) => new g.NavigationControl();`,
    good: `export const c = (g: any) => new g.Map();`,
  },
  {
    rule: "service-singleton",
    name: "createServices at module scope",
    file: "packages/web/src/host/startMapPage.ts",
    bad: `import { createServices } from "../composition/createServices";\nexport const services = createServices();`,
    good: `import { createServices } from "../composition/createServices";\nexport const make = () => createServices();\nexport function build() {\n  return createServices();\n}`,
  },
  {
    rule: "service-singleton",
    name: "createServices in an arrow at module scope",
    file: "packages/web/src/host/startMapPage.ts",
    bad: `const services = createServices({ overrides: {} });`,
    good: `const make = () =>\n  createServices({ overrides: {} });`,
  },
  {
    rule: "service-singleton",
    name: "adapter constructed outside the composition root",
    file: "packages/map/src/host/useThing.ts",
    bad: `export const store = new LocalStorageSettingsStore();`,
    good: `export const store = useSettings();`,
  },
  {
    rule: "service-singleton",
    name: "browser adapter constructed in a component",
    file: TSX,
    bad: `const clip = new BrowserClipboard();`,
    good: `const clip = useClipboard();`,
  },
  {
    rule: "inline-style",
    name: "a style attribute binding in a Lit template",
    file: TS,
    bad: lit("<div style=${on ? 'display: none' : ''}></div>"),
    good: lit('<div class=${on ? "a" : "b"}></div>'),
  },
  {
    rule: "inline-style",
    name: "a static style attribute in a Lit template",
    file: TS,
    bad: lit('<div style="--offset: 4px"></div>'),
    good: lit('<div data-style="wide"></div>'),
  },
  {
    rule: "inline-style",
    name: "a style property or boolean binding in a Lit template",
    file: TS,
    bad: lit("<div .style=${'display: none'}></div>"),
    good: lit("<div .styles=${'wide'}></div>"),
  },
  {
    rule: "inline-style",
    name: "a style element in a Lit template",
    file: TS,
    bad: lit("<style>a { display: none }</style>"),
    good: lit("<span></span>"),
  },
  {
    rule: "colour-literal",
    name: "a raw colour in a Lit template",
    file: TS,
    bad: lit('<svg><path fill="#336699"></path></svg>'),
    good: lit('<svg><path fill="currentColor"></path></svg>'),
  },
  {
    rule: "colour-literal",
    name: "a raw colour bound in a nested svg template",
    file: TS,
    bad: lit(
      '<svg>${svg`<path stroke=${on ? "rgb(0, 0, 0)" : "none"} />`}</svg>',
    ),
    good: lit('<a href="#add" aria-controls="#face">${t("a")}</a>'),
  },
  {
    rule: "icon-only-button",
    name: "an icon-only button with no name in a Lit template",
    file: TS,
    bad: lit(
      '<button type="button" @click=${() => on}><svg viewBox="0 0 8 8"><path d="M0 0"></path></svg></button>',
    ),
    good: lit(
      '<button type="button" aria-label=${t("close")}><svg viewBox="0 0 8 8"></svg></button>',
    ),
  },
  {
    rule: "icon-only-button",
    name: "an unnamed button that holds only a drawn icon in a Lit template",
    file: TS,
    bad: lit(
      '<button type="button">${drawIcon(CHECK_ICON, styles.check)}</button>',
    ),
    good: lit(
      '<button type="button">${t("done")}${drawIcon(CHECK_ICON, styles.check)}</button>',
    ),
  },
  {
    rule: "icon-only-button",
    name: "a button whose conditional content is only icons in a Lit template",
    file: TS,
    bad: lit("<button>${on ? svg`<svg></svg>` : html`<svg></svg>`}</button>"),
    good: lit('<button>${on ? svg`<svg></svg>` : t("close")}</button>'),
  },
  {
    rule: "lit-import",
    name: "static styles from Lit in the map package",
    file: TS,
    bad: 'import { css, html } from "lit";\n',
    good: 'import { html } from "lit";\n',
  },
  {
    rule: "unreadable-template",
    name: "a template that never closes",
    file: TS,
    bad: "export const a = html`<p>",
    good: "export const a = html`<p></p>`;\n",
  },
  {
    rule: "markup-from-string",
    name: "an innerHTML binding in a Lit template in the map package",
    file: TS,
    bad: lit("<div .innerHTML=${this.body}></div>"),
    good: lit("<div .textContent=${this.body}></div>"),
  },
  {
    rule: "markup-from-string",
    name: "an outerHTML binding in a Lit template in the map package",
    file: TS,
    bad: lit("<div .outerHTML=${this.body}></div>"),
    good: lit("<div>${this.body}</div>"),
  },
  {
    rule: "markup-from-string",
    name: "markup assigned in a script of the map package",
    file: TS,
    bad: "element.innerHTML = body;\n",
    good: "const same = element.innerHTML === body;\n",
  },
  {
    rule: "markup-from-string",
    name: "markup inserted in a script of the map package",
    file: TS,
    bad: 'element.insertAdjacentHTML("beforeend", body);\n',
    good: "element.append(body);\n",
  },
];

describe("harmony rules", () => {
  for (const { rule, name, file, bad, good } of cases) {
    it(`${rule}: flags ${name}`, () => {
      const found = scanSource(file, bad).map((v: { rule: string }) => v.rule);
      expect(found).toContain(rule);
    });
    it(`${rule}: passes the fix for ${name}`, () => {
      const found = scanSource(file, good).map((v: { rule: string }) => v.rule);
      expect(found).not.toContain(rule);
    });
  }

  it("covers every rule id the scanner can report", () => {
    const ids = new Set(cases.map((c) => c.rule));
    expect([...ids].sort()).toEqual(
      [
        "colour-literal",
        "engine-control",
        "engine-selector",
        "font-family",
        "font-size",
        "font-weight",
        "icon-only-button",
        "icon-sizing",
        "inline-style",
        "lit-import",
        "live-region",
        "logical-property",
        "markup-from-string",
        "motion",
        "outline",
        "position",
        "radius",
        "service-singleton",
        "spacing",
        "tab-index",
        "unreadable-template",
        "viewport",
        "z-index",
      ].sort(),
    );
  });

  it("reports the file, the line and the rule id", () => {
    const found = scanSource(CSS, css('  zIndex: 10,\n  color: "#fff",'));
    expect(found).toEqual([
      expect.objectContaining({ file: CSS, line: 4, rule: "z-index" }),
      expect.objectContaining({ file: CSS, line: 5, rule: "colour-literal" }),
    ]);
  });
});

describe("Lit templates in the harmony scanner", () => {
  const rules = (source: string): string[] =>
    scanSource(TS, source).map((v: { rule: string }) => v.rule);

  it.each([
    [
      "a name by aria-labelledby",
      '<button aria-labelledby="a"><svg></svg></button>',
    ],
    ["a name by title", '<button title=${t("a")}><svg></svg></button>'],
    [
      "a name set as a property",
      '<button .ariaLabel=${t("a")}><svg></svg></button>',
    ],
    ["a name on the icon", '<button><svg aria-label=${t("a")}></svg></button>'],
    [
      "a title inside the icon",
      '<button><svg><title>${t("a")}</title></svg></button>',
    ],
    [
      "an element directive, which may set the name",
      "<button ${named(t)}><svg></svg></button>",
    ],
    ["text beside the icon", '<button><svg></svg> ${t("a")}</button>'],
    [
      "a hidden label element",
      '<button><svg></svg><span class=${hidden}>${t("a")}</span></button>',
    ],
    ["an empty button", "<button></button>"],
    ["a button inside a comment", "<!-- <button><svg></svg></button> -->"],
  ])("accepts %s", (_name, body) => {
    expect(rules(lit(body))).not.toContain("icon-only-button");
  });

  it("does not detect an icon held in a variable (a known limit)", () => {
    expect(rules(lit("<button>${closeIcon}</button>"))).toEqual([]);
  });

  it("reads a template whose tag is an alias of the Lit import", () => {
    const source =
      'import { html as markup } from "lit";\nexport const a = markup`<div style="x"></div>`;\n';
    expect(rules(source)).toEqual(["inline-style"]);
  });

  it("reads no template from text that only ends in the word", () => {
    expect(
      rules(
        'export const type = `text/html`;\nexport const b = "<i style=1>";\n',
      ),
    ).toEqual([]);
  });

  it.each([
    [
      "an untagged template that ends in a tag name",
      'export const a = `${name} > svg`;\nexport const b = "<i style=1>";\nexport const c = `x`;\n',
    ],
    [
      "a quoted string",
      'export const a = "write html` here";\nexport const b = \'<i style="1">\';\n',
    ],
    [
      "a regular expression that holds a backtick",
      'export const a = /`/g;\nexport const b = "<i style=1>";\n',
    ],
  ])("reads no template from %s", (_name, source) => {
    expect(rules(source)).toEqual([]);
  });

  it.each([
    [
      "a regular expression that holds a backtick",
      "export const a = (v) => v.replace(/[`']/g, '');\n",
    ],
    ["a division", "export const a = (v) => v / 2 / 3;\n"],
  ])("still reads a template after %s", (_name, before) => {
    expect(
      rules(`${before}export const b = html\`<i style="x"></i>\`;\n`),
    ).toEqual(["inline-style"]);
  });

  it("still reads a template between two closing JSX tags on one line", () => {
    const source =
      'export const A = () => <p>{x}</p>; export const b = html`<i style="x"></i>`;\n';
    expect(
      scanSource("packages/map/src/a.tsx", source).map(
        (v: { rule: string }) => v.rule,
      ),
    ).toContain("inline-style");
  });

  it("reads a template nested in an untagged one", () => {
    expect(
      rules('export const a = `${html`<i style="x"></i>`} here`;\n'),
    ).toEqual(["inline-style"]);
  });

  it("reports the line of a binding deep in a template", () => {
    const found = scanSource(
      TS,
      lit(
        '\n    <ul>\n      ${on ? html`\n        <li style=${"x"}></li>` : ""}\n    </ul>',
      ),
    );
    expect(found).toEqual([
      expect.objectContaining({ line: 6, rule: "inline-style" }),
    ]);
  });
});

describe("ways round the Lit template rules", () => {
  const rules = (source: string, file: string = TS): string[] =>
    scanSource(file, source).map((v: { rule: string }) => v.rule);
  /** A style attribute after `hole`: it is found only if the hole was read to its end. */
  const after = (hole: string): string =>
    lit(`<p>\${${hole}}</p><button style="x"><svg></svg></button>`);

  it.each([
    ["a regular expression with a quote", 's.replace(/\'/g, "")'],
    ["a regular expression with a brace", 's.replace(/}/g, "")'],
    ["a regular expression with an opening brace", "s.split(/{/)"],
    ["a regular expression with a backtick", 's.replace(/`/g, "")'],
    ["a regular expression that starts with >", 's.replace(/>/g, "a/`")'],
    ["a line comment with an apostrophe", "// it's here\n s"],
    ["a block comment with a brace and a backtick", "/* } ` */ s"],
  ])("reads on past a hole with %s", (_name, hole) => {
    expect(rules(after(hole))).toEqual(["inline-style", "icon-only-button"]);
  });

  it.each([
    ["template", 'export const a = html`<p style="x">'],
    ["hole", "export const a = html`<p>${ open ? 1 : 2 </p>`;"],
    ["untagged template", "export const a = `never closed;\n"],
  ])("refuses a %s that never closes", (_name, source) => {
    expect(rules(source)).toContain("unreadable-template");
  });

  it.each([
    ["an apostrophe in a line comment", "// isn't it\n "],
    ["a block comment", "/* c */ "],
  ])("reads an icon-only button whose hole has %s", (_name, comment) => {
    expect(
      rules(
        lit(`<button>\${${comment}on ? svg\`<svg></svg>\` : nothing}</button>`),
      ),
    ).toEqual(["icon-only-button"]);
  });

  it("reads the attributes of a tag whose name is a hole", () => {
    expect(
      rules(
        lit('<${tag} style="y" .controller=${c}></${tag}><i fill="red"></i>'),
      ),
    ).toEqual(["inline-style", "colour-literal"]);
  });

  it.each([
    ["a bound role", "lit", '<div role=${"alert"}></div>', "live-region"],
    [
      "a role property",
      "lit",
      '<div .role=${on ? "status" : nothing}></div>',
      "live-region",
    ],
    [
      "a bound aria-live",
      "lit",
      '<div aria-live=${on ? "polite" : "off"}></div>',
      "live-region",
    ],
    [
      "an ariaLive property",
      "lit",
      '<div .ariaLive=${"assertive"}></div>',
      "live-region",
    ],
    [
      "a written ariaLive property",
      "lit",
      '<div .ariaLive="polite"></div>',
      "live-region",
    ],
    [
      "a bound tabindex",
      "lit",
      "<div tabindex=${on ? 3 : 0}></div>",
      "tab-index",
    ],
    ["a tabIndex property", "lit", "<div .tabIndex=${3}></div>", "tab-index"],
    [
      "a tabindex bound to a string",
      "lit",
      '<div tabindex=${"2"}></div>',
      "tab-index",
    ],
  ])("flags %s", (_name, _kind, body, rule) => {
    expect(rules(lit(body))).toEqual([rule]);
  });

  it.each([
    '<div role=${"group"} .role=${this.role}></div>',
    '<div aria-live=${"off"}></div>',
    "<div tabindex=${-1} .tabIndex=${on ? 0 : this.index}></div>",
  ])("passes the bound values in %s", (body) => {
    expect(rules(lit(body))).toEqual([]);
  });

  it("lets the live region components bind their roles", () => {
    expect(
      rules(
        lit('<div role=${"status"}></div>'),
        "packages/map/src/ui/LiveRegion/live.ts",
      ),
    ).toEqual([]);
  });

  it.each([
    'fill="red"',
    'stroke="white"',
    'fill=${on ? "black" : "none"}',
    'fill=${this.colour ?? "rebeccapurple"}',
    '.color=${"red"}',
    'fill="var(--ink, red)"',
    'fill="#${hex}"',
  ])("flags the colour in %s", (attribute) => {
    expect(rules(lit(`<svg ${attribute}></svg>`))).toEqual(["colour-literal"]);
  });

  it.each([
    'fill="currentColor"',
    'fill="none" stroke="transparent" color="inherit"',
    'fill="context-fill" stroke="context-stroke"',
    'fill="url(#gradient)" stroke="url(#${id})"',
    "fill=${`url(#${id})`}",
    'fill="var(--ink)"',
    "fill=${this.colour} stroke=${paint(role)}",
    'fill=${tone === "warm" ? this.warm : "none"}',
  ])("passes the paint in %s", (attribute) => {
    expect(rules(lit(`<svg ${attribute}></svg>`))).toEqual([]);
  });

  it.each([
    ["an svg in a wrapper", "<button><span><svg></svg></span></button>"],
    [
      "a drawn icon in a wrapper",
      "<button><span>${drawIcon(CHECK_ICON, a)}</span></button>",
    ],
    [
      "a drawn icon on one branch",
      '<button>${on ? drawIcon(CHECK_ICON, "a") : nothing}</button>',
    ],
    [
      "an svg two wrappers down",
      "<button><span><i><svg></svg></i></span></button>",
    ],
    [
      "an undefined branch",
      "<button>${on ? svg`<svg></svg>` : undefined}</button>",
    ],
    ["a false branch", "<button>${on ? svg`<svg></svg>` : false}</button>"],
    [
      "an empty template branch",
      "<button>${on ? svg`<svg></svg>` : html``}</button>",
    ],
    [
      "a parenthesised conditional",
      "<button>${(on ? svg`<svg></svg>` : nothing)}</button>",
    ],
    [
      "nested conditionals",
      "<button>${a ? (b ? svg`<svg></svg>` : nothing) : svg`<svg></svg>`}</button>",
    ],
  ])("flags a button that holds only %s", (_name, body) => {
    expect(rules(lit(body))).toEqual(["icon-only-button"]);
  });

  it.each([
    [
      "a value before ??",
      "<button>${this.label ?? html`<svg></svg>`}</button>",
    ],
    [
      "a value before ||",
      "<button>${this.label || html`<svg></svg>`}</button>",
    ],
    [
      "a name by labelling elements",
      "<button .ariaLabelledByElements=${[heading]}><svg></svg></button>",
    ],
    [
      "text drawn in the icon",
      '<button><svg><text>${t("a")}</text></svg></button>',
    ],
    [
      "only branches that draw nothing",
      "<button>${on ? html`` : nothing}</button>",
    ],
    [
      "a wrapper with a name",
      '<button><span aria-label=${t("a")}><svg></svg></span></button>',
    ],
  ])("passes a button with %s", (_name, body) => {
    expect(rules(lit(body))).toEqual([]);
  });

  it.each([
    'import { css } from "lit";',
    'import { html, unsafeCSS as raw } from "lit";',
    'import { unsafeHTML } from "lit/directives/unsafe-html.js";',
    'import { unsafeSVG } from "lit/directives/unsafe-svg.js";',
    'import { html, unsafeStatic } from "lit/static-html.js";',
    'import * as lit from "lit";',
    'export { css } from "@lit/reactive-element";',
    'export * from "lit/directives/unsafe-html.js";',
  ])("refuses %s in packages/map", (statement) => {
    expect(rules(`${statement}\n`)).toEqual(["lit-import"]);
  });

  it.each([
    'import { html, LitElement, nothing, svg } from "lit";',
    'import type { CSSResult } from "lit";',
    'import { literal } from "lit/static-html.js";',
    'import { css } from "./css";',
    'const lit = await import("lit");',
  ])("allows %s in packages/map", (statement) => {
    expect(rules(`${statement}\n`)).toEqual([]);
  });

  it("holds only packages/map to the Lit import rule", () => {
    expect(
      rules('import { css } from "lit";\n', "packages/web/src/a.ts"),
    ).toEqual([]);
  });

  it.each([
    ['element.setAttribute("style", value);', "inline-style"],
    ["element.style.cssText = value;", "inline-style"],
    ['element.style.setProperty("--ink", "#336699");', "colour-literal"],
    [
      'element.style.setProperty(\n  name,\n  on ? "rgb(0 0 0)" : value,\n);',
      "colour-literal",
    ],
  ])("flags %s in a script", (statement, rule) => {
    expect(rules(`${statement}\n`)).toEqual([rule]);
  });

  it("passes a computed value set through the CSSOM", () => {
    expect(
      rules('element.style.setProperty("--offset", `${offset}px`);\n'),
    ).toEqual([]);
  });

  it("does not read a Lit template's tags as JSX in a .tsx file", () => {
    const source =
      'export const a = html`<p><br><button><svg></svg></button></p>`;\nexport const B = () => <i>{t("a")}</i>;\n';
    expect(rules(source, "packages/map/src/a.tsx")).toEqual([
      "icon-only-button",
    ]);
  });
});

describe("harmony rule scoping", () => {
  const absolute = css('  position: "absolute",');

  it.each([
    "packages/map/src/chrome/MapChrome/MapChrome.css.ts",
    "packages/map/src/chrome/EndStack/EndStack.css.ts",
    "packages/map/src/chrome/Sheet/Sheet.css.ts",
    "packages/map/src/chrome/Attribution/Attribution.css.ts",
    "packages/map/src/ui/VisuallyHidden/VisuallyHidden.css.ts",
    "packages/map/src/host/MapView.css.ts",
    "packages/map/src/host/overlays/overlays.css.ts",
  ])("allows absolute positioning in %s", (file) => {
    expect(scanSource(file, absolute)).toEqual([]);
  });

  it("flags absolute positioning in an ordinary component", () => {
    expect(
      scanSource("packages/map/src/ui/Button/Button.css.ts", absolute),
    ).toHaveLength(1);
  });

  it("no longer allows absolute positioning under the removed Tooltip folder", () => {
    expect(
      scanSource("packages/map/src/ui/Tooltip/Tooltip.css.ts", absolute),
    ).toHaveLength(1);
  });

  it("allows live regions in LiveRegion and StatusMessage only", () => {
    const live = `export const x = <div aria-live="polite" role="status" />;`;
    expect(
      scanSource("packages/map/src/ui/LiveRegion/LiveRegion.tsx", live),
    ).toEqual([]);
    expect(
      scanSource("packages/map/src/ui/StatusMessage/StatusMessage.tsx", live),
    ).toEqual([]);
    expect(
      scanSource("packages/map/src/ui/VisuallyHidden/VisuallyHidden.tsx", live),
    ).not.toEqual([]);
  });

  it("allows icon sizing inside the host's Icon folder only", () => {
    const sized = `import { MagnifyingGlass } from "@phosphor-icons/react";\nexport const x = <MagnifyingGlass size={24} weight="bold" />;`;
    expect(scanSource("packages/web/src/parts/Icon/Icon.tsx", sized)).toEqual(
      [],
    );
    expect(
      scanSource("packages/map/src/ui/StatusMessage/StatusMessage.tsx", sized),
    ).not.toEqual([]);
  });

  describe("the reference host's own parts", () => {
    it.each([
      "packages/web/src/parts/VisuallyHidden/VisuallyHidden.css.ts",
      "packages/web/src/parts/SkipLink/SkipLink.css.ts",
    ])("allows absolute positioning in %s", (file) => {
      expect(scanSource(file, absolute)).toEqual([]);
    });

    it.each([
      "packages/web/src/parts/Button/Button.css.ts",
      "packages/web/src/parts/Icon/Icon.css.ts",
      "packages/web/src/product/ProductPage.css.ts",
    ])("flags absolute positioning in %s", (file) => {
      expect(scanSource(file, absolute)).toHaveLength(1);
    });

    it("allows live regions in the host's live regions only", () => {
      const live = `export const x = <div aria-live="polite" role="status" />;`;
      expect(
        scanSource("packages/web/src/parts/LiveRegions/LiveRegions.tsx", live),
      ).toEqual([]);
      expect(
        scanSource("packages/web/src/product/ProductPage.tsx", live),
      ).not.toEqual([]);
      expect(
        scanSource("packages/web/src/parts/Button/Button.tsx", live),
      ).not.toEqual([]);
    });

    it("allows icon sizing inside the host's Icon only", () => {
      const sized = `import { MagnifyingGlass } from "@phosphor-icons/react";\nexport const x = <MagnifyingGlass size={24} weight="bold" />;`;
      expect(scanSource("packages/web/src/parts/Icon/Icon.tsx", sized)).toEqual(
        [],
      );
      expect(
        scanSource("packages/web/src/parts/Button/Button.tsx", sized),
      ).not.toEqual([]);
      expect(
        scanSource("packages/web/src/app/ErrorPage.tsx", sized),
      ).not.toEqual([]);
    });

    it("names the host's live regions in the message for a stray live region", () => {
      const found = scanSource(
        "packages/web/src/product/ProductPage.tsx",
        `export const x = <p role="status" />;`,
      );
      expect(found[0].message).toContain("packages/web/src/parts/LiveRegions");
    });
  });

  it("allows adapters and the composition root to build services", () => {
    const build = `export const clip = new BrowserClipboard();`;
    expect(
      scanSource("packages/web/src/composition/createServices.ts", build),
    ).toEqual([]);
    expect(
      scanSource("packages/web/src/adapters/clipboard/x.ts", build),
    ).toEqual([]);
  });
  it("allows the MapLibre adapter package to build services, as the host's adapters may", () => {
    const build = `export const clip = new BrowserClipboard();`;
    expect(scanSource("packages/adapter-maplibre/src/x.ts", build)).toEqual([]);
    expect(scanSource("packages/map/src/host/x.ts", build)).not.toEqual([]);
  });

  it("skips the adapter package's style file, where engine selectors and raw z-index values belong, and no other", () => {
    expect(isExemptSurface("packages/adapter-maplibre/src/styles.css.ts")).toBe(
      true,
    );
    expect(isExemptSurface("packages/adapter-maplibre/src/camera.ts")).toBe(
      false,
    );
    expect(isExemptSurface("packages/web/src/adapters/mapEngine.css.ts")).toBe(
      false,
    );
  });

  it("points an engine selector found elsewhere at the adapter package's style file", () => {
    const found = scanSource(
      "packages/map/src/ui/Button/Button.css.ts",
      `import { globalStyle } from "@vanilla-extract/css";\nglobalStyle(".maplibregl-map", { margin: 0 });`,
    ).filter((v: { rule: string }) => v.rule === "engine-selector");
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain(
      "packages/adapter-maplibre/src/styles.css.ts",
    );
  });

  it("does not flag a createServices declaration or a call inside a function", () => {
    const code = `export function createServices() {\n  return {};\n}\nexport function useIt() {\n  return createServices();\n}`;
    expect(
      scanSource("packages/web/src/host/startMapPage.ts", code).filter(
        (v: { rule: string }) => v.rule === "service-singleton",
      ),
    ).toEqual([]);
  });

  it("allows 1px and 2px line widths and percentage insets", () => {
    expect(
      scanSource(CSS, css('  border: "1px solid",\n  top: "50%",')),
    ).toEqual([]);
  });

  it("ignores values inside comments", () => {
    expect(
      scanSource(CSS, css('  // color: "#fff", zIndex: 10\n  margin: 0,')),
    ).toEqual([]);
  });

  it("reads custom properties as allowed inline styles but checks their colours", () => {
    const rules = scanSource(
      TSX,
      `export const x = <div style={{ "--tint": "rgb(0 0 0)" }} />;`,
    ).map((v: { rule: string }) => v.rule);
    expect(rules).toEqual(["colour-literal"]);
  });

  it("counts an icon with a label as a named button", () => {
    const code = `export const b = <button type="button"><Icon icon={X} label="Close" /></button>;`;
    expect(scanSource(TSX, code)).toEqual([]);
  });
});

describe("allow-list", () => {
  const violation = {
    file: "packages/map/src/ui/A/A.css.ts",
    line: 2,
    rule: "z-index",
    message: "x",
  };
  const lines = ["", "  zIndex: 10,"];

  it("excuses a violation that matches rule, file and snippet", () => {
    const entry = {
      rule: "z-index",
      file: violation.file,
      contains: "zIndex: 10",
      reason: "test",
    };
    const result = applyAllowList([violation], () => lines, [entry]);
    expect(result.violations).toEqual([]);
    expect(result.unused).toEqual([]);
  });

  it("keeps a violation when the snippet differs", () => {
    const entry = {
      rule: "z-index",
      file: violation.file,
      contains: "zIndex: 99",
      reason: "test",
    };
    const result = applyAllowList([violation], () => lines, [entry]);
    expect(result.violations).toEqual([violation]);
  });

  it("reports an entry that matches nothing as unused", () => {
    const entry = {
      rule: "radius",
      file: violation.file,
      contains: "x",
      reason: "test",
    };
    const result = applyAllowList([violation], () => lines, [entry]);
    expect(result.unused).toEqual([entry]);
  });

  it("does not excuse a violation whose source line is unavailable", () => {
    const entry = {
      rule: violation.rule,
      file: violation.file,
      contains: "zIndex: 10",
      reason: "test",
    };
    const result = applyAllowList(
      [{ ...violation, line: lines.length + 1 }],
      () => lines,
      [entry],
    );
    expect(result.violations).toEqual([{ ...violation, line: 3 }]);
    expect(result.unused).toEqual([entry]);
  });
});

describe("repository scanning", () => {
  const folders: string[] = [];

  function repository(): string {
    const root = mkdtempSync(path.join(tmpdir(), "harmony-scan-"));
    folders.push(root);
    mkdirSync(path.join(root, "packages"), { recursive: true });
    mkdirSync(path.join(root, "examples"), { recursive: true });
    return root;
  }

  function put(root: string, file: string, text = ""): void {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
  }

  afterEach(() => {
    for (const folder of folders.splice(0)) {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("lists source files in packages and examples, sorted and without skipped trees", () => {
    const root = repository();
    const expected = [
      "examples/embed/public/page.html",
      "examples/embed/src/a.ts",
      "packages/map/src/mapcairn/kept.css",
      "packages/map/src/nested/a.tsx",
      "packages/map/src/z.css",
    ];
    for (const file of expected) {
      put(root, file);
    }
    put(root, "packages/map/src/not-source.js");
    for (const directory of [
      "node_modules",
      "build",
      "dist",
      "coverage",
      ".react-router",
      "test-results",
      "playwright-report",
      ".cloudflare",
      "e2e",
      "scripts",
      "project.inlang",
      "paraglide",
    ]) {
      put(root, `packages/map/${directory}/skipped.ts`);
    }
    // The plain page's copied files are skipped by path, not by a folder name.
    put(root, "examples/browser/mapcairn/skipped.css");
    put(root, "packages/map/src/mapcairn/kept.css");

    expect(listSourceFiles(root)).toEqual(expected);
  });

  it("scans only non-exempt files and applies the allow-list to their own lines", () => {
    const root = repository();
    const allowedFile = "packages/map/src/ui/A/A.css.ts";
    const keptFile = "packages/map/src/ui/B/B.css.ts";
    const source = css("  zIndex: 10,");
    put(root, allowedFile, source);
    put(root, keptFile, source);
    put(root, "packages/map/src/ui/A/A.test.ts", source);
    const allowed = {
      rule: "z-index",
      file: allowedFile,
      contains: "zIndex: 10",
      reason: "allowed in this fixture",
    };
    const stale = {
      rule: "radius",
      file: keptFile,
      contains: "borderRadius",
      reason: "stale in this fixture",
    };

    const result = scanRepo({ root, allowList: [allowed, stale] });

    expect(result.scanned).toBe(2);
    expect(result.violations).toEqual([
      expect.objectContaining({ file: keptFile, line: 4, rule: "z-index" }),
    ]);
    expect(result.unused).toEqual([stale]);
  });
});
