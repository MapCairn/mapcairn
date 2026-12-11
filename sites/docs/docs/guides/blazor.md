---

title: Use the map from Blazor
sidebar_label: Blazor
description: Draw a map with the mapcairn-map element in a Blazor Web App on .NET 10, in static server rendering and in the Server, WebAssembly and Auto render modes, with what works, what needs a setting and what was not tried.
---

# Use the map from Blazor

`<mapcairn-map>` is a standard custom element, so a Blazor app uses it as it uses any element: it serves the files of `@mapcairn/sdk/browser` as static files, writes the tag, and talks to the element through attributes, JavaScript interop and events. There is no NuGet package and no wrapper component. This page says what was tried in a real project, what worked, what needed a setting, and what was not tried.

The project is [`examples/blazor`](https://github.com/MapCairn/mapcairn/tree/main/examples/blazor), a Blazor Web App made from the `blazor` template with interactivity on Auto and a global location off. The code on this page is copied from it, and a documentation test fails when a block stops matching its file. `check.mjs` in the example drives the published app in Chromium and runs each case below.

## What was tried

**.NET.** SDK 10.0.405 with the 10.0.16 runtime, target `net10.0`, from a `global.json` that pins the SDK. .NET 10 is the long-term-support release and the supported target of this page. A newer release is tried as an extra and reported as one; the next long-term-support release is added when it ships.

**An extra.** SDK 11.0.101 with the 11.0.0 runtime, target `net11.0`, a scaffold made by that SDK with the example's pages and component copied over it. Every case passed except one: Auto did not move from the server to WebAssembly by enhanced navigation within the check's thirty tries. A full page load after the runtime had downloaded did start in WebAssembly. The cause was not looked into, and it concerns Blazor, not the element.

**Browser.** Chromium 159 from Playwright, on macOS, with the app served by Kestrel from a published build (`dotnet publish`). The same cases also passed from source with `dotnet run` in the Development environment. Firefox, Safari and a real device were not tried.

**Not tried.** IIS and the ASP.NET Core Module, Windows, a Blazor WebAssembly standalone app (the template with no server), Blazor Hybrid (a WebView in MAUI), a Content Security Policy on the app, and a version of the SDK other than the one the example installs.

No workflow builds or drives the example. A job would need a .NET 10 SDK, a NuGet restore from the network, a published app, a started server and a browser, and the Auto case waits for the WebAssembly runtime to download. That is a lot of moving parts to keep green for a check of the element, which CI already covers on a plain page and in a React app. `check.mjs` repeats this page's results by hand.

## Outcomes

| Case                                                      | Outcome                                                                                            |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Static server rendering                                   | Works                                                                                              |
| Interactive Server                                        | Works                                                                                              |
| Interactive WebAssembly                                   | Works                                                                                              |
| Auto, which starts on the server and moves to WebAssembly | Works                                                                                              |
| Fingerprinted static files, with the lazily loaded files  | Works, with `<ImportMap />` in the page so every file is fingerprinted                             |
| Enhanced navigation, away from a map and back             | Works                                                                                              |
| Events reaching C#                                        | Works with a JavaScript initializer and `@attributes`. `@onmapcairn-click` in markup does not work |
| A rich option (an object) set from a Razor attribute      | Does not work: the attribute is text                                                               |
| A rich option set through JavaScript interop              | Works                                                                                              |
| A rich option on a static page                            | Works with a module that also listens for `enhancedload`                                           |

The sections below give the detail for each case.

## Serve the files

The element and the files it loads come from `@mapcairn/sdk/browser`. Install the SDK with npm or pnpm on the machine that builds, and copy the files into the web project's `wwwroot` before the build:

```js no-check source="examples/blazor/copyFiles.mjs"
const from = path.dirname(
  createRequire(import.meta.url).resolve("@mapcairn/sdk/browser"),
);
const to = path.join(
  import.meta.dirname,
  "MapCairnBlazor",
  "wwwroot",
  "mapcairn",
);
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const file of readdirSync(from)) {
  if (
    /^browser(?:-[\w-]+)?\.js$|^browser\.css$|^languages-[\w-]+\.js$/.test(file)
  ) {
    cpSync(path.join(from, file), path.join(to, file));
  }
}
```

Run it before `dotnet build` or `dotnet publish`. ASP.NET Core lists the static files it finds when it builds, so a file copied afterwards is missing from the output and has no fingerprint. [A map on a server-rendered page](browser-route.md#get-the-files) says why every file is copied and not only the two the page names.

Link the stylesheet and the element's script from `App.razor`, through `Assets`, and give the element a height:

```razor no-check source="examples/blazor/MapCairnBlazor/Components/App.razor"
    <ResourcePreloader />
    <ImportMap />
    <title>MapCairn in Blazor</title>
    <link rel="stylesheet" href="@Assets["mapcairn/browser.css"]" />
    <link rel="stylesheet" href="@Assets["app.css"]" />
    <script type="module" src="@Assets["mapcairn/browser-element.js"]"></script>
    <script type="module" src="@Assets["static-options.js"]"></script>
```

```css no-check source="examples/blazor/MapCairnBlazor/wwwroot/app.css"
/* The element needs a height in CSS, or nothing shows. */
mapcairn-map {
  height: 24rem;
}
```

## Static server rendering

A page that is not interactive writes the element with its attributes, and the browser draws the map:

```razor no-check source="examples/blazor/MapCairnBlazor/Components/Pages/Home.razor"
<mapcairn-map label="Static map" latitude="-33.92" longitude="18.42" zoom="11" tools="draw settings"></mapcairn-map>
```

**Works.** The server sends an empty element: the example sends no skeleton of the controls. The SDK's one, `chromeSkeletonHtml` in `@mapcairn/map`, is a JavaScript function a server calls, and an ASP.NET Core app has no JavaScript renderer, so a skeleton from .NET was not tried. Give the element its height in CSS so the page does not jump when the map draws. No Blazor circuit and no WebAssembly runtime is involved. The attributes are text, which is all `label`, `latitude`, `longitude`, `zoom`, `bearing`, `basemap`, `theme`, `language` and `tools` need.

## Options

Razor writes an attribute, and an attribute is text. An object given as an attribute reaches the element as the object's `ToString()` text (for the example's record, `AboutOptions { Heading = About this map, ... }`), not as a property, so the element never sees it. **Does not work.** Do not write `about="@_about"`.

An option that is an object or an array (`about`, `notes`, `basemaps`, `layers`, `languages`, `creditsLink`, `engineNotice`) is a property, and a property needs JavaScript. Two forms work, one for each kind of page.

**On an interactive component**, take an `ElementReference` and call a small module with it, once the component has rendered:

```js no-check source="examples/blazor/MapCairnBlazor/wwwroot/mapcairn-interop.js"
/** Sets properties on the element once it is defined, so an object is never taken as text. */
export async function setOptions(element, options) {
  await customElements.whenDefined("mapcairn-map");
  Object.assign(element, options);
}
```

```razor no-check source="examples/blazor/MapCairnBlazor.Client/MapView.razor"
        _module = await JS.InvokeAsync<IJSObjectReference>("import", "./mapcairn-interop.js");
        await _module.InvokeVoidAsync("setOptions", _map, new
        {
            about = new
            {
                heading = "About this map",
                text = "Options set through an element reference.",
                link = new { href = "https://docs.mapcairn.org/", label = "MapCairn documentation" },
            },
        });
```

**Works**, in all three interactive modes. The module is imported as `./mapcairn-interop.js`, and ASP.NET Core's import map sends that name to the fingerprinted file. The call waits for `customElements.whenDefined`, because an element that is not defined yet takes an object as text. Use camel case for the members of the object: the JavaScript interop serialiser does by default, and the element reads `heading`, not `Heading`. Each property you set draws the map again, so set them together, in one call.

**On a static page**, there is no component to call from. Write the options as JSON in a `data-options` attribute and let a module set them:

```razor no-check source="examples/blazor/MapCairnBlazor/Components/Pages/Options.razor"
<mapcairn-map label="JSON property" tools="settings" data-options="@_json"></mapcairn-map>
```

```js no-check source="examples/blazor/MapCairnBlazor/wwwroot/static-options.js"
const SELECTOR = "mapcairn-map[data-options]";

async function applyOptions() {
  await customElements.whenDefined("mapcairn-map");
  for (const element of document.querySelectorAll(SELECTOR)) {
    const json = element.dataset.options;
    if (element.dataset.applied === json) {
      continue;
    }
    Object.assign(element, JSON.parse(json));
    element.dataset.applied = json;
  }
}

void applyOptions();
window.Blazor?.addEventListener("enhancedload", () => void applyOptions());
```

**Works.** The last line is needed: an enhanced navigation does not run a module script a second time, so without it the second visit to the page draws a map that has none of the options. That was observed by removing the line. Options that hold functions, such as `services` for a search provider, cannot be sent from C# at all, because JSON has no functions: write those in JavaScript, in the module.

## Events

The element sends `mapcairn-view-change`, `mapcairn-click`, `mapcairn-feature-tap`, `mapcairn-error` and `mapcairn-notice-action` with `bubbles: true` and `composed: true`, which is what Blazor needs for a handler to hear them. Blazor passes an event to C# only for an event type it knows, so a JavaScript initializer registers each. Blazor calls a module named after the assembly, `MapCairnBlazor.lib.module.js`, once at start:

```js no-check source="examples/blazor/MapCairnBlazor/wwwroot/MapCairnBlazor.lib.module.js"
export function afterWebStarted(blazor) {
  blazor.registerCustomEventType("mapcairn-view-change", {
    createEventArgs: (event) => ({
      lat: event.detail.center.lat,
      lng: event.detail.center.lng,
      zoom: event.detail.zoom,
    }),
  });
```

`createEventArgs` returns plain data for a C# class. Do not return `event.detail` as it is: the detail of `mapcairn-error` holds an `Error`, which does not serialise, so copy the members you need. The event is registered under its own name, hyphens included. The C# class that receives it:

```cs no-check source="examples/blazor/MapCairnBlazor.Client/MapEvents.cs"
/// <summary>A click or tap on the map. Filled from the element's <c>mapcairn-click</c> detail.</summary>
public class MapClickEventArgs : EventArgs
{
    public double Lat { get; set; }
    public double Lng { get; set; }
}
```

The documented way to use a custom event in markup, an `[EventHandler("onmapcairnclick", typeof(MapClickEventArgs))]` class and `@onmapcairnclick="OnClick"` on the tag, did not work in this project, with the name written with or without hyphens: the Razor compiler of the .NET 10 SDK wrote the `@on...` attribute out as plain text, in the server project and in the client project (the same `[EventHandler]` form with the documentation's own example name, `oncustompaste`, did the same), and the handler never ran. A class library for the `[EventHandler]` class was not tried. What works is the attribute `onmapcairn-click` given as an `EventCallback` through `@attributes`, with no `[EventHandler]` class:

```razor no-check source="examples/blazor/MapCairnBlazor.Client/MapView.razor"
    private Dictionary<string, object> _events = [];

    protected override void OnInitialized()
    {
        _events = new()
        {
            ["onmapcairn-view-change"] = EventCallback.Factory.Create<MapViewChangeEventArgs>(this, OnViewChange),
            ["onmapcairn-click"] = EventCallback.Factory.Create<MapClickEventArgs>(this, OnClick),
            ["onmapcairn-error"] = EventCallback.Factory.Create<MapErrorEventArgs>(this, OnError),
        };
    }
```

```razor no-check source="examples/blazor/MapCairnBlazor.Client/MapView.razor"
<mapcairn-map @ref="_map" label="@Label" latitude="-33.92" longitude="18.42" zoom="11" tools="draw settings"
              @attributes="_events"></mapcairn-map>
```

**Works** in Interactive Server, WebAssembly and Auto, for a click, for a move (`mapcairn-view-change`) and for an error. An event reaches C# only where there is a circuit or a runtime: on a statically rendered page nothing in C# listens, so use the element's own `addEventListener` in a module there.

Format the numbers with `CultureInfo.InvariantCulture` when you show them: an interactive Server component formats with the server's culture, so a machine set to a language with a decimal comma writes `-33,90`.

## Calling the handle

The element's methods are on the element, so a module can call them with the same `ElementReference`:

```js no-check source="examples/blazor/MapCairnBlazor/wwwroot/mapcairn-interop.js"
/** Calls the element's own method, which draws nothing until the map is. */
export function showResult(element, lat, lng) {
  element.showResult({ centre: { lat, lng } });
}
```

**Works.** `showResult` moved the map and the view event came back to C#, in all three interactive modes, and `chooseBasemap` with an id the map does not offer came back as a `mapcairn-error`. `setLayerEnabled` and `showMeasurement` take plain data, so the same form fits them, but were not run. `toImage` was not tried: it returns a `Blob`, and returning one to C# needs its own conversion in the module.

## Enhanced navigation

Blazor patches the page between two statically rendered pages instead of loading the new one, so an element can be disconnected and connected again, or replaced. In the example the link between the two pages goes there and back twelve times in one page that was never reloaded. After the last visit the page holds one canvas, the map has drawn, the browser has logged no warning about too many WebGL contexts and no error, and the element was defined once.

**Works**, with nothing to set. You need Blazor's `enhancedload` event only to run your own script again after a navigation, as `static-options.js` does. `enhancednavigationend` was not needed.

## Render modes

- **Static server rendering.** Works.
- **Interactive Server.** Works. The component runs on the server, and the browser draws the map. The page is rendered on the server first, so the first HTML holds the empty element; the check found one drawn map once the component was interactive.
- **Interactive WebAssembly.** Works. The same component, in the client project, with no change.
- **Auto.** Works. The first visit runs on the server circuit while the runtime downloads; after that, a visit through a link runs in the browser. The same `MapView` component handled both, and a visit after the move drew a map and heard its events. `RendererInfo.Name` says which mode a component runs in.
- **A change of mode by enhanced navigation.** Works: from an Interactive Server page to an Interactive WebAssembly page, the map drew again and C# heard it.

## Fingerprinted static files

ASP.NET Core fingerprints static files, writes the new name into the links `@Assets[...]` makes, and writes an import map with `<ImportMap />` that sends each JavaScript file's plain name to its fingerprinted one. The element loads part of its interface as a separate file when it first draws, by a relative import in a file that was itself loaded under a fingerprinted name.

**Works.** In a published build the element's entry script and its stylesheet are requested by their fingerprinted names, and each file that the element loads afterwards (`browser-shared-…`, `browser-elements-…`, `browser-engine-…` and `browser-worker-…`) is requested once, under its fingerprinted name, and answered 200 as `text/javascript`. The import map has an entry for every JavaScript file in the folder, so the relative import of a plain name reaches the fingerprinted file, and the element was defined once.

Without `<ImportMap />` the map still draws, because the plain names are also served. Then those files go out unfingerprinted, with no year-long cache lifetime. Chromium requests a module script a second time when the import map holds a hash for it (the entry scripts appear twice in the network log), but runs it once.

No setting was needed. The risk the issue named, a lazily loaded file that no longer resolves, did not occur in this version of .NET, so the SDK needs no change for it.

## Hosting behind ASP.NET Core

The files came from Kestrel with `text/javascript` for `.js` and `text/css` for `.css`, and compressed with Brotli. [Serving the SDK from IIS](serving-from-iis.md) lists the media types a plain IIS site needs. Behind the ASP.NET Core Module every request is forwarded to the app, so those settings do not apply, which this run did not try.

## Next

- [A map on a server-rendered page](browser-route.md) is the guide for the files, the options and the policy this page builds on.
- [Serving the SDK from IIS](serving-from-iis.md) covers IIS, media types and caching for a Razor page.
- [Content Security Policy](content-security-policy.md) lists what the browser route needs. The example sets no policy of its own, and Blazor's own scripts and its circuit need their own allowances.
