# Agent Operating Contract

## Purpose

This page defines the model-agnostic working contract for coding agents in this repository.

It applies to Codex, Claude, GPT, local assistants, IDE agents, and any future model used for implementation, review, release, or SSOT maintenance.

## Core Contract

Every coding agent must use the SSOT before making repository changes.

The SSOT is the shared source for:

- Product intent.
- Domain language.
- Use-case boundaries.
- Use-case and actogram format.
- Epic and issue context.
- Architecture constraints.
- Implementation ownership.
- Testing expectations.
- Release state and known risks.

Tool-specific files such as `AGENTS.md`, `CLAUDE.md`, IDE rules, or agent skills are adapters. They may explain how a tool should discover the workflow, but they must not define a separate product or implementation truth.

## Skill Discovery

The repository skills live in `skills/`. Agent tools discover them only through two
links: `.claude/skills` for Claude Code and `.agents/skills` for Codex and Gemini, each
pointing to `../skills`. A tool reads a skill by the `name` and `description` in its
`SKILL.md` frontmatter. A broken link raises no error, only sessions that quietly work
without the skills, so the `SKILLS` rule of `npm run check:ssot` fails CI when a link is
missing or resolves elsewhere, or a skill's frontmatter is incomplete. Removing either
link is never part of an unrelated change.

## Required Intake

Before editing code or SSOT content, an agent must:

1. Read the user request or linked issue.
2. Fetch current GitHub issue or PR text when one is referenced.
3. Check local state with `git status --short --branch`.
4. Read [SSOT](../README.md).
5. For a feature, fix or behavioural refactor, use [Traceability Map](traceability-map.md) to identify the relevant product, domain, use-case, epic, architecture, implementation, testing, and release context. Other tasks read what `AGENTS.md` routes them to.
6. Read the owning code surface before editing.
7. When the change writes or revises a `UC - *` page, read [Use Case Format](use-case-format.md) and [Actogram Format](actogram-format.md) first.

A `UC - *` page must not be written from memory or by imitating another page. Before
finishing, run the validation checklist in [Actogram Format](actogram-format.md) and report every failure
by rule id (`AF-n`, `UF-n`).

For analysis-only requests, stop after evidence gathering and report concrete findings without changing files.

## GitHub Operations

Use the authenticated `gh` CLI for GitHub issue, pull request, project, label, and status reads or writes in this repository.

Connector-backed GitHub tools may be used only as supplementary read helpers when they are already available and clearly sufficient, but durable issue or PR updates should go through `gh` so repository permissions match the user's local setup.

Issues belong on the `Bite Tribe` project board, and their priority is a board field rather than a label. Filing an issue without adding it to the board leaves it invisible to planning. See [GitHub Project Board And Issue Handling](github-project-board-and-issue-handling.md) for the board, the fields, and the commands.

## Traceability Requirement

Every implementation should be traceable through this chain:

```text
Spec or issue
|
SSOT product/domain/use-case context
|
Epic or current-state driver
|
Architecture and implementation rules
|
Touched code and tests
|
Validation result
```

If the trace is missing or outdated, update the relevant SSOT page before or alongside the implementation.

## Implementation Rules

- Keep changes scoped to the requested surface.
- Preserve existing behavior unless the spec explicitly changes it.
- Prefer existing Nx library boundaries and local patterns.
- Do not invent a parallel workflow when an existing app, migration page, callable pattern, component, or service already owns the behavior.
- Do not revert unrelated user or agent changes.
- Use Transloco keys for visible UI text and update every relevant locale file.
- Update Storybook when shared UI gains visible states, inputs, modes, or layout behavior.
- Use Capacitor sync commands for native wrapper dependency changes.
- Do not hand-edit a generated page. `tools/README.md` names which scripts write into `ssot/`; change the generator instead.
- When a change makes an SSOT fact untrue, sweep the caveats that grew around the old one. See `Superseded Facts` below.

## Superseded Facts

**Correcting the page that owns a fact does not finish the change.** A fact that
constrained the product gets _quoted_ on the pages it constrained, usually as a
caveat with a remedy attached - "X holds in production only once you run Y" -
and those sentences outlive the fact. Each of them reads as the current state on
its own, and [SSOT](../README.md)'s rule that the owning page wins does not help a reader
who does not know which page owns the fact. They are reading the page about the
thing they are working on.

