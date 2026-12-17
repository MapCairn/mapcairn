---

title: Theming guide
sidebar_label: Theming guide
description: Set the accent, font family and shape of the SDK's interface, check the contrast, and generate the theme stylesheet at build time, with or without a bundler.
---

# Theming guide

The SDK's interface takes one brand accent, a font family and a corner style from a stylesheet that you generate. The same function checks the colours against WCAG 2.2 AA and refuses a theme that fails, so a brand cannot make the controls unreadable. This guide covers what you can set and how stable each part is, how to check a theme in a test, and how to generate the file at build time for an app with a bundler or a page with none. [Theme the interface](../tasks/theme-the-interface.md) has the longer walk-through for an app that already draws a map.

## What you can set

| Option       | What it sets                                                                                                                                                      | Status    |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `accent`     | One brand colour. The tint, the text on it, the focus ring and the filled control and selected row backgrounds are derived, and each theme is checked on its own. | `@public` |
| `colour`     | The 14 interface colour roles, for light and dark, each used as written.                                                                                          | `@public` |
| `fontFamily` | A list of plain family names. You supply the font file; the SDK's own face, IBM Plex Sans, is the opt-in `@mapcairn/sdk/fonts.css`.                               | `@beta`   |
| `shape`      | `"square"`, `"default"` or `"round"`, which sets the corners of the pill, sheet, controls and inner shapes.                                                       | `@beta`   |

`@public` options follow the promise in [The public API](public-api.md). `fontFamily` and `shape` are unsettled, so both are `@beta`. [What `@beta` means](public-api.md#what-beta-means) says what may change in a `1.x` release. The derived accent values and the generated CSS text are not part of the promise, and the set of colour pairs that is checked may grow in a minor release. The custom property names the file writes are stable (`--mapcairn-` and the token's path) though still private: a file generated on a `1.x` release keeps applying through `1.x`.

Spacing, density, slot positions, icons, the page background, the map overlay colours and the data palette stay the SDK's. In high-contrast and forced-colours modes the SDK keeps its own values and skips your theme.

## Check the contrast

`checkThemeContrast` reports every colour pair of a theme without writing CSS, so a test of your own can fail when a brand colour changes:

```ts check
import { checkThemeContrast } from "@mapcairn/sdk";

/** The pairs of the brand theme that fall below WCAG 2.2 AA, as text. */
export function failingBrandPairs(): string[] {
  const check = checkThemeContrast({ accent: "#0b5c3a" });
  return check.findings
    .filter((finding) => !finding.passes)
    .map(
      (finding) =>
        `${finding.theme}: ${finding.foreground} on ${finding.background} is ${finding.ratio.toFixed(2)}, needs ${finding.required}`,
    );
}
```

`check.passes` is the overall result and `check.invalid` lists values the checker could not read. The check measures what `createThemeStylesheet` would write: an `accent` that fails in one theme is moved to the nearest lightness that passes before it is measured, and the stylesheet's `derived` list says which values were `given`, `moved` or `derived`. A colour you set under `colour` is never moved. The backgrounds of a filled control and a selected row (`accentFill`, `selectedRow`) are not roles you set: the stylesheet writes them from your colours, as your accent and tint in light and as a stronger fill and a deeper row in your accent's hue in dark, lists them in `derived`, and refuses a theme where no such pair reaches AA. The colours the map tools draw (selection, the route, drawn shapes, the measure ink) are fixed and do not follow your accent.

## Generate the stylesheet

`createThemeStylesheet(override, { scope })` returns the CSS, or a refusal that holds no CSS and lists the findings, so the SDK keeps its own colours. The scope is `:root`, an `#id` or a `.class`. Use `:root` to theme the whole page, or a class of your own to theme one map. The stylesheet is plain CSS, so it passes `style-src 'self'` when you serve it as a file ([Content Security Policy](content-security-policy.md)).

Run the function when you build the site, not in the visitor's browser, and generate the file again when you upgrade the SDK until `1.0.0`. From `1.0.0` a file you generated keeps applying through `1.x`, because the custom property names it writes do not change, and a role the SDK adds later keeps the SDK's own value until you generate the file again (0.5.0 added `accentFill` and `selectedRow`).

### With a bundler

Call it from a build script, write the string to a file your site serves and link the file after the SDK's own stylesheet. [Theme the interface](../tasks/theme-the-interface.md#brand-the-map) has a build function that throws on a refusal.

### With no build step

A page that loads the files of `@mapcairn/sdk/browser` ([A map on a server-rendered page](browser-route.md)) cannot call the function, so run it once in Node on the machine where you prepare the site. This script, `brand-theme.mjs`, writes the stylesheet beside the SDK's files and stops with a message when the theme is refused:

```js
import { mkdirSync, writeFileSync } from "node:fs";
import { createThemeStylesheet } from "@mapcairn/sdk/theme";

const theme = createThemeStylesheet(
  {
    accent: "#0b5c3a",
    fontFamily: '"Brand Sans", system-ui, sans-serif',
    shape: "round",
  },
  { scope: ".brand" },
);

if (!theme.ok) {
  const failing = theme.findings.filter((finding) => !finding.passes);
  console.error(
    `Theme refused: ${failing.length} colour pairs fail, ${theme.invalid.length} values cannot be used.`,
  );
  for (const failure of theme.failures) {
    console.error(failure.message);
  }
  process.exit(1);
}

mkdirSync("wwwroot/mapcairn", { recursive: true });
writeFileSync("wwwroot/mapcairn/brand.css", theme.css);
```

Save it in the folder where you installed `@mapcairn/sdk`, because Node finds the package from the script's own location, and run `node brand-theme.mjs` there. The version is then the one of the files you copy. Then put the `brand` class on the element you pass to `mountMap`, or on the `<mapcairn-map>` tag, and link the file after `browser.css`:

```html
<link rel="stylesheet" href="/mapcairn/browser.css" />
<link rel="stylesheet" href="/mapcairn/brand.css" />
<div id="map" class="brand"></div>
```

A mounted map reads its light or dark theme from its own element, so your colours follow whichever theme the map shows ([Theme a mounted map](extending.md#theme-a-mounted-map) has the rules). The font file is yours to serve with an `@font-face` from your own origin, or one your `font-src` allows. A CLI for this step and a `mountMap` option that themes at run time are not part of the SDK.

## Related

- [Theme the interface](../tasks/theme-the-interface.md) for the derived roles, what you cannot change and a strict policy.
- [Extending MapCairn](extending.md#theme-the-sdk-with-your-own-colours) for the colour roles and the rules about scope.
- [Design system governance](../design-governance.md) for what a status means and how a change to the design system is made.
