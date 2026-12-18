# Personas

Who MapCairn is for, so that planning, design and triage have a person to point at. These are working descriptions built from the repository, not research. A claim without a file or an issue beside it is an assumption and is marked as one. Each persona is a role, not a named person or organisation.

## Server-side host developer

**Who.** A developer in a team that renders pages on a server: ASP.NET or Blazor on IIS, or another server framework. The team may have a commercial GIS toolkit today and be comparing it with MapCairn. The server builds the page; there is no front-end build, no Node on the server and often a strict Content Security Policy. Assumption: the team has a security review before anything ships.

**Trying to do.** Put a map on a server-rendered page by copying the files of `@mapcairn/sdk/browser` and writing `<mapcairn-map>` or calling `mountMap`, then drive it from attributes, events and a little script (`sites/docs/docs/guides/blazor.md`, `serving-from-iis.md`, `without-react.md`, `examples/browser`, `examples/blazor`).

**Top tasks.** Judge whether MapCairn fits before committing; put a map on a page with no build step; pass a strict Content Security Policy; set the view, basemap and layers from the server; upgrade without the page breaking.

**Needs.** A standard element that works wherever HTML and JavaScript run. A documented, working Content Security Policy (`content-security-policy.md`). No accounts and no tracking, so there is nothing to approve. Upgrade notes that say what a release breaks, and a public API that stops changing at 1.0.0, with the rules for 1.x written down (`ROADMAP.md`, "Direction"; `public-api.md`).

**Would leave if.** An upgrade breaks the page without a note. A policy needs `unsafe-inline`. The only supported route needs a bundler or a package manager on the server. A documented claim turns out to be untested on their platform (the IIS guide says what was not run).

**Not for them.** A server product: any server code here is recipes (`ROADMAP.md`). Support for a platform nothing tests, such as Blazor, which no workflow builds (`blazor.md`).

## Front-end product developer

**Who.** A developer building a product in React, Vue, Svelte or Angular with a bundler such as Vite, who wants a good map without building the controls around it. Assumption: this is the largest group, as it is the route the README leads with.

**Trying to do.** Install `@mapcairn/sdk` and `maplibre-gl`, import the element and its stylesheet, restyle it with tokens and put their own content in its slots (`embed-a-map.md`, `theming.md`, `migrate-to-the-element.md`, `examples/embed`).

**Top tasks.** Install and draw a first map; match their product's look with tokens; add a layer and react to a tap; put their own content in a slot; upgrade on a minor release.

**Needs.** The element to behave in each framework, a small and settled set of properties, events and token names (`public-api.md`), a bundle that does not grow release by release (the size ceilings in `scripts/release/packCheck.mjs`), and accessibility they do not have to rebuild.

**Would leave if.** A minor release renames something they use without a migration note. The element fights their framework's rendering. They need to fork to change a colour.

**Not for them.** A React API: the React package was removed in favour of the element.

## Engine integrator

**Who.** A developer with their own interface who wants MapCairn's ports, pure logic and MapLibre adapter with no element and no React (`examples/headless`, `without-react.md`, `packages/core`, `packages/adapter-maplibre`). Assumption: a small group, kept in the project because it keeps the layers honest.

**Trying to do.** Draw a map and its layers through `core` and the adapter, listen to the view and to taps, and swap or fake a service in a test.

**Top tasks.** Draw a map through `core` and the adapter alone; write an adapter or a fake against a port; test their code with the contract suites; upgrade without a port changing shape.

**Needs.** Ports whose shapes are settled for 1.0.0 (`public-api.md`), fakes and contract suites to test against, and an adapter that is the only code touching the engine.

**Would leave if.** The ports change shape every minor release, or `core` starts to need a browser global or another package.

**Not for them.** A finished interface in this route, or a way round the licence and dependency rules of the SDK packages (`AGENTS.md`, "About").

## Host with its own data

**Who.** A team whose server already holds the data (assets, parcels, sensors) behind a login, and who feeds the map from it. Assumption: some of the first three personas are also this one.

