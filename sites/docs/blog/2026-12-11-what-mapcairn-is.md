---

title: What MapCairn is, and what it is not
slug: what-mapcairn-is
description: An introduction to MapCairn and to the person who writes most of it, with where the SDK is today, where it is heading and why it sits on MapLibre.
authors: [maintainers]
---

Hello. I'm Timothy Brits, a software developer in Pretoria, South Africa, and I write most of MapCairn. I make open-source tools, mostly for maps, because I think software should belong to the people who use it. Away from the keyboard I like science fiction and games, and a good strategy game is one of the few things that can rival a map for hours lost.

This blog is where the project will talk to you in its own voice: release notes, the reasoning behind decisions and how-tos. I'll say "we" for the project and "I" when it's me. First, the short version of what we are building.

<!-- truncate -->

## What it is

MapCairn is a mapping SDK, a client-side library that puts a finished interface on MapLibre GL JS. The interface is one standard custom element, `<mapcairn-map>`, with search, measuring and drawing tools and a layers panel. It works in any framework, or in none.

The SDK is five npm packages: `core` (the ports and the pure logic), `theme` (design tokens), `map` (the element), `adapter-maplibre` (the MapLibre adapter) and `sdk`, the umbrella that most apps install, with `maplibre-gl` beside it. Each service the map talks to sits behind a small interface called a port, and an adapter plugs the real thing in. In a test you plug in a fake, and nothing needs a network.

The name comes from the cairn: a stack of stones that walkers add to, so the next person can find the path. The logo is a stack of four uneven stones.

## What it is not

MapCairn is not a platform and it is not a server product. None of the five packages runs a server. We want the SDK to do what a map SDK has to do and then stop, and to leave the rest to the teams building around it.

That means the heavy work can live on your own server. You serve vector tiles or GeoJSON, write a short layer definition, and the browser asks for the data when someone turns the layer on. When you need something we don't do, we would rather give you a hook, a port, an event or a short recipe than a feature. The [serving layers guide](/guides/serving-layers/) says what each kind of source costs your server, and the [extending guide](/guides/extending/) shows where your own search or routing provider plugs in.

## Where we are

The latest published release is 0.5.0, and the SDK is pre-1.0, so a minor release can break the public API. The [changelog](https://github.com/MapCairn/mapcairn/blob/main/CHANGELOG.md) names each break. You can draw the element in an app with a bundler, or on a page with no build step from files copied out of `@mapcairn/sdk/browser`. The map can be flat or a globe. If you want to see it move, the playground at mapcairn.com is built from the same packages.

## Where we are going

The roadmap points at a stable 1.0.0: a settled public API, so that after it a breaking change needs a new major version and adopters get fewer surprises. Along the way we want to stay small. After 1.0.0, the roadmap lists host-side services, so that a host with its own server can add its own search, nearby queries and short links without us growing a back end. I'm not going to put dates on any of it.

## Why MapLibre

I like MapLibre a lot. It is open source, and it began as a community fork when a popular renderer changed its licence, which is a good origin story for a project about keeping maps free. It draws vector tiles with WebGL, so a map stays sharp as you zoom. Its style specification is an open, documented format that other tools can read and write. It has a globe projection, and flat maps are Web Mercator, which stretches Greenland to roughly the size of Africa, so a globe is a kinder picture. MapLibre is the only engine MapCairn uses, which suits a project that wants to stay small.

Vector tiles have their own tidy trick. At zoom 0 the whole world fits in one tile, and every zoom after that splits each tile into four. I could talk about tile pyramids for a long time.

## Come and try it

The [get started guide](/) builds a small Vite app from three files:

```bash
npm install @mapcairn/sdk maplibre-gl
```

The code is on [GitHub](https://github.com/MapCairn/mapcairn). If something in the docs trips you up, or you want a hook that isn't there, open an issue and tell us.
