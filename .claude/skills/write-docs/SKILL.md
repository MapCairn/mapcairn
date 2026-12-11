---
name: write-docs
description: "Write or change a MapCairn document people read: a guide or task page in sites/docs/docs, a README, or a blog post in sites/docs/blog, in the MapCairn voice. Use when asked to write, rewrite or extend documentation or a post, announce a release, or explain a decision. It covers structure, code samples the tests compile, the voice, the facts rule and the checks; review-docs is the independent read afterwards."
---

# Write docs

A document is true, short and easy to act on. Write it from the code, then hand it to `review-docs`. `AGENTS.md` ("Conventions" and "Documentation") holds the hard rules: evergreen text, British English, sentence-case headings, no assistant attribution, no personal names, nothing planned described as built. This skill adds the craft.

## 1. Before you write

- Say who reads it and what they can do when they finish. One page, one job; link to the page that owns anything else.
- Read the code, the API reports (`packages/*/api/*.api.md`) and the nearest existing page. If a page already covers it, change that page. Delete before adding.
- Check what is built. `docs/plans/` is for what is not; a plan's work is never written in the present tense.

## 2. The voice

MapCairn sounds like a person who loves maps and builds carefully.

- Warm, plain and specific. Short sentences and simple words; explain a term once.
- Delight comes from true specifics (a projection quirk, an odd place name, why a cairn marks a trail), not from jargon or in-jokes.
- Light, dry humour, at most one touch a section. Never at the reader's expense, and no memes, emoji, forced puns or hype words.
- Honest: say what MapCairn is not and what is not built yet. No dates and no promises.
- "We" for the project, "I" only in a post written in the maintainer's own first person.
- Reference pages (the API, the guides on contracts and headers) stay neutral and plain; the voice shows most in posts and introductions.

## 3. A guide or task page (`sites/docs/docs/`)

- Front matter: `title`, `sidebar_label`, `description` (one line; search, the Markdown copy and `llms.txt` carry it). Start with a one-line promise, then the shortest working path, then the detail.
- Code samples are checked: a fence tagged `ts check` is compiled by the docs tests (`sites/docs/scripts/snippets.test.ts`), so write it to compile and run `pnpm exec vitest run` in `sites/docs`. Name exports as links into `../api/`.
- Interface text is not written inline in code samples that show a host's copy; show the catalogue key.
- One name per concept, the one the API uses. Add a sentence on what to do when it goes wrong only where it does go wrong.
- New page: add it where the sidebar expects it, and check that `llms.txt` and the Markdown copy list it (`pnpm --filter @mapcairn/docs run build` once, not on a loaded machine; CI also does it).

## 4. A blog post (`sites/docs/blog/YYYY-MM-DD-slug.md`)

- Front matter: `title`, `slug`, `description`, `authors` (keys in `sites/docs/blog/authors.yml`), then a short opening and a `<!-- truncate -->` marker.
- Subjects: release notes, the reason behind a decision, a how-to, a map story. No dates or promises for unbuilt work, and no "coming soon".
- Facts only: every claim is checked against the repository or a public source before it stays. Leave out anything private: employer, personal accounts, anything the names check refuses (`pnpm run lint` decides; never work around it).
- Run the `humanizer` skill on the draft, then read it aloud once for the voice above.
- The maintainer reads and publishes each post: opening the pull request is the end of your part, and merging deploys the docs site.

## 5. Checks

`pnpm run format`, `pnpm run lint` (guides, prose, names and moved-guides checks), the docs tests, and a `review-docs` pass for anything beyond a typo. Report the five headings in `AGENTS.md`.