Issue [#1567] is the worked example. It moved the Firestore rules deploy into
CI on 17 September 2026, updated [Architecture - Firebase](../architecture/firebase.md) - the owner, which
explains the reversal properly - and left sixteen other pages saying the rules
deploy by hand, across product, domain, architecture, the traceability map, the
known issues and seven use cases. It took three days for that to cost something:
on 20 September an agent read one of those pages and told the user a merged
rules change leaves production untouched. The sweep was issue [#1598]'s
follow-up rather than [#1567]'s own work, which is the gap this rule closes.

So a change that makes a fact untrue carries the sweep with it:

- **Search for the consequence, not the fact.** A caveat is derived text rather
  than a copy, so it rarely repeats the fact's own words. Grep for the _remedy_
  (the command, the script, the manual step), for the shape the consequence
  takes ("by hand", "only once", "nothing in CI", "changes nothing in
  production"), and for the issue number that introduced it.
- **Say what is now true, in the page's own terms.** A caveat is not deleted and
  left as a gap in an argument; the sentence that depended on it is rewritten so
  the argument still holds.
- **Keep the history where the gap was the point.** A [current-state/](../current-state/README.md) entry or a
  risk note whose whole subject was the gap records that it closed and what
  closed it, rather than losing the fact that it was ever open.
- **Do not rewrite a recorded decision.** `RD-*` entries in [Recorded Decisions](../decisions/recorded-decisions.md) say
  what was decided and when. A by-hand clause inside one is marked as true when
  the decision was taken; the decision itself stands.
- **Leave [history/](../history/README.md) and the root [CHANGELOG.md](../../CHANGELOG.md) alone.** They are accounts of what was
  true at the time. Correcting them would destroy the record rather than the
  staleness.
- **Do not over-correct.** Check which neighbouring steps are still manual
  before rewriting a sentence that bundles several together. The same sweep
  found the `scanRateLimits.expiresAt` TTL policy genuinely still applied by
  hand, so pages that had counted it as one of three manual steps had to name it
  as the only one rather than drop it.

Report the sweep with the change: the pages corrected, and the claims
deliberately left standing.

## Validation Rules

Run the smallest validation that proves the touched contract.

Preferred order:

1. Focused Nx target for the owning project.
2. Direct Vitest, build, or lint fallback when Nx is silent or blocked.
3. Specialized checks for Firebase Functions, locale JSON, Storybook, or Capacitor changes.
4. `git diff --check` before finishing.

## Reporting Rules

When finishing, report:

- The user-visible result.
- The SSOT or code areas updated.
- The validation commands that ran.
- Whether Nx was used or bypassed.
- Any warnings, skipped checks, or remaining risks.

### Where The Report Goes

The report has two halves and two destinations, and neither of them is a page named after
an issue.

- **The event** - what was found, what changed, what was validated, and what was
  deliberately not run - is posted as a **comment on the GitHub issue the work closes**,
  in the shape [GitHub Issue Format](github-issue-format.md) defines under
  `Closing Report`. It has an author and a date, which is what a comment is for.
- **The durable rule** the work established - a constraint, an invariant, a corrected
  fact - is written onto the SSOT page that owns it, and nowhere else.

The SSOT does not mirror GitHub. When the current state of an issue is needed, ask GitHub
for it (`gh issue view <number>`) rather than reading a copy. Reports written before this
rule was stated are kept in [records/](../history/records/README.md) and are not extended.

## Related Pages

- [SSOT](../README.md)
- [GitHub Project Board And Issue Handling](github-project-board-and-issue-handling.md)
- [GitHub Issue Format](github-issue-format.md)
- [Traceability Map](traceability-map.md)
- [Spec To Code Workflow](spec-to-code-workflow.md)
- [Feature Delivery Workflow](feature-delivery-workflow.md)
- [Release Workflow](release-workflow.md)
- [Implementation - Testing](../implementation/testing.md)

[#1567]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1567
[#1598]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1598
