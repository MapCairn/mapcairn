---

title: Switch between light and dark
sidebar_label: Switch between light and dark
description: Follow the system's light or dark setting and let people choose between light, dark and system, with the basemap changing alongside.
---

# Switch between light and dark

Make the interface from [Get started](../get-started.md) follow the system's light or dark setting, and let people choose between light, dark and system.

The code uses the [`ThemeSource`](../api/core/ThemeSource.md) port. The theme is per page: to change the colours, see [Theme the interface](theme-the-interface.md).

## Follow the system and let people choose

The SDK's stylesheet reads `data-theme` on `<html>` (`light` or `dark`) and follows the system's colour scheme when the attribute is absent. A `ThemeSource` writes the attribute when the person's choice or the system changes. The one in `createBrowserServices` does this, so the app from Get started follows the system already, and its `settings` tool is where people choose between System, Light and Dark. There is nothing to add.

The map follows the system until a person chooses. The Settings button opens a panel with Theme and System, Light and Dark choices. The interface changes with the choice, and so does the basemap: with no `basemap` attribute the element shows Bright in the light theme and Fiord in the dark theme, so the map and the interface change together, until a person picks a basemap of their own. The choice is kept between visits.

## Use a theme source of your own

A page that already has a theme switch, or that keeps the theme somewhere else, passes a `ThemeSource` of its own as `theme`. This one follows the system with `matchMedia`, as the SDK's does: change what `getSystemTheme` and `subscribe` read. Create `src/theme.ts`:

```ts check
/// <reference types="vite/client" />
import {
  defineMapCairnElement,
  type MapCairnMapElement,
  type ResolvedTheme,
  THEME_ATTRIBUTE,
  type ThemeSource,
} from "@mapcairn/sdk";
import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";
import { createBrowserServices } from "@mapcairn/sdk/browser-services";

const DARK = "(prefers-color-scheme: dark)";

class PageThemeSource implements ThemeSource {
  getSystemTheme(): ResolvedTheme {
    return window.matchMedia(DARK).matches ? "dark" : "light";
  }

  subscribe(listener: (theme: ResolvedTheme) => void): () => void {
    const query = window.matchMedia(DARK);
    const onChange = () => listener(this.getSystemTheme());
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }

  apply(theme: ResolvedTheme): void {
    document.documentElement.setAttribute(THEME_ATTRIBUTE, theme);
  }
}

const createMapAdapter = () =>
  createMapLibreMapAdapter({
    loadWorkerUrl: async () => {
      const worker = await import(
        "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"
      );
      return worker.default;
    },
  });

export function createMap(): MapCairnMapElement {
  defineMapCairnElement();
  const map = document.createElement("mapcairn-map") as MapCairnMapElement;
  map.setAttribute("latitude", "-33.92");
  map.setAttribute("longitude", "18.42");
  map.setAttribute("zoom", "11");
  map.setAttribute("tools", "settings");
  map.services = createBrowserServices({
    theme: new PageThemeSource(),
    createMapAdapter,
  });
  return map;
}
```

In `src/main.ts`, delete `createMapAdapter` and `createMap` and the imports only they used, then add this import. The rest of the file stays as it is in Get started:

```ts no-check
import { createMap } from "./theme";
```

## Choose the theme from your page

The `theme` attribute takes `light`, `dark` or `system`, and changes a map that is showing, so a button of your own does it with `map.setAttribute("theme", "dark")`. The attribute is the page's choice and replaces what the settings had saved, every time it changes and every time the map is drawn again. A person's choice in Settings then lasts until the next redraw. Leave the attribute out to let the settings decide. Removing it from a map that is showing returns the map to `system`, on both definitions of the element. A value that is not one of the three is a `mapcairn-error`.

## On a server

The element draws in the browser only, so build the services there. A host that renders on the server sets `data-theme` from a small script in the head before the first paint to avoid a flash ([Content Security Policy](../guides/content-security-policy.md) says how to allow it).

## Related

- [Theme the interface](theme-the-interface.md) gives the interface your own colours, font and corners.
- [Translate the SDK](../guides/translate-the-sdk.md) is the other setting people choose.
