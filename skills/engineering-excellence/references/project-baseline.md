# Project baseline: harness audit and tool map

Contents
1. Harness audit checklist
2. Tool map per ecosystem
3. Greenfield floor
4. Baseline report template
5. Investigation commands

The tool names below are examples of what usually exists. Always prefer what the project already uses, and
check the installed version's docs before writing config: option names change between majors.

## 1. Harness audit checklist

Rate each line **present / partial / missing**, with the file or command that proves it.

| Guardrail | Present means | Common "partial" |
|---|---|---|
| Strict types | Strict compiler or type checker mode, run in CI | Strict off, `any` or ignores allowed freely, types not checked in CI |
| Lint | Linter with project rules, runs in CI, zero warnings policy or a shrinking baseline | Default config only, thousands of ignored warnings |
| Formatter | Automatic, checked in CI | Present but not enforced |
| Tests | Fast unit or integration suite, runs in CI, fails the merge | Exists but slow, flaky, or not in CI |
| CI gate | Required checks block merging to the main branch | CI runs but nothing is required |
| Boundary rules | Imports between layers or packages enforced by a tool | Only described in docs |
| Input validation | Schemas at every external edge (HTTP, queue, webhook, file, LLM output) | Some routes validated, others trust input |
| DB integrity | Constraints and FKs in migrations, migrations versioned | Integrity enforced only in app code |
| Secrets | `.env*` ignored, `.env.example` with empty values, secret scanning in CI or push protection | Ignored but never scanned |
| Dependency hygiene | Lockfile committed, audit in CI, update policy | No lockfile, or audit never run |
| Runtime verification | A scripted way for an agent to run and drive the app | Only manual testing |
| Feature map | List of user-facing features with how to reach and verify each | None |
| Agent instructions | Short file with project rules an agent cannot infer | Missing, or a long file of rules that should be checks |
| Observability | Structured logs without PII, error tracking, health check | `console.log` only |

A long agent instruction file full of "never do X" is itself a finding: each machine-checkable line is a
missing safeguard.

## 2. Tool map per ecosystem

| Concern | JS / TS | Python | Go | Rust | JVM | .NET | Dart / Flutter |
|---|---|---|---|---|---|---|---|
| Types | `tsc --noEmit` with `strict` | mypy or pyright (strict) | compiler, `go vet` | compiler | compiler | compiler, nullable enabled | analyzer, strict modes |
| Lint | ESLint, Biome, oxlint | ruff | golangci-lint | clippy | Error Prone, detekt (Kotlin) | Roslyn analyzers | `analysis_options.yaml`, custom_lint |
| Boundaries | eslint-plugin-boundaries, `import/no-restricted-paths`, dependency-cruiser, Nx module boundaries | import-linter, ruff banned-api | `internal/` packages, depguard | crate and module visibility | ArchUnit, Konsist (Kotlin) | NetArchTest, BannedApiAnalyzers | package structure, custom_lint |
| Banned APIs | `no-restricted-syntax`, `no-restricted-imports` | ruff `TID251` banned-api | forbidigo | clippy `disallowed_methods` / `disallowed_types` | ArchUnit, Error Prone | BannedSymbols.txt | custom_lint |
| Schemas | zod, valibot, ajv | pydantic | struct validation libs | serde with validation | Bean Validation | DataAnnotations, FluentValidation | json_serializable plus checks |
| Tests | vitest, jest, node:test, Playwright | pytest, Playwright | `go test` | `cargo test` | JUnit | xUnit, NUnit | `flutter test` |
| Property-based | fast-check | Hypothesis | rapid, `testing/quick` | proptest, quickcheck | jqwik | FsCheck | glados |
| Mutation testing | Stryker | mutmut | go-mutesting | cargo-mutants | PIT | Stryker.NET | n/a |
| Secrets | gitleaks, trufflehog, platform push protection (all stacks) | | | | | | |

Other stacks follow the same columns: PHP (PHPStan, deptrac), Ruby (RuboCop, packwerk, Sorbet), Elixir
(Dialyzer, Credo, boundary). Use what the project has; add a tool only when the gap is real and the owner agrees.

## 3. Greenfield floor

Before the first feature, in this order:

1. Version control with `.gitignore` covering secrets, build output and local tool state.
2. Strict types (or the strictest checker the language offers).
3. Linter plus formatter, zero warnings from day one (it is free now, expensive later).
4. Test runner with one real test of real behavior.
5. One CI job running types, lint and tests, required for merging.
6. Directory structure that encodes the boundaries you already know (by layer, process or domain), with a dependency rule enforcing them.
7. Config through environment variables with an `.env.example` of empty values; secret scanning on.
8. A short agent instruction file: how to run, test and verify; the judgment calls no tool can check.

Skip what clearly does not apply (a 50-line script does not need step 6). Say what you skipped.

## 4. Baseline report template

```
Baseline: <project> (<date>)
Stack: <languages, frameworks, versions that matter>
Run: <command> -> <result>   (one line per check; mark pre-existing failures)
Shape: <2 to 4 lines: entry points, layers, data stores, integrations>
Claims checked: <doc claim> -> confirmed | contradicted (<where>) | unverified
Harness: <guardrail>: present | partial | missing   (only the non-present ones)
Top gaps by risk:
1. <gap> -> <smallest fix> (<effort>)
2. ...
3. ...
```

Deliver it in the report or handoff. Write it to a file only if the owner asks or the project already
has a place for such notes.

## 5. Investigation commands

Prefer the project's own scripts. Typical probes:

- List scripts: `npm run` / `pnpm run`, `cat pyproject.toml`, `make help`, `just --list`, `cargo --list`.
- Tracked files only (skips ignored noise): `git ls-files | head -200`, `git ls-files | wc -l`.
- History signals: `git log --oneline -30`, `git log --format=%s | grep -i revert | head`, most changed files `git log --name-only --format= | sort | uniq -c | sort -rn | head -20`.
- Weed census: count occurrences of a suspect pattern with the search tool (`setTimeout(`, `any`, `# type: ignore`, `eslint-disable`, `catch {}`, `sleep(`) before deciding whether it is a pattern to copy.
- Agent instruction files: `AGENTS.md`, `CLAUDE.md`, `.cursor/rules`, `.github/copilot-instructions.md`, `CONVENTIONS.md`.
