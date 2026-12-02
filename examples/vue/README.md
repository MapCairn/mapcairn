# `@mapcairn/example-vue`

A one-page Vue app that draws a map with the `<mapcairn-map>` element from `@mapcairn/sdk`. It lists the umbrella and Vue's own packages, and nothing else from the SDK.

```bash
npm run dev -w @mapcairn/example-vue
```

What it shows, and what the `consumer:frameworks` check proves from the packed packages (`npm run consumer:frameworks`, a step of the `SDK packages` job in CI):

- `main.ts` imports `@mapcairn/sdk/browser/element` and the stylesheet before `createApp(...).mount()`. An element that is not defined yet takes an object bound to it as text.
- `vite.config.ts` tells the Vue plugin that `mapcairn-map` is a custom element (`isCustomElement`), so Vue does not look for a component of that name.
- `App.vue` binds `zoom` to the element's attribute, and `basemaps`, `layers` and `services` as properties, with the objects made once so the element does not redraw. It listens for `mapcairn-view-change` and calls `setLayerEnabled` through a template ref.
- The map's one basemap has its style at `/style.json` on the page's own origin. The check answers that URL and refuses every other origin; to use the app for real, point `styleUrl` in `src/mapData.ts` at your own style.

`npm run typecheck` checks the `.ts` files. It does not check the script of `App.vue`, because `vue-tsc` does not run on the TypeScript version the repository uses.

## The page contract

The check drives every framework example with one script (`scripts/release/frameworkRun.mjs`), so each follows the same page:

- a `<mapcairn-map>` with `tools="map-options"`, and its `basemaps`, `layers` and `services` bound as properties;
- a button named "Zoom to 5" that changes state bound to the element's `zoom`;
- an element with `data-testid="reported-zoom"` that shows the zoom the framework's listener for `mapcairn-view-change` received;
- a button named "Turn on the cairns layer" that calls `setLayerEnabled("example-cairns", true)`.
