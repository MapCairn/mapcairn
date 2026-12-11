---

title: How the reference site is built
sidebar_label: How the reference site is built
description: How the reference site renders its pages on a Cloudflare Worker with Hono and server-only JSX, what script each page ships, and how it is built and tested.
---

# How the reference site is built

The reference site, the host app in `packages/web`, has no UI framework, no router and no React. A Cloudflare Worker renders each page as a string, and the browser runs a small, plain TypeScript module on each page that needs one. The SDK's map element does the interactive work on the playground. This page is for contributors and for anyone who wants to see a host that adds nothing between the server and the element.

## What answers a request

The Worker entry (`packages/web/workers/app.ts`) wires one [Hono](https://hono.dev) app (`src/server/app.tsx`). The app answers `/health`, redirects moved pages, adds the security headers to every response, and serves each page and text file itself. Any other path gets the not-found page, a wrong method gets 405 with an `Allow` header, and an unexpected failure gets the error page in 500. The old router's `/__manifest` path is one of the unknown paths.

Two other Workers sit beside it: one serves this documentation site, and one serves the [Storybook workbench](https://storybook.mapcairn.org/) for the map element. Each serves static files with its own `_headers`, and each answers `/health` with the same body as the host, so one uptime monitor can treat all three alike. The workbench runs no code. The documentation site runs code only for its MCP endpoint, `/mcp`, and for a page's address, where it answers `Accept: text/markdown` with the page's Markdown copy ([Use the docs from your coding agent](use-the-docs-from-a-coding-agent.md)); every file is a static file. The workbench is not indexed: every response carries `X-Robots-Tag: noindex, nofollow`, and its `robots.txt` allows crawling so a crawler fetches a page and reads that header (a disallowed URL is never fetched, so its header is never seen). Like the documentation site it loads nothing from another origin except the zone's cookieless page count.

A page is a `hono/jsx` component. Each file carries the `/** @jsxImportSource hono/jsx */` pragma, so the markup is written to a string on the server, text is escaped and attributes are quoted (`src/server/escaping.test.tsx` holds what that does). `Document` (`src/server/Document.tsx`) writes the head, the theme script, the nonce on each script and the page's entry. The pages are:

| Path       | What it is                                                                                              | Script it ships                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `/`        | The product page, static markup                                                                         | None file: three fixed inline scripts (theme, old map link, copy buttons), and an entry that only imports styles |
| `/map`     | The playground: a placeholder of the chrome, replaced by one `<mapcairn-map>` when the browser draws it | `src/client/map.ts`, which loads the map element                                                                 |
| `/privacy` | The privacy policy, in each offered language                                                            | `src/client/privacy.ts`, a few lines of language                                                                 |
| errors     | The not-found and error pages                                                                           | `src/client/error.ts`, the Reload button                                                                         |

The style guide and the two-maps page exist only in development and end-to-end builds, with their own entry.

## Script and styles

Each page's one script is plain TypeScript in `src/client`, built as its own entry, so a page loads only what it uses. The build reads the client bundle and tells the Worker the hashed address of each entry, the chunks it imports and their stylesheets (`vite/pageAssets.ts`, handed over as the virtual module `virtual:mapcairn/page-assets`). `Document` links them, and the playground also preloads the chunk of the map's private elements. A build-output test fails when a page names a chunk that holds a UI framework.

Styles are vanilla-extract modules over the design tokens. The inline theme script, the map-link redirect and the copy-button script are fixed strings. Each has its SHA-256 in the Content Security Policy, and the module script of each page carries a per-request nonce, so production permits no `unsafe-inline` script or stylesheet ([Content Security Policy](content-security-policy.md)).

## Icons

The host draws icons from path data copied out of `@phosphor-icons/core`, a development dependency. `pnpm run icons:write` writes `src/icons.generated.ts` from the file names listed in `mapcairn.icons` in the host's `package.json`, and a test fails when the committed file differs from what the package draws. No icon runtime is a dependency.

## Where a page's words come from

The Worker writes the English text as the page. Another offered language travels in a `<template data-language>`, and the shared browser module (`src/host/startHostPage.ts`) shows it, sets `<html lang dir>` and the tab title. The playground follows the visitor's language through the host's message store, as described in `ARCHITECTURE.md`.

## How it is tested

- Unit tests render pages to a string and query the markup with a small helper (`src/testing/domQueries.ts`), which has no dependency. The helpers the tests share, such as the rendered privacy and product pages, are in `src/testing`, which the production TypeScript project leaves out and which only a test file may import (a dependency-cruiser rule).
- `src/inlineScriptsBuild.test.ts` renders every page from the built Worker and checks each script against the policy it was sent with and against `public/_headers`.
- `src/workerBundle.test.ts` holds the Worker's bundle under a size ceiling and checks that no map engine is in it.
- Playwright specs run the real build in Chromium and WebKit (the latter for a subset of the specs), including the accessibility tests.

To add a page, add a `hono/jsx` document under `src/server/pages`, a plain entry under `src/client` and its name in `src/server/pageAssets.ts`, and register the route in `src/server/app.tsx` and `src/server/servedPaths.ts`. [Add to the reference site](add-to-the-reference-site.md) covers basemaps, layers, providers and languages.
