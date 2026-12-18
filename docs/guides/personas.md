# Personas

Who MapCairn is for, so that planning, design and triage have a person to point at. These are working descriptions built from the repository, not research. A claim without a file or an issue beside it is an assumption and is marked as one. Each persona is a role, not a named person or organisation.

## Server-side host developer

**Who.** A developer in a team that renders pages on a server: ASP.NET or Blazor on IIS, or another server framework. The team may have a commercial GIS toolkit today and be comparing it with MapCairn. The server builds the page; there is no front-end build, no Node on the server and often a strict Content Security Policy. Assumption: the team has a security review before anything ships.

**Trying to do.** Put a map on a server-rendered page by copying the files of `@mapcairn/sdk/browser` and writing `<mapcairn-map>` or calling `mountMap`, then drive it from attributes, events and a little script (`sites/docs/docs/guides/blazor.md`, `serving-from-iis.md`, `without-react.md`, `examples/browser`, `examples/blazor`).

**Needs.** A standard element that works wherever HTML and JavaScript run. A documented, working Content Security Policy (`content-security-policy.md`). No accounts and no tracking, so there is nothing to approve. Upgrade notes that say what a release breaks, and a public API that stops changing at 1.0.0 (`ROADMAP.md`, "Direction"; `public-api.md`; #1599, #1443).

**Would leave if.** An upgrade breaks the page without a note. A policy needs `unsafe-inline`. The only supported route needs a bundler or a package manager on the server. A documented claim turns out to be untested on their platform (the IIS guide says what was not run).

**Not for them.** A NuGet package or a Blazor component wrapper (`blazor.md`: none exists). A server product: any server code here is recipes (`ROADMAP.md`). Support for a platform nothing tests.

## Front-end product developer

**Who.** A developer building a product in React, Vue, Svelte or Angular with a bundler such as Vite, who wants a good map without building the controls around it. Assumption: this is the largest group, as it is the route the README leads with.

**Trying to do.** Install `@mapcairn/sdk` and `maplibre-gl`, import the element and its stylesheet, restyle it with tokens and put their own content in its slots (`embed-a-map.md`, `theming.md`, `migrate-to-the-element.md`, `examples/embed`).

**Needs.** The element to behave in each framework (#1207), a small and stable set of properties and events (#1698, #1706, #1707), token names that hold (#1697), a bundle that does not grow release by release (#1752, #1431), and accessibility they do not have to rebuild.

**Would leave if.** A minor release renames something they use without a migration note. The element fights their framework's rendering. They need to fork to change a colour.

**Not for them.** A component library for each framework, or a React API (the React package was removed). A second map engine (`ROADMAP.md`, "Non-goals").

## Engine integrator

**Who.** A developer with their own interface who wants MapCairn's ports, pure logic and MapLibre adapter with no element and no React (`examples/headless`, `without-react.md`, `packages/core`, `packages/adapter-maplibre`). Assumption: a small group, kept in the project because it keeps the layers honest.

**Trying to do.** Draw a map and its layers through `core` and the adapter, listen to the view and to taps, and swap or fake a service in a test.

**Needs.** Ports that stay stable (#1695, #1755), fakes and contract suites to test against, and an adapter that is the only code touching the engine.

**Would leave if.** The ports change shape every minor release, or `core` starts to need a browser global or another package.

**Not for them.** A finished interface in this route, or a way round the licence and dependency rules of the SDK packages (`AGENTS.md`, "About").

## Host with its own data

**Who.** A team whose server already holds the data (assets, parcels, sensors) behind a login, and who feeds the map from it. Assumption: some of the first three personas are also this one.

**Trying to do.** Serve layers and tiles from their own server and show them without MapCairn seeing the data (`serving-layers.md`, `layer-definitions.md`, `machine-readable-data.md`).

**Needs.** Layers defined as data, error kinds that cover a host behind a login (#1600), a way to save edited shapes back (#1507), and later a short written server contract that builds on OGC API (#1622, #1623, #1597).

**Would leave if.** A layer needs a code change in the SDK. The contract turns into a product they must adopt.

**Not for them.** Datasets, proxying, accounts, analytics or live refresh. The SDK has no analytics hook (#75); the host builds around the public API, and the SDK offers hooks and ports rather than features (`ROADMAP.md`, "Direction").

## Reference-site visitor

**Who.** A person who opens the reference site to look at a map, find a place, measure or draw, or to judge whether the SDK is any good. It includes the evaluators above, who often look here first. The site is a demo and a host for the SDK, not a product.

**Trying to do.** Use the map on a phone or a desktop, with a keyboard or a screen reader, in either theme (`using-the-reference-site.md`).

**Needs.** A fast, accessible map in English, no sign-in, and a privacy position that holds (`PRIVACY.md`).

**Would leave if.** It is slow on a phone, a control is not reachable by keyboard, or the credit wording is wrong.

**Not for them.** Accounts, tracking, saved data, bundled datasets, proxying, polling and a language switcher (`ROADMAP.md`, "Non-goals"; #1608). The site does not adopt a capability just because the SDK offers it.

## Contributor, human or agent

**Who.** A person or a coding agent changing this repository through `AGENTS.md` (`.github/CONTRIBUTING.md`, `docs/guides/working-with-agents.md`). One maintainer reviews and releases (`.github/GOVERNANCE.md`).

**Trying to do.** Pick up an issue, change one thing, pass the checks and get it merged.

**Needs.** One place for each rule, checks that fail loudly, issues with acceptance criteria and a named audience, and a small codebase.

**Would leave if.** Rules contradict each other, a check fails for reasons unrelated to the change, or a pull request waits on a decision nobody owns.

**Not for them.** A way round the rules, or scope that one maintainer cannot review.

## Who MapCairn is not for

- Teams that need a ready-made GIS application with accounts, editing workflows and a data store. MapCairn is an SDK and a demo.
- Teams that need another map engine, or a proprietary tile or routing service whose terms forbid use with a non-vendor map (`ROADMAP.md`, "Non-goals"; #40).
- Teams that need a supported wrapper for each framework or each server stack.
- Anyone who needs a language other than English from the SDK or the reference site. The translation mechanism stays, so a host can translate (`translate-the-sdk.md`).
- Anyone who needs hosted tiles, geocoding or routing run by the project. The reference site uses public providers and offers no service level.

## How to use these

- **Shaping.** Name the persona an issue serves in the "Who, and the job" step. An issue that names none is a proposal; say so.
- **UX design.** Design for the persona's constraints: a strict policy, a keyboard, a phone, no build step.
- **Deleting.** A change that serves no persona is a candidate to drop. A feature that only a "Not for them" line would ask for is declined.
- **Triage.** Label the persona in the issue when it is not obvious, and rank first what several personas need.
- **Keeping it true.** Change a persona in the same pull request as a decision that changes it, and replace an assumption with evidence when you find it. Delete a persona nobody serves.
