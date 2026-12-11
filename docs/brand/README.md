# Brand mark

The mark is a cairn: a stack of rough stones, each resting on the one below. It marks the way, which is what the project is for. Four uneven stones stand in a stack, the widest at the foot and the smallest on top, each set a little off the axis of the one below. The Storybook workbench page Brand, Logo, shows every file here at 16, 32, 64 and 256 px on light, dark and busy surfaces; Brand, Logo directions (history), keeps the directions explored for the mark, from `exploration/`: Direction A, a redrawn four-stone taper, is one of them, and the cairn in use was kept.

## Files

| File                                                            | What it is                                                                                                                          |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `logo-mark.svg`                                                 | The master: four stones, no tile, following the system colour scheme. Its polygons and their offsets are the stones the code draws. |
| `logo-mark-light.svg`, `logo-mark-dark.svg`                     | The master with its colours fixed, for a page whose colour an image cannot read, such as the README, where a `picture` picks one.   |
| `logo-mark-small.svg`                                           | The small cut for 16 and 32 px: the bottom three stones, heavier, with a wider halo, so the joints stay open.                       |
| `logo-lockup-light.svg`, `logo-lockup-dark.svg`                 | The primary lockup: the mark beside the name.                                                                                       |
| `logo-lockup-stacked-light.svg`, `logo-lockup-stacked-dark.svg` | The stacked lockup: the mark above the name, for a square space.                                                                    |
| `logo-mark-one-colour.svg`, `logo-lockup-one-colour.svg`        | The mark and the primary lockup in one colour, for print, embossing or a single-ink use. Recolour the fill to any one colour.       |
| `logo-mark-reversed.svg`, `logo-lockup-reversed.svg`            | The mark and the primary lockup in white, for the brand blue, a dark background or a photograph.                                    |

## How the files are drawn

- Colours: stones `#0d70d4` (accent 600) on light and `#94c1fa` on dark; the name `#2e3438` on light and `#c9cdcf` on dark. On the tile, white stones on `#0d70d4`, or `#062d59` stones on `#94c1fa` in dark mode. Each keeps at least 3:1 against the surface it is drawn for; `packages/map/stories/brand/brand.test.ts` checks it.
- The mark files draw the line between stones with a halo: a stroke in the surface colour around each stone, which must match whatever the mark sits on. The lockups and the one-colour and reversed files have the joints cut out instead, so they work on any background with no halo.
- The name in the lockups is IBM Plex Sans SemiBold drawn as outlines, so the files need no web font.
- Keep the stones uneven, flat-sided and offset, and let them touch. Smooth ellipses or a tapering swirl read as something else (soft-serve, spa stones), and a tidy symmetrical stack reads as a pagoda or a layers icon. Do not add gaps that make the stones float.

## Where the mark is used

- The reference site's header and product page (`packages/web/src/app/cairnStones.ts`), the documentation site's header (`sites/docs/src/components/BrandMark.tsx`) and the README draw the four stones. `cairnStones.test.ts` keeps the code's stones equal to `logo-mark.svg`.
- The favicons use the small cut on the app's blue tile: `packages/web/public/favicon.svg` and the PNGs and `.ico` made from it, `sites/docs/static/favicon.svg` and the Storybook favicon. The app icons of 150 px and more (Android, Apple, maskable, Windows tile) use the four stones. `packages/web/scripts/generateIcons.mjs` makes them from the masters in `packages/web/scripts/icons`; edit a master there, not the output, and check each render by eye at its real size.
- The link preview images, `og-image.png` (made by `packages/web/scripts/generateOgImage.ts`) and `og-sdk.png` (made by `packages/web/scripts/generateSdkOgImage.ts`), share one layout (`packages/web/src/product/shareCard.ts`): the favicon as the mark, and the cairn's stones on the survey sheet.
- The name in the files' `<title>`, in the link preview images and in `site.webmanifest` is MapCairn.
