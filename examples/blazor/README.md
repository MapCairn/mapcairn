# `@mapcairn/example-blazor`

A Blazor Web App on .NET 10 that draws a map with the `<mapcairn-map>` element, from the files of `@mapcairn/sdk/browser`. It is what [Use the map from Blazor](https://docs.mapcairn.com/guides/blazor/) takes its code from, and `check.mjs` drives it in a browser. No NuGet package is involved: the app serves the SDK's files as static files, as any ASP.NET page would.

**Versions tried.** .NET SDK 10.0.405 with the 10.0.16 runtime, target `net10.0`, which is the long-term-support release and the one `global.json` pins. The guide lists what else was tried (a newer release as an extra) and what was not. Chromium is the browser it was driven in.

```bash
pnpm install
pnpm --filter @mapcairn/example-blazor run files
dotnet run --project MapCairnBlazor
```

`files` builds the SDK, then `copyFiles.mjs` copies `browser.css`, `browser.js`, every `browser-*.js` and every language pack out of the installed `@mapcairn/sdk` into `MapCairnBlazor/wwwroot/mapcairn`, which is git-ignored. Run it before `dotnet build` or `dotnet publish`: ASP.NET lists the static files it finds at build time.

| Page                                            | Route      | Shows                                                                                            |
| ----------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------ |
| `MapCairnBlazor/Components/Pages/Home.razor`    | `/`        | Static server rendering: an empty element with attributes, drawn by the browser                  |
| `MapCairnBlazor/Components/Pages/Options.razor` | `/options` | An object as a Razor attribute (text) and JSON set as a property by `static-options.js`          |
| `MapCairnBlazor.Client/Pages/ServerPage.razor`  | `/server`  | Interactive Server: events, an `ElementReference` and a module reach C#                          |
| `MapCairnBlazor.Client/Pages/WasmPage.razor`    | `/wasm`    | The same component on Interactive WebAssembly                                                    |
| `MapCairnBlazor.Client/Pages/AutoPage.razor`    | `/auto`    | The same component on Auto, which starts on the server and moves to WebAssembly on a later visit |

`MapCairnBlazor.Client/MapView.razor` is the one component all three interactive pages use. `MapCairnBlazor/wwwroot/MapCairnBlazor.lib.module.js` is the JavaScript initializer that registers the element's events with Blazor, and `mapcairn-interop.js` is the module a component calls through an `ElementReference`.

## Drive it in a browser

`check.mjs` publishes nothing: build and start the app first, then give it the address. It uses the Playwright Chromium this repository installs (`pnpm --filter @mapcairn/web run playwright:install`) and answers every request to another origin itself, so it needs no network.

```bash
dotnet publish MapCairnBlazor/MapCairnBlazor.csproj -c Release -o dist
dotnet dist/MapCairnBlazor.dll --urls http://127.0.0.1:5871
node check.mjs http://127.0.0.1:5871
```

Run it against a published build. A published build is what the guide's results are from, and it lists the fingerprinted names that the check expects.

The example is not part of `pnpm run build`, `pnpm run typecheck` or CI, because they have no .NET SDK. The pnpm workspace holds it only for the `@mapcairn/sdk` link that `copyFiles.mjs` reads.
