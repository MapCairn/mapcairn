---

title: Design system governance
sidebar_label: Design system governance
description: What status a part of the design system has, how a change to it is proposed and reviewed, how a removal is announced and the accessibility bar every component meets.
---

# Design system governance

How the design system is kept: what status a part of it has, how a change is proposed and reviewed, how a removal is announced, and the accessibility bar every component meets. [`DESIGN.md`](https://github.com/MapCairn/mapcairn/blob/main/DESIGN.md) is the source of truth for the tokens, the layout slots and the component contracts, and this page links to it rather than repeating it. Its pages are also on this site, under [Design system](generated/design.md). How the logo and the tagline are used is on [Brand](brand.md).

## Status

A part of the design system that an adopter can use has one of three statuses. They are the release tags of the SDK's API reports, so the rules of [The public API](guides/public-api.md) apply to them as they do to any export.

| Status     | Tag           | What it means                                                                                                                                                              |
| ---------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stable     | `@public`     | Covered by the compatibility rules. From `1.0.0` it only grows within `1.x`.                                                                                               |
| Beta       | `@beta`       | Shipped so it can be tried, and outside the `1.x` promise. It may change, move or go in a minor release, and the release notes name the change.                            |
| Deprecated | `@deprecated` | Still works, and the tag names its replacement. Under `0.x` it goes no sooner than the first minor release after the tag; from `1.0.0`, not before the next major version. |

What is public in the design system today: the colour roles (`accentFill`, `selectedRow` and the draw and selection map roles are `@beta` in their TSDoc, and the report tags `FillColours`), `accent` and `resolveAccent`, the token groups of `tokens` (`colour`, `shadow`, `effect`, `space`, `radius`, `type`, `size`, `focus`, `motion` and `layer`), and the contrast check (`checkThemeContrast`). The `tokenValues` namespace is `@beta`, and so are `fontFamily` and `shape` of the theme override ([Theming guide](guides/theming.md)). The report lists `tokenValues` as `@public` because API Extractor cannot tag an `export * as` namespace; each member carries `@beta` in its TSDoc, and this page is the authority for that case. The custom property names, the derived accent values and the pairs the contrast check measures are not part of the promise. Spacing, type sizes, motion and z layers are the SDK's and an adopter does not override them, and the radii change only through the `shape` preset. The components inside `<mapcairn-map>` are private, so they carry no status; the element, its attributes, its events and its handle are what an adopter depends on.

## Propose a change

1. Open an issue first. Say what an adopter or a person using the map cannot do today, and why a token or a component is the fix. A large change that crosses packages gets a plan in `docs/plans/`.
2. Keep to tokens. A new value is a token, with a light and a dark value and its contrast pairs; colours beyond the chrome's one accent come only from the documented sets (the map identity roles, the data palette and the syntax palette), and there is no other palette, no arbitrary value and no second chrome accent. A new component is built from the existing tokens and primitives.
3. Change [`DESIGN.md`](https://github.com/MapCairn/mapcairn/blob/main/DESIGN.md) in the same pull request. It is the source of truth: a rule that is not there is not a rule, and the pages here are built from it.
4. Write the failing test first, then run the checks in [`AGENTS.md`](https://github.com/MapCairn/mapcairn/blob/main/AGENTS.md) ("Definition of done"): lint (which runs the harmony scanner), typecheck, coverage and build. A change to the public API also runs `pnpm run api:update` and commits the report diff.
5. Review the interface code against `DESIGN.md` with the `review-ui` skill, and look at the running app with the `visual-check` skill at phone, tablet and desktop sizes, in both themes, over more than one basemap. The pull request description says what each found.
6. Run the browser specs that cover the change with their accessibility tests. A change to layout, the map engine or a component's colour, focus or semantics runs the full `e2e` and `a11y` sets, and the required `e2e` check runs both.

The maintainer decides what becomes public and what is breaking. A contributor proposes it in the issue and the pull request ([Who decides](guides/public-api.md#who-decides)).

## Deprecation and breaking changes

The rules are in [The public API](guides/public-api.md) and [Deprecating and removing an export](guides/public-api.md#deprecating-and-removing-an-export); this is a summary.

- Before `1.0.0`, a breaking change gives a minor release and a patch is not meant to break. The release notes list each breaking change with Before and After blocks. A removal may skip the notice period when the export is beta or documented as experimental, or when keeping it would be unsafe.
- From `1.0.0`, a breaking change gives a major release, and a `1.x` release only adds. A stable export is deprecated with a tag that names its replacement and kept until the next major version. A beta export may change without a notice period, and a stable export is never retagged beta.
- A removal is marked with a `!` after the type in the pull request title and a `BREAKING CHANGE:` footer, because the squash commit drives the version.

## The accessibility bar

Every component meets these. They are part of building it, not a later review ([`DESIGN.md`](https://github.com/MapCairn/mapcairn/blob/main/DESIGN.md#principles), [Accessibility statement](https://github.com/MapCairn/mapcairn/blob/main/.github/ACCESSIBILITY.md)).

- WCAG 2.2 AA contrast in both themes, including the focus ring, and a theme that falls below it is refused.
- Controls are at least 48 px, no target is under 44 px, and neighbours are at least 8 px apart.
- Focus is always visible, with a two-tone ring.
- Text resizes to 200 percent without losing content or function.
- Every gesture has a keyboard or single-tap equivalent, and nothing needs hover or a mouse.
- Nothing is conveyed by colour alone.
- Reduced motion, more contrast and forced colours are honoured.

## See the system

The workbench is a Storybook of the map element's interface, at [storybook.mapcairn.org](https://storybook.mapcairn.org). It draws the primitives and the map element's tools and panels in each state over fake services. Its Foundations stories draw the tokens, a docs tab on each tool and panel carries short guides (reviewing a component, the accessibility checklist and using the tokens), controls change the element's tools, language, direction and theme, keyboard stories press the keys for you, and its toolbars switch the theme, the language, the text size (up to 200 percent), the reading direction and reduced motion, and the viewport tool shows four screen sizes. It has an accessibility panel (axe). To run it yourself, `pnpm run storybook` serves it on port 4200 ([Contributing](https://github.com/MapCairn/mapcairn/blob/main/.github/CONTRIBUTING.md)). The colours, type scale and spacing of the design tokens are also drawn, in both themes with their contrast ratios, on [Design tokens, visually](design-visual.md).
