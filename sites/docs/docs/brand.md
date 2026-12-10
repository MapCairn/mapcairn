---

title: Brand
sidebar_label: Brand
description: How to use the MapCairn cairn, its lockups and its tagline, with the clear space, minimum sizes and colours, and where the brand is bold and where it stays quiet.
---

# Brand

The brand is a cairn: a stack of stones that marks the way. It is used boldly where the project speaks for itself and quietly where the map does. The files are in [`docs/brand`](https://github.com/MapCairn/mapcairn/tree/main/docs/brand), and the workbench page Brand, Logo, shows each of them at every size on light, dark and busy surfaces.

## The forms

There is one primary lockup, one mark on its own and one monochrome form. The others are for the places those cannot fit.

| Form           | File                                                            | Use it for                                                                                                         |
| -------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Primary lockup | `logo-lockup-light.svg`, `logo-lockup-dark.svg`                 | The default wherever the name appears with the mark: a page header, a slide, a README.                             |
| Mark           | `logo-mark.svg`, `logo-mark-light.svg`, `logo-mark-dark.svg`    | Where the name is already on the page, or there is no room for it: an avatar, an app icon, a header beside a name. |
| Small cut      | `logo-mark-small.svg`                                           | The mark drawn under 24 px tall, such as a favicon.                                                                |
| Monochrome     | `logo-mark-one-colour.svg`, `logo-lockup-one-colour.svg`        | Print, embossing, a single-ink use, or any background where the blue does not reach 3:1.                           |
| Reversed       | `logo-mark-reversed.svg`, `logo-lockup-reversed.svg`            | The brand blue, a dark background or a photograph.                                                                 |
| Stacked lockup | `logo-lockup-stacked-light.svg`, `logo-lockup-stacked-dark.svg` | A square space where the primary lockup would be too small.                                                        |

## Clear space and minimum size

- **Clear space:** keep a margin of a quarter of the mark's height free on every side of the mark or a lockup. That is about the height of the top stone. Nothing else, text or edge, goes inside it.
- **Mark:** at least 16 px tall. Under 24 px use the small cut; from 24 px use the four stones.
- **Primary lockup:** at least 32 px tall, which is about 111 px wide.
- **Stacked lockup:** at least 64 px wide.

## Colours

The brand uses the blue of the accent and nothing else.

| Surface        | Stones                                                                   | Name             |
| -------------- | ------------------------------------------------------------------------ | ---------------- |
| Light          | `#0d70d4` (accent 600)                                                   | `#2e3438` (text) |
| Dark           | `#94c1fa`                                                                | `#c9cdcf`        |
| The brand blue | white (the reversed form)                                                | white            |
| Anything else  | one colour that reaches 3:1 against the background (the monochrome form) | the same colour  |

The mark files draw the line between stones with a halo in the surface colour, so the halo must match what the mark sits on. The lockups and the monochrome and reversed files have the joints cut out and work on any background.

## Do and do not

Do:

- Use the files as they are, and scale them as a whole.
- Pick the light or dark file for the surface, or the monochrome form when neither reaches 3:1.
- Hide the mark from screen readers when the name is beside it, and give it the accessible name "MapCairn" when it stands alone.

Do not:

- Redraw, stretch, rotate or rearrange the stones, or let them float apart.
- Recolour the stones one by one, or add a gradient, a shadow, an outline or a second colour.
- Set the name in another typeface or change the space between the mark and the name.
- Put the mark on a busy background without the monochrome or reversed form.
- Use the mark as a bullet, an icon for a tool or decoration in the map's controls.

## Bold and quiet

- **Bold:** the product page and documentation front page, the README, the workbench, link preview images and package pages, the favicon and app icons, release notes, and the loading, empty, offline and not-found pages. Use the mark large, with the lockup and the tagline.
- **Quiet:** the map and its controls are the content, so the cairn never sits in the map's chrome as decoration. The map element shows a brand only where a host passes one, as a small decorative row.

## The tagline

The tagline is "Mark the way." It is written with its full stop and in sentence case, and it is paired with the plain description of the project wherever one is needed.

- **Where it may appear:** the product page's hero, the README, the workbench introduction, the documentation site's description, link preview images and the package descriptions.
- **Where it may not:** inside the map element (its controls, panels, messages and announcements), an error that asks someone to act, the privacy and legal pages, and alternative text.

## Illustration

A larger drawing may appear at a brand moment: the product page's hero, the documentation front page, and the offline and not-found pages. Its one allowed motif beyond the mark is a cairn whose top stone points the way, from the exploration's Direction C. It is an illustration, never the logo: it is not used below 64 px, not beside the name as a lockup and not in the map element. There is no mascot.