**Trying to do.** Serve layers and tiles from their own server and show them without MapCairn seeing the data (`serving-layers.md`, `layer-definitions.md`, `extending.md`).

**Top tasks.** Serve a layer from their own server and show it; send their own credentials or headers with each request; show a clear message when a request fails or is refused; keep their layer definitions working across releases.

**Needs.** Layers defined as data, error kinds that cover a host behind a login (settled for 1.0.0), a way to save edited shapes back (#1507), and later a short written server contract that builds on OGC API (#1622, #1623).

**Would leave if.** A layer needs a code change in the SDK. The contract turns into a product they must adopt.

**Not for them.** Datasets, proxying, accounts, analytics or live refresh. The SDK has no analytics hook (#75); the host builds around the public API, and the SDK offers hooks and ports rather than features (`ROADMAP.md`, "Direction").

## Reference-site visitor

**Who.** A person who opens the reference site to look at a map, find a place, measure or draw, or to judge whether the SDK is any good. It includes the evaluators above, who often look here first. The site is a demo and a host for the SDK, not a product.

**Trying to do.** Use the map on a phone or a desktop, with a keyboard or a screen reader, in either theme (`using-the-reference-site.md`).

**Top tasks.** Find a place; turn a layer on and read its key; draw or measure a shape; get directions; share a link to the view. Each is meant to work on a phone, with the keyboard alone and with a screen reader; confirming the announcements with a screen reader is still to be done (`ROADMAP.md`, "Direction").

**Needs.** A fast, accessible map in English, no sign-in, and a privacy position that holds (`PRIVACY.md`).

**Would leave if.** It is slow on a phone, a control is not reachable by keyboard, or the credit wording is wrong.

**Not for them.** Accounts, tracking, saved data, bundled datasets, proxying and polling (`ROADMAP.md`, "Non-goals"). The site does not adopt a capability just because the SDK offers it.

## Contributor

**Who.** A person or a coding agent changing this repository through `AGENTS.md` (`.github/CONTRIBUTING.md`, `docs/guides/working-with-agents.md`). One maintainer reviews and releases (`.github/GOVERNANCE.md`).

**Trying to do.** Pick up an issue, change one thing, pass the checks and get it merged.

**Top tasks.** Find what to work on and who it serves; learn the rule that applies; run the checks locally; open a pull request that merges on its first review.

**Needs.** One place for each rule, checks that fail loudly, issues with acceptance criteria and a named audience, and a small codebase.

**Would leave if.** Rules contradict each other, a check fails for reasons unrelated to the change, or a pull request waits on a decision nobody owns.

**Not for them.** A way round the rules, or scope that one maintainer cannot review.

## Who MapCairn is not for

- Teams that need a ready-made GIS application with accounts, editing workflows and a data store. MapCairn is an SDK and a demo.
- Teams that need another map engine, or a proprietary tile or routing service whose terms forbid use with a non-vendor map (`ROADMAP.md`, "Non-goals"; #40).
- Teams that need a supported wrapper for each framework or each server stack.
- Anyone who needs a language other than English from the SDK or the reference site. The translation mechanism stays, so a host can translate (`translate-the-sdk.md`).
- Anyone who needs hosted tiles, geocoding or routing run by the project. The reference site uses public providers and offers no service level.

## Journeys

How each persona who builds on the SDK adopts it: the document that serves each stage and the check that proves it still works. Installing is part of the first map. A manual proof is a skill someone runs, such as `adopter-check` after a release; a stage with no proof names the issue that covers the gap. No check yet proves the documents a team reads when evaluating (`sites/docs/docs/guides/capability-matrix.md`, `sites/docs/docs/guides/serving-from-iis.md`, `sites/docs/docs/guides/content-security-policy.md`, `sites/docs/docs/guides/without-react.md`, `sites/docs/docs/guides/serving-layers.md`): #1832. The reference-site visitor's top tasks are proved by the browser tests in `packages/web/e2e`.

| Persona                     | Stage     | Served by                                                                                                                                | Proved by                                                                                                                            |
| --------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Front-end product developer | First map | `README.md` ("Embed a map"), `sites/docs/docs/get-started.md`                                                                            | `scripts/release/quickstartLeg.mjs` (the README section); manual: `.claude/skills/adopter-check/SKILL.md` (the page)                 |
| Front-end product developer | Customise | `sites/docs/docs/guides/theming.md`, `sites/docs/docs/tasks/add-a-layer.md`                                                              | `examples/embed` (built in CI)                                                                                                       |
| Front-end product developer | Upgrade   | `sites/docs/docs/guides/public-api.md`                                                                                                   | `scripts/release/upgradeLeg.mjs`                                                                                                     |
| Server-side host developer  | First map | `sites/docs/docs/guides/browser-route.md`, `sites/docs/docs/tasks/host-on-a-server-rendered-page.md`, `sites/docs/docs/guides/blazor.md` | `scripts/release/browserLeg.mjs` (the `@mapcairn/sdk/browser` route under a strict policy, not the pages; no workflow builds Blazor) |
| Server-side host developer  | Customise | `sites/docs/docs/guides/browser-route.md`                                                                                                | `packages/web/e2e/browser-route`                                                                                                     |
| Server-side host developer  | Upgrade   | `sites/docs/docs/guides/public-api.md`                                                                                                   | `scripts/apiBreakingCheck.mjs` (the `browser` API reports)                                                                           |
| Engine integrator           | First map | `sites/docs/docs/guides/without-react.md`                                                                                                | `scripts/release/headlessLeg.mjs`                                                                                                    |
| Engine integrator           | Customise | `sites/docs/docs/guides/extending.md`                                                                                                    | `packages/core/src/contracts`                                                                                                        |
| Engine integrator           | Upgrade   | `sites/docs/docs/guides/public-api.md`                                                                                                   | `scripts/apiBreakingCheck.mjs`                                                                                                       |
| Host with its own data      | First map | `sites/docs/docs/guides/layer-definitions.md`                                                                                            | manual: `.claude/skills/adopter-check/SKILL.md`                                                                                      |
| Host with its own data      | Customise | `sites/docs/docs/guides/extending.md`                                                                                                    | manual: `.claude/skills/adopter-check/SKILL.md`                                                                                      |
| Host with its own data      | Upgrade   | `sites/docs/docs/guides/layer-definitions.md`                                                                                            | `packages/core/src/layers/legacyDefinitions.test.ts`                                                                                 |

## Evidence and signals

Grade each source of evidence when you shape work:

- **Observed.** Someone outside the project hit it: an issue, a discussion or a question in GitHub Discussions, a finding from `adopter-check` or `pnpm run consumer:check`, a failing check, or an evaluation by a team, recorded as the generic needs it showed with nothing named.
- **Inferred.** The repository shows it: a capability matrix row marked lacks or partial, a journey stage with no proof, a document that does not match the code.
- **Assumed.** Nobody has shown it yet. An idea with only assumed evidence is a proposal and ranks below an observed need.

The signals the direction review in `shape-work` reads come from public sources only: download counts on the npm registry, issues and discussions on GitHub, and the results of `adopter-check` and the consumer check. Page views on the documentation site count only while `PRIVACY.md` says they are collected.

## How to use these

- **Shaping.** `shape-work` names the persona and top task an issue serves, with the evidence graded. An issue that names none is a proposal; say so.
- **UX design.** Design for the persona's constraints: a strict policy, a keyboard, a phone, no build step. `design-ux` walks the persona's top task.
- **Keeping it true.** Change a persona in the same pull request as a decision that changes it, and replace an assumption with evidence when you find it. Delete a persona nobody serves. `packages/core/src/lint/personas.test.ts` checks the parts other files read, that each path here exists, that each journey stage names a proof or an issue, and that the feature request form lists these personas.
