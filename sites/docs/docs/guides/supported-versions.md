---

title: Supported versions
sidebar_label: Supported versions
description: The browsers, Node, MapLibre and package managers the SDK supports, what is promised for every 1.x release, and which of them a test covers.
---

# Supported versions

One page for what the SDK is built and tested against, and for what stays true across 1.x releases. A version outside the tables may work, but nothing here proves it.

## What an app needs

| Part             | Supported                                                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| MapLibre GL JS   | `maplibre-gl` `^6.18.0`, a required peer of `@mapcairn/sdk` and `@mapcairn/adapter-maplibre`                               |
| Module format    | ESM only, with no CommonJS build                                                                                           |
| TypeScript       | A `moduleResolution` of `bundler`, `node16` or `nodenext`; `node10` is not supported                                       |
| Bundler          | Vite, with plain Vite and no vanilla-extract plugin; any bundler that handles a CSS import should work, none else is tried |
| Package managers | npm, pnpm (strict peers), Yarn and Bun; the consumer check installs the packed packages with each of them                  |

The SDK packages declare no Node range (`engines`), so an install never fails on the Node version. The consumer check runs on the Node the repository uses, and a server-rendered host renders on whichever Node it runs. [The promise for 1.x](#the-promise-for-1x) says which Node lines are supported.

## What the repository needs

Working on MapCairn itself needs Node `>=24` and pnpm `>=12.25.1`, the `engines` in the root `package.json`. An app that only installs the SDK needs neither.

## Browsers

The browser tests of the reference site run in these projects:

- Chromium on desktop, and on a Pixel 7 profile for a phone.
- WebKit on an iPhone 15 profile, for the specs that cover the map's start-up, the basemap, the keyboard, the sheet and the app shell.
- A right-to-left layout and an Afrikaans one, in Chromium.

Firefox is not tested by a required check and not a supported target. The consumer check draws the README's quickstart in Chromium only, and draws the browser route's example page in Firefox only where Firefox is installed.

## The promise for 1.x

This is what an app can rely on across every 1.x release. Before 1.0.0 none of it is promised: a minor release may change any of it, as [the public API](public-api.md) says.

**Node.** An app needs Node only to build with a bundler or to render the element on a server; in the browser the SDK needs none.

- Supported: Node 24 and each later even-numbered line, while Node maintains it (its active or maintenance LTS phase). Only the Node in `.node-version` is tested, and a later line is expected to work.
- A Node line is dropped only after Node itself has ended its life, in a minor release, and the release notes of the minor before it say so. An app on a line Node no longer maintains already gets no security fixes from Node, so dropping it is not a breaking change. Dropping a line that Node still maintains is, and needs a major release.

**Browsers.** Support is a rolling window, not a list of version numbers.

- Supported: the two latest major versions of Chrome and Edge (Chromium), and of Safari on macOS and iOS. Every browser on iOS uses WebKit, so it follows Safari. The browser tests run Chromium and WebKit as Playwright ships them, which is the latest of each; the earlier major version is not run on its own.
- Firefox is best effort and carries no promise. The engine's worker and the map are expected to work there, but no required check runs Firefox. It becomes a supported browser only when a Firefox project runs in the browser tests and passes.
- Moving the window forward, so that an older major version stops being supported, is not a breaking change and needs no major release. The release notes say when it moves. A browser below the window may still draw a map; what the browser route's `blob:` worker needs from older Safari is in [Content Security Policy](content-security-policy.md).

**Module format.** Every 1.x release is ESM only, with no CommonJS build and no `main` field. Adding a CommonJS build would not break an app, but removing the ES modules would, so the format does not change before 2.0.0.

**The MapLibre peer range.** A change to the `maplibre-gl` peer range follows the rule in [the public API](public-api.md) that a change which stops accepting what it accepted before is breaking.

- Raising the lower bound, even within the same MapLibre major version, stops accepting a MapLibre an app may already run, and makes its install stop with a peer conflict. It needs a major release.
- Widening the range to accept a newer MapLibre major version is a minor release, once the adapter's tests pass against it.
- Dropping support for a MapLibre major version is a major release.

## What is tested at the edges

- **No React.** The release's consumer check installs the umbrella alone, builds the README's quickstart with plain Vite and draws it in Chromium, and a test fails when an SDK package lists React in its manifest or imports it in its source.
- **The stated range and the manifests.** A test fails when the MapLibre range on this page differs from the peer ranges of the SDK packages, or when the Node and pnpm ranges differ from the root `engines`.
- **Package managers.** The consumer check installs and renders with npm (also with `--legacy-peer-deps`), strict pnpm, Yarn and Bun.

See the [README](https://github.com/MapCairn/mapcairn/blob/main/README.md) for the install line and [Embed a map](./embed-a-map.md) for a whole app.
