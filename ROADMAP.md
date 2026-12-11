# Roadmap

_Last reviewed: 2026-12-11. Reviewed every year, and sooner when a decision below changes._

This is what MapCairn intends to do over the next twelve months, and what it will not do. Everything under "Priorities" and "Intentions" is a plan or an idea, not a promise and not a delivery date, and nothing in it is built unless the text says so. The project has one volunteer maintainer (see [`GOVERNANCE.md`](.github/GOVERNANCE.md)), so the order can change and some items may not happen. The [open issues](https://github.com/MapCairn/mapcairn/issues) are the detailed plan and hold the current state of each item, and [`docs/plans/`](docs/plans/README.md) holds the written plans for large changes.

## Direction

MapCairn is a mapping SDK that renders with MapLibre in the browser and takes data that a host's own server has prepared. It does only what a host cannot build around it, so it offers hooks and ports instead of features. The server contract is a small reserved shape, not a product, and any server code in this repository is recipes only.

- **The contract.** The contract is planned, not built. 1.0.0 settles the client API and the request and error shapes the contract will use. The written contract page follows 1.0.0 as an addition that breaks nothing. It builds on OGC API where that fits, and anything beyond the page is planned only if an adopter asks.
- **The reference site.** The reference site is one client-side implementation of the SDK, kept client-side by choice: no accounts, no tracking and no proxying. Its [non-goals](#non-goals) describe that site only, not what the SDK offers a host. It stays small and public, and it does not adopt a capability just because the SDK offers it.
- **Delivery.** The SDK is delivered on npm only. A .NET team uses the npm packages.

Everything on this roadmap works towards the 1.0.0 release of the SDK packages, and work that 1.0.0 does not need is ranked after it. The packages are on npm at `0.x`, where a minor release may break the public API ([what counts as the public API](https://docs.mapcairn.com/guides/public-api/)). After 1.0.0 a breaking change needs a new major version. 1.0.0 needs:

- **A stable public API.** The ways of using the SDK without its interface or without a build step, the selection port and the theming hook are settled, each export is stabilised or tagged `@beta` on purpose ([#1444](https://github.com/MapCairn/mapcairn/issues/1444)), the rules for changing the API in 1.x are written down, and every member of the API catalogue has a description.
- **Documentation.** A generated API reference, a getting-started page for each way to use the SDK, and a review of every README as an adopter would read it.
- **Accessibility.** Announcements confirmed with a screen reader, the custom element checked with the main front-end frameworks, and the mobile navigation menu fixed.
- **Privacy and terms.** The credit wording on the reference site matches each provider's terms, and the privacy position in [`PRIVACY.md`](PRIVACY.md) does not change.
- **Assurance.** The packed packages checked as a consumer would use them, including an upgrade from the last published release, and the OpenSSF Best Practices silver badge.

## Priorities

The order the work is done in, as GitHub milestones. A milestone is an outcome a person can name and a release note could carry. Smaller work stays in [GitHub Issues](https://github.com/MapCairn/mapcairn/issues), grouped by milestone. A position is a plan, not a promise. The documentation site shows these lists at `/roadmap/` on the documentation site, with the issue counts of each milestone.

Each item gives its track, milestone, outcome and, where one exists, the tracker issue. **SDK** is what a team needs to build an application on MapCairn; **Site** is what visitors to the reference site see. Now holds at most three milestones and Next at most six; Later has no cap. Now and Next hold what 1.0.0 needs, in the order that lets the public API settle first, and Later holds what waits until after it. [What the SDK has and lacks](https://docs.mapcairn.com/guides/capability-matrix/) is in the capability matrix.

A milestone leaves this list in the pull request that closes its last issue. A new issue takes a milestone when one fits; a new milestone is proposed ranked last in its section until the maintainer moves it. `pnpm run roadmap:check`, part of `pnpm run lint`, fails on a missing or duplicate milestone or issue, on a missing section and on too many items in Now or Next, and warns about a closed one: remove it, and update "Last reviewed".

### Now

1. **SDK, [1.0.0](https://github.com/MapCairn/mapcairn/milestone/16).** The release that lands every breaking change, so that after it only 1.x updates ship. It settles selection ([#49](https://github.com/MapCairn/mapcairn/issues/49), [#969](https://github.com/MapCairn/mapcairn/issues/969)), the theming hook ([#220](https://github.com/MapCairn/mapcairn/issues/220)), English as the only supported language with the translation mechanism kept ([#1608](https://github.com/MapCairn/mapcairn/issues/1608)), the element and bar API ([#1368](https://github.com/MapCairn/mapcairn/issues/1368)), attributions ([#1300](https://github.com/MapCairn/mapcairn/issues/1300)), message keys ([#1387](https://github.com/MapCairn/mapcairn/issues/1387)), and the `@beta` audit ([#1444](https://github.com/MapCairn/mapcairn/issues/1444)), plus the port shapes for filters, order and opacity ([#62](https://github.com/MapCairn/mapcairn/issues/62), [#176](https://github.com/MapCairn/mapcairn/issues/176)), login ([#45](https://github.com/MapCairn/mapcairn/issues/45)) and image export ([#48](https://github.com/MapCairn/mapcairn/issues/48)).
2. **SDK, [Embeddable SDK](https://github.com/MapCairn/mapcairn/milestone/6).** A team can embed the map in its own application without copying the reference host. The `<mapcairn-map>` element, `@mapcairn/sdk/browser` with `mountMap`, and the headless `core` and MapLibre adapter packages are built and checked from the packed packages by the consumer check. What is open is the documentation site served at `docs.mapcairn.com` ([#199](https://github.com/MapCairn/mapcairn/issues/199), [plan 0017](docs/plans/0017-documentation-site.md)), the design pass on the product page ([#642](https://github.com/MapCairn/mapcairn/issues/642)) and a review of the host site and every README as an adopter ([#624](https://github.com/MapCairn/mapcairn/issues/624)).

### Next

1. **SDK, [API reference and assurance](https://github.com/MapCairn/mapcairn/milestone/8).** The SDK packages are on npm with provenance. The API reference is generated from the packages on the documentation site, with every member described. What is left towards 1.0.0 is the OpenSSF Best Practices silver badge ([#4](https://github.com/MapCairn/mapcairn/issues/4)).
2. **Site, [Selection](https://github.com/MapCairn/mapcairn/milestone/5).** Visitors can select several features on the map and work with the selection. The public port and store a host uses are settled under 1.0.0.
3. **SDK, [Maintenance](https://github.com/MapCairn/mapcairn/milestone/14) ([#146](https://github.com/MapCairn/mapcairn/issues/146)).** The checks 1.0.0 relies on pass: announcements are confirmed with a screen reader and every member of the public API has a description. The rest of the milestone is upkeep that is not ranked here.
4. **SDK, [Lit interface](https://github.com/MapCairn/mapcairn/milestone/15).** The map interface is Lit web components, shipped in 0.3.0 of the SDK packages, so a team gets one public `<mapcairn-map>` element and the SDK packages do not depend on React. The open issues are follow-up work: retest findings after the interface redesign ([#1433](https://github.com/MapCairn/mapcairn/issues/1433)) and the checks and text that still assume React ([#1217](https://github.com/MapCairn/mapcairn/issues/1217)).

### Later

These wait until after 1.0.0 and are ranked in the order they are meant to be done. Each is meant to be added without a breaking change to the stable API.

- **Site, [Layer controls](https://github.com/MapCairn/mapcairn/milestone/9).** Visitors can order, filter, cluster and explore layers and their features.
- **SDK, [Large data](https://github.com/MapCairn/mapcairn/milestone/10).** The map stays fast on very large layers, with tile archives and measured tile budgets.
- **SDK, [Drawing, styling and geometry](https://github.com/MapCairn/mapcairn/milestone/3).** Draw and edit tools, area and line styling, new layer kinds and geometry helpers.
- **Site, [Output and printing](https://github.com/MapCairn/mapcairn/milestone/11).** Visitors can export the map as an image and print it.
- **SDK, [Host-side services](https://github.com/MapCairn/mapcairn/milestone/12).** A host can add its own search, nearby queries, short links, agent tools and analytics.
- **Site, [Terrain and view](https://github.com/MapCairn/mapcairn/milestone/13).** The map can show terrain and carry its tilt in the shared link.
- **SDK, [Server contract](https://github.com/MapCairn/mapcairn/milestone/17).** A host with its own server can feed the map from its data through a small reserved contract, written down on one page that builds on OGC API where that fits. The page is the only step; anything beyond it is planned only if an adopter asks.

## Intentions

"Priorities" above is the plan, and each item there is a plan or an idea, not a promise. An SDK item does not change the reference site unless the maintainer decides so, in the open, with a plan.

Further items, such as new open data layers, are added as plans or issues when someone proposes them, and each new dataset is a separate, explicitly scoped decision with its provenance, publication rights and privacy reviewed first (see [`CONTRIBUTING.md`](.github/CONTRIBUTING.md)).

Still wanted and not yet possible: a second trusted person with access, so the project can continue if the maintainer is unavailable. See [`GOVERNANCE.md`](.github/GOVERNANCE.md).

## Non-goals

These are non-goals of the reference site and its Worker only. They do not limit what the SDK offers a host, and a host that builds on the SDK is not bound by them. The project does not intend the reference site to do any of the following, and a pull request that makes it do one will be declined. An SDK item above may let a host do something the reference site will not, and the reference site does not adopt it without a decision from the maintainer, made in the open.

- **Accounts.** There is no sign-in, no profile and no stored user data on a server.
- **Tracking.** There is no tracking beyond cookieless page-view counts. No advertising, no fingerprinting and no cross-site identifiers, and no counting of feature use on the reference site ([#41](https://github.com/MapCairn/mapcairn/issues/41), closed as not planned). SDK hosts can plug in their own analytics through the optional sink in [#75](https://github.com/MapCairn/mapcairn/issues/75).
- **Bundled datasets.** The reference site ships no data of its own. A layer is a definition that points to a public provider, and the visitor's browser fetches it only after the visitor turns it on. Household-level or identifying data is never published.
- **Another map engine.** MapLibre GL JS is the only engine. The interface depends on a port, so tests can use a fake, but no second engine is planned.
- **Google Maps Platform adapters.** Optional adapters for Google's search, routing and tile services were planned and dropped ([#40](https://github.com/MapCairn/mapcairn/issues/40), closed as not planned): Google's current terms appear to restrict the content of Places, Geocoding and Routes from use with a non-Google map. A host that wants them can write its own adapters against the existing ports.
- **Proxying layers.** The Worker does not fetch, cache or relay layer data, tiles, search or routing on behalf of visitors. Browsers talk to the providers directly.
- **Live refresh of layers.** A layer loads when it is turned on, when its controls change or, for a layer that asks only for the view, when the map moves to a new area. It never refreshes on a timer or polls, because the providers are public services that nobody pays for, and polling from every open tab would load them for no gain.

The reference site no longer offers a Satellite basemap. The imagery it used was licensed for non-commercial use only, and imagery whose terms allow commercial use is needed before one returns ([#13](https://github.com/MapCairn/mapcairn/issues/13), [#258](https://github.com/MapCairn/mapcairn/issues/258)). It no longer offers a Topographic basemap either: its provider is a volunteer-run project that gives no availability guarantee ([#258](https://github.com/MapCairn/mapcairn/issues/258)).
