# Judge brief: is this agent rule actually enforced?

You are judging rules taken from agent instruction files (AGENTS.md, CLAUDE.md, copilot-instructions.md, cursor rules)
in popular open-source repositories. For each rule decide whether anything in the repository would FAIL when the rule
is broken. This is for a public study, so be accurate and conservative: every ENFORCED verdict needs evidence a
reader could check.

## Input

Your batch file is a JSON array. Each item has: `id`, `repo`, `sha`, `clone` (local path), `at` (file:line), `rule`
(the full line) and `context` (2 lines before and after).

The clones are SPARSE: only instruction files, CI workflows (`.github/workflows/`), hooks (`.husky/`, `.githooks/`,
`.pre-commit-config.yaml`, `lefthook.yml`), lint/type/format configs, `package.json`/`Cargo.toml`/`pyproject.toml`
files and some test files are on disk. Everything else is still reachable:
- list every tracked path: `git -C <clone> ls-files` (pipe to grep)
- read any file, even one not on disk: `git -C <clone> show HEAD:<path>`
- grep inside a narrow path: `git -C <clone> grep -n "<text>" HEAD -- <dir-or-file>` (always give a pathspec; a
  grep over the whole tree downloads the whole repository)
Do not modify the clones. Do not run project code, installs or builds. Read only.

## How to look (in this order, stop when you have an answer)

1. Read the rule and its context. Decide first whether it is a rule at all (see verdicts).
2. Read the CI workflows: what commands run on pull requests / pushes (lint, typecheck, test, custom check scripts,
   `git diff --exit-code` after codegen, formatting checks).
3. Follow those commands into package.json scripts, Makefile, justfile, custom scripts (`scripts/check-*`, `tools/`),
   to see what they check.
4. Search lint and type configs (eslint no-restricted-*, ruff banned-api, clippy disallowed-*, depguard,
   dependency-cruiser, import-linter, ast-grep/semgrep rules, tsconfig strict flags) and guard/architecture tests
   for the rule's concrete names (identifiers, paths, commands).
5. If a test or check exists, make sure it actually covers the rule's typical violation and that CI runs it.

Spend at most about 10 tool calls per rule. If you cannot find enforcement within that budget, the verdict is
NOT_ENFORCED (say what you searched).

## Verdicts (exactly one)

- `ENFORCED`: an automated mechanism that runs on every PR or commit (CI job, required hook, lint/typecheck/test
  that CI runs, the type system, codegen drift check, formatter check) would fail on the typical violation of this
  rule. Evidence: the file and line of the check, plus where CI runs it.
- `NOT_ENFORCED`: the rule names something a tool could check (a file, path, import, API, command, config value,
  naming pattern, format), but nothing found would fail when it is broken. Includes partial checks that miss the
  typical violation (note "partial").
- `JUDGMENT`: a real rule, but checking it needs understanding a tool cannot reasonably have (design taste, "explain
  why", "ask the user before", "prefer the simplest approach", behavior of the agent in chat, process steps like
  "run X before you finish" that leave no trace in the repo).
- `NOT_A_RULE`: the line describes how things work, history or a fact, and does not constrain what a contributor or
  agent does.

Note on "run X before committing" rules: if CI runs X (or something that includes X), so that skipping it locally
still fails the PR, that is ENFORCED. If CI does not run it, NOT_ENFORCED.

## Output

Write a JSON array to the output path you were given, one object per input item, same order:

```json
{ "id": "R01", "verdict": "ENFORCED", "evidence": ".github/workflows/ci.yml:42 runs `pnpm lint`; eslint.config.js:88 no-restricted-imports bans 'moment'", "confidence": "high" }
```

`confidence` is high, medium or low. `evidence` is one or two sentences: for ENFORCED the check and where it runs;
for NOT_ENFORCED what you searched; for JUDGMENT / NOT_A_RULE why. Then reply with a 3-line summary: counts per
verdict and anything odd.
