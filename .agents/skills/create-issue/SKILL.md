---
name: create-issue
description: Create a well-formed GitHub issue for MapCairn with the gh CLI. Use whenever someone asks to log, file, raise or track a bug, feature, task or idea, or when work turns up a problem or opportunity that should be tracked and cannot be fixed in the same session.
---

# Create an issue

Issues are how MapCairn tracks work. They are public, so write plain project facts only. Use the `gh` CLI for everything.

## Before you write

1. Check the CLI works: `gh auth status`. If it is not signed in, ask the person to run `gh auth login` themselves in their own terminal.
2. Do not file an issue for a gap you can fix in the same session. Fix it, in a pull request (see the `pick-up-issue` skill).
3. Search for a duplicate first, open and closed:
   `gh issue list --repo MapCairn/mapcairn --state all --search "<key words>" --limit 20`
   (Always name the repository with `--repo MapCairn/mapcairn`: in a clone of a fork the default is the fork, which has no issues.)
   If one exists, comment on it with the new facts instead of filing another.
4. If the problem, the people it serves or what done looks like is not clear yet, or the idea bundles several outcomes, shape it first with the `shape-work` skill and file what it produces.
5. Read `ROADMAP.md` if the idea might be something the project has said it will not do. Adding a dataset, a runtime dependency to an SDK package, or anything that changes `PRIVACY.md`, `.github/SECURITY.md` or the licence is the maintainer's decision: say so in the issue and do not start the work.

## Choose the kind

- **Bug**: something behaves wrongly. Mirror `.github/ISSUE_TEMPLATE/bug_report.yml`: what happened, what was expected, numbered steps to reproduce, device and browser, and the area. Remove map coordinates from address links you paste if the person would not want them shared.
- **Feature or improvement**: mirror `.github/ISSUE_TEMPLATE/feature_request.yml`: the problem, what is wanted, and the keyboard, screen-reader and data-use implications.
- **Task, refactor or research**: a short goal, why it is worth doing, and what done looks like.

## Write the body

- A one-line title in sentence case that says the outcome or the fault, not "Improve X".
- A **Who** line: the persona from `docs/guides/personas.md` it serves, the task, and the evidence links (`shape-work` section 2).
- Context first (what exists now, with file paths in backticks), then the proposal or the fault, then constraints, then a **task list** of small checkboxes the person who picks it up can tick as they go. Put the test the work starts with as the first task.
- Say which documents the work will update (`ARCHITECTURE.md`, `DESIGN.md`, guides, READMEs, `PRIVACY.md`).
- For a large change that crosses several packages or decides a public API, add a task "Plan in `docs/plans/`" (see the `plan-change` skill) and link the plan from the issue when it exists. Everything else keeps its design notes in the issue.
- Neutral voice. No emails, keys, private details, `@mentions` of people, employer references, assistant attribution, names of commercial products used as comparisons, or any name on the maintainer's private list. Do not name the maintainer.
- Do not describe a planned feature as if it exists.
- Write a decision in its final wording, the exact sentence a document will carry, not a summary, so nobody copies a loose phrase. In a rule about people, name the role, for example "the person who opens the pull request".

## Labels and milestone

Apply the area labels that fit from: `map`, `search`, `layers`, `design-system`, `a11y`, `performance`, `privacy`, `plan`, plus one of `bug` or `enhancement` (and `documentation` for docs-only work). Check `gh label list --repo MapCairn/mapcairn` and `gh api repos/MapCairn/mapcairn/milestones --jq ".[].title"`; give the issue a milestone when one fits (quality, process and test-stability work takes "Maintenance") and leave it unassigned only when none does. Do not invent labels.

## File it

Write the body to a file in your own new folder (`node scripts/agents/scratchDir.mjs new-issue-<topic>` prints it; never a shared name such as `issue.md`) so formatting survives, then:

```bash
gh issue create --repo MapCairn/mapcairn --title "<title>" --body-file <path> --label "enhancement,map" [--milestone "<title>"]
```

On a fork, or without write access to the repository, labels and milestones may be refused: file it without them and say so. Print the issue URL back to the person.

## Afterwards

- `ROADMAP.md` ranks milestones, so an issue is never added to it. Only an outcome a release note could carry becomes a new milestone, and then it goes into the "Priorities" list last in its section (a small documents pull request, or the pull request that is already open) with a one-sentence outcome, its track, the personas it serves ("For the ...", which `pnpm run roadmap:check` requires) and a link to the milestone and its tracker. Do not reorder the other items: the order is the maintainer's call, so if the new milestone should go ahead of others, say so in the issue. `pnpm run roadmap:check` reports a linked milestone that does not exist.
- If the issue is a child of a tracking issue, tick or add it in the tracker's task list: start from the current body (`node scripts/agents/issue-body.mjs <n> <file>` (the exact body, saved outside the repository as `pick-up-issue` section 4 says)), change only that line, and save it with `gh issue edit <n> --repo MapCairn/mapcairn --body-file <file>`. Without triage rights, post the child's number as a comment on the tracker and leave the editing, closing and labels to the maintainer.
- If the work is queued for you or another agent, say so in your reply and, if the person asked, start it with the `pick-up-issue` skill.
- Hand off with the report in `AGENTS.md` ("Definition of done"): the issue URL goes under **PR**, a duplicate found or a label refused under **Deviations**.
