---

title: Theme the interface
sidebar_label: Theme the interface
description: Give the interface one brand accent, your own font and corners with a generated stylesheet that keeps every colour readable.
---

# Theme the interface

Give the interface from [Get started](../get-started.md) your brand with one generated stylesheet that uses [`createThemeStylesheet`](../api/theme/createThemeStylesheet.md). The stylesheet is plain CSS, so it works the same for the `<mapcairn-map>` element, which is in releases after `0.2.0`, not in `0.2.0` or any earlier release.

## Brand the map

Run this in your build or a script and write the string it returns to a file your site serves:

```ts check
import { createThemeStylesheet } from "@mapcairn/sdk";

const result = createThemeStylesheet(
  { accent: "#0b5c3a", fontFamily: '"Brand Sans", system-ui, sans-serif' },
  { scope: ":root" },
);
```

`result.css` is the stylesheet when `result.ok` is true. A build script that stops on a refusal and says why:

```ts check
import { createThemeStylesheet } from "@mapcairn/sdk";

/** The brand stylesheet, or an error that says what was refused. */
export function brandStylesheet(): string {
  const result = createThemeStylesheet(
    { accent: "#0b5c3a", fontFamily: '"Brand Sans", system-ui, sans-serif' },
    { scope: ":root" },
  );
  if (!result.ok) {
    const failing = result.findings.filter((finding) => !finding.passes);
    throw new Error(
      `Theme refused: ${failing.length} colour pairs fail WCAG 2.2 AA, ${result.invalid.length} values cannot be used. ${result.failures.map((failure) => failure.message).join(" ")}`,
    );
  }
  return result.css;
}
```

Link the file after the SDK's own stylesheets, in the page's `<head>`:

```html no-check
<link rel="stylesheet" href="/brand.css" />
```

The interface now uses your accent in both themes, and everything you leave out keeps the SDK's. `scope: ":root"` themes the whole page. A refused theme returns no CSS, so the SDK keeps its own colours, and the code above fails the build where you will see it: `result.findings` lists every pair checked (`passes: false` on those that fail) and `result.invalid` what could not be used. `invalid[].value` repeats what you passed in, so it is untrusted text: escape it before you print it into HTML. [Extending MapCairn](../guides/extending.md#theme-the-sdk-with-your-own-colours) lists the colour roles and the rules about scope.

## How one accent becomes a theme

`accent` is one brand colour, in hex, `rgb()` or `oklch()` (anything else is listed in `result.invalid` as `unparseable`), for both themes. The stylesheet derives three more roles from it: the tint behind a selected row, the text on an accent fill (white or near black, whichever reads better) and the focus ring. Each theme is checked on its own against WCAG 2.2 AA. Where your colour passes it is used as you wrote it. Where it does not, for example a dark navy on the dark theme or a bright yellow on the light one, its lightness moves to the nearest value that passes, with the hue kept and the chroma cut to what sRGB can show, so the same brand reads in both. `result.derived` lists each role, theme and value written, and whether it is `given`, `moved` or `derived`, so you can see what the SDK chose.

The accent is never refused for being too light or too dark; it is refused only when no lightness passes against the other colours you set. To pin a role, set it under `colour` as before: a role you set is used as written and is never moved, and an `accent` you set under `colour` for a theme is the accent that theme's tint, text and focus ring derive from. If it fails, the stylesheet is refused and `result.failures` names the nearest colour that passes, for example `The accentContrast #888888 in the light theme is below WCAG 2.2 AA. The nearest colour that passes is #c2c2c2.`

## More you can change

Two more keys sit beside `accent` and `colour`. `fontFamily` is a list of plain family names and generic families, and the SDK's own stack follows it: `fontFamily: '"Brand Sans", system-ui, sans-serif'`. `shape` is `"square"`, `"default"` or `"round"` and sets the corners of the pill, sheet, controls and inner shapes: `shape: "square"`. Any other value is refused and listed in `invalid`.

The SDK bundles no font. Your `fontFamily` names a face you supply: add your own `@font-face` (weights 400 and 600) and serve the file from your own origin or one your `font-src` allows. The SDK's own stack, with a metric-matched fallback, follows your list, and a font that is wider or narrower than IBM Plex Sans can shift the layout.

For two maps with different looks, make one stylesheet for each, with its own scope (`.brand-a`, `.brand-b` or `#id`), and put the class on an element around each map. The [Two themed maps](https://github.com/MapCairn/mapcairn/blob/main/examples/embed/README.md#two-themed-maps) section of the embed example shows it.

## What you can and cannot change

| What                                             | Can you?             | Why, or the way around                                                                                                                                                                                                                                                                  |
| ------------------------------------------------ | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The accent, and the other colour roles per theme | Yes                  | `accent` gives one brand colour with its tint, text and focus ring derived. The 14 roles in [Extending MapCairn](../guides/extending.md#theme-the-sdk-with-your-own-colours) stay open, each checked against WCAG 2.2 AA.                                                               |
| The font family                                  | Yes                  | `fontFamily`. You load the font file yourself (see the CSP note below).                                                                                                                                                                                                                 |
| The corners                                      | Yes                  | `shape`. Circles stay circles and the search pill stays a pill.                                                                                                                                                                                                                         |
| Two maps with different looks                    | Yes, by scope        | One stylesheet and one wrapper element for each.                                                                                                                                                                                                                                        |
| Light or dark for one map                        | Per page, by default | The rules read `data-theme` on the nearest element that has one. A theme source that writes it on `<html>`, as [Switch between light and dark](follow-the-system-theme.md) does, gives every map on the page one theme. One that writes it on each `<mapcairn-map>` gives each its own. |
| Spacing and density                              | No                   | They stay the SDK's so the layout and the collision checks hold.                                                                                                                                                                                                                        |
| Slot positions and icons                         | No                   | The element lays out the controls in slots it owns, and the icons are the SDK's own set ([DESIGN.md](https://github.com/MapCairn/mapcairn/blob/main/DESIGN.md#layout-and-slots)).                                                                                                       |
| The data palette and the map overlay colours     | No                   | Layers and overlays keep a fixed overlay colour so they read over every basemap, so they do not follow your accent. The page background is fixed too.                                                                                                                                   |
| Arbitrary CSS                                    | No                   | The custom property names are generated and private, so a stylesheet of your own cannot name them.                                                                                                                                                                                      |

In high-contrast and forced-colours modes the SDK keeps its own values and skips your theme.

## With a strict policy or your own reset

Under a strict Content Security Policy, link the stylesheet, because an inline `<style>` is blocked; a plain file passes `style-src 'self'`. A font file must be on your own origin or on one your `font-src` allows, and a font from another origin is blocked ([Content Security Policy](../guides/content-security-policy.md)).

The SDK's primitives sit in a cascade layer, so an unlayered reset of yours beats them. Declare your reset layer first, for example `@layer reset, base;`, and import the SDK's stylesheet after it ([Extending MapCairn](../guides/extending.md) says why).

## Light and dark

The theme follows the system's light or dark setting, or a choice the person makes, and with the theme source on that page it applies to the whole page. [Switch between light and dark](follow-the-system-theme.md) adds the `ThemeSource` that makes it work and the Settings choice.

## Related

- [Troubleshooting](../troubleshooting.md) covers a blank or unstyled map.
