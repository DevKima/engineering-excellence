---
name: verify-PROJECT
description: How to run and verify PROJECT for real. Use before reporting any change to PROJECT as done, when asked to test or check a feature, and when a bug report needs reproducing.
---

<!--
Template from engineering-excellence. Copy to .claude/skills/verify-PROJECT/SKILL.md (or your agent's
project skills folder), replace PROJECT and every bracketed part with facts read from the repo, delete
sections that do not apply, and run every command once end to end before relying on it.
-->

# Verify PROJECT

## Launch

- Start: `[command]` (port [port]). Ready when: [observable signal, e.g. "GET /health returns 200" or "login screen renders"], not when the process merely starts.
- Seed known data: `[command]`.
- Stop only what you started: [how to find and stop the PID or container].

## Doctor

One read-only command that says whether the environment can run the app: `[command]`.
Typical failures and fixes: [missing env var NAME -> where it comes from], [port busy -> how to free it].

## Drive

Use these instead of improvising selectors or requests:

| Action | Command |
|---|---|
| Open a screen or route | `[command]` |
| Click by accessible name | `[command]` |
| Fill a field by label | `[command]` |
| Text snapshot of the screen | `[command]` |
| Screenshot | `[command] out/<name>.png` |
| Recent console and server errors | `[command]` |

## Feature map

| Feature | Where | How to reach | Proof it works |
|---|---|---|---|
| [feature] | [route or screen] | [clicks or request] | [what must be true afterwards] |

Update this table in the same change that adds, renames or removes a feature.

## Evidence

A change is verified when the report contains: the command run and its real output, a screenshot or
response for each affected feature in the states that matter (default, empty, error), and the side effect
checked at the source (row in the database, file written, email queued).

## Cleanup

Delete probe data, stop processes you started, leave screenshots only in the ignored `out/` folder.
