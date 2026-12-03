---
name: engineering-excellence
description: Preventive engineering for AI coding agents. Use at the start of any software project (new repo, first session in an existing codebase) and whenever a defect or correction appears (bug fixed, review comment, repeated agent mistake, workaround spreading) to turn it into a type, lint rule, test, constraint or better API instead of one more instruction line. Also for trust audits, checking which AGENTS.md rules are really enforced, architecture boundaries, verification and reviews. Triggers - novo projeto, auditoria, guardrail, lint, regressão, arquitetura.
---

# Engineering Excellence

Goal: an agent that writes good code **and proves it**, so humans review evidence instead of reading slop.
You do not get there with more instructions. You get there by investing in the agent's environment: a
codebase that only allows the right thing, checks that catch the wrong thing, and verification that shows
the result works. Prose, including this skill, is the thinnest layer and the last resort.

Based on Lauren Tan's talk "All Code Is Slop (Except Mine)" (AI Engineer, 2026), extended into a full
method. Sources and what came from where: [references/sources.md](references/sources.md).

Project rules (CLAUDE.md, AGENTS.md, CONVENTIONS.md, existing code) outrank this skill. If another skill
already governs the per-task process (recon, minimal diff, self-review, evidence gate), keep following it;
this skill adds the environment layer on top. Answer the user in their language.

## 0. The trust pyramid: where every lesson goes

| # | Layer | What lives here | Why this order |
|---|---|---|---|
| 1 | **Codebase** | API design that makes the wrong use impossible to express, architecture, directory structure, deleting bad patterns | Agents copy what exists. The code is their biggest input. |
| 2 | **Static analysis** | Types, compiler, lint rules, dependency rules, schema validation, DB constraints, tests, CI gates | Deterministic and cheap. Runs on every change forever. |
| 3 | **Verification** | Running the real app, property-based tests, model checking or proofs for critical flows | Catches what static checks cannot, and checks the agent understood the intent. |
| 4 | **Prose** | AGENTS.md / CLAUDE.md lines, skills, docs | Only for judgment that no machine can check. Not enforceable, goes stale. |
| 5 | **Human review** | Verification artifacts and intent, not every line | Most expensive. Shrinks as layers 1 to 3 grow. |

**Placement rule:** encode every lesson at the lowest layer that can hold it. A rule in prose is a wish; a
rule in code is a guarantee that runs on every future change, written by any agent.

## 1. Pick the mode

| Situation (or the word the user types after the skill name) | Do |
|---|---|
| Trivial edit (typo, rename, one-liner) | Do it, run the cheapest relevant check, report. Skip the rest. |
| `audit`: first session in a repo, new project, "how healthy is this codebase" | Section 2, starting with `trust-audit.mjs` |
| Feature, fix, refactor, integration | Section 3 |
| `correct`: bug found, real test failure, the owner corrects the agent, same mistake twice | Section 4 (the core loop) |
| `rules`: "are our AGENTS.md / CLAUDE.md rules followed?" | `rules-audit.mjs`, then section 4 for each prose-only rule |
| `garden`: workarounds spreading, cleanup of a bad pattern | Section 5 gardening with `ratchet.mjs` |
| `verify-kit`: agents keep guessing how to test the app | Section 6, generate the project verification skill |
| Designing modules, boundaries, APIs | Section 5 |
| Reviewing a diff, PR or another agent's handoff | Section 7 |

Ceremony scales with risk. Over-processing a small task is also a failure.

## Tools (bundled, Node 18+, no dependencies, safe to run)

Run them from the skill folder (`~/.claude/skills/engineering-excellence/scripts/`, or wherever the
skill is installed). They read the repo; only `ratchet.mjs`, `--save` and `prove-it-fires.mjs` write, and
`prove-it-fires.mjs` always restores what it touched.

| Script | What it gives you |
|---|---|
| `trust-audit.mjs [repo] [--json] [--save]` | Trust level 0 to 4, guardrail scorecard, next 3 safeguards, weed census, prose debt, files fixed again and again; `--save` tracks the trend over time |
| `rules-audit.mjs [repo] [--strict]` | Every rule in the agent instruction files marked ENFORCED (and by what), PROSE ONLY or JUDGMENT, with coverage %. A lead list: on real repos about half of its ENFORCED verdicts hold, so read each cited check before trusting it |
| `ratchet.mjs init/check/update` | Blocks new occurrences of any regex pattern in any language while old ones can only go down |
| `prove-it-fires.mjs --run <check> --probe/--mutate ...` | Injects the defect, confirms the check fails with the expected message, restores, confirms it passes |

Quote the numbers they print in your report. Never claim a level or coverage you did not run.

## 2. Project baseline (first contact)

Investigate proportionally to the work ahead. Facts come from files and commands, never from memory or
from what docs claim.

1. **Rules and intent**: agent instruction files, README, docs, ADRs, plans, ownership maps.
2. **Stack**: manifests and lockfiles (exact versions), compiler/type config, lint/format config, available scripts (`test`, `lint`, `typecheck`, `build`), CI workflows, deploy config.
3. **Shape**: entry points, module boundaries, data flow end to end, persistence and schema, authn/authz, external integrations, background work, configuration and secrets handling.
4. **Documented vs implemented**: a doc that says "validated at the edge" is a claim until you find the code. Mark each important claim as confirmed, contradicted or unverified. Never invent architecture or contracts.
5. **Baseline run**: execute the existing checks before changing anything and record what is already red, so you can later prove you added no new failures.
6. **Harness audit**: run `trust-audit.mjs` and `rules-audit.mjs`, then confirm their findings by reading the files they point to (they are heuristics, you are the judge). Checklist and per-ecosystem tool map: [references/project-baseline.md](references/project-baseline.md).
7. **Report the top 3 gaps by risk** with the smallest fix for each. Propose; do not install tools, restructure folders or rewrite CI without the owner's go-ahead, unless the task is exactly that.

**Greenfield**: lay the deterministic floor before the first feature: strict types, linter with the
formatter, a test runner with one real test, one CI gate that blocks merges, a directory structure that
encodes the boundaries (section 5), secrets ignored and scanned. It costs an hour now and pays on every
change after.

## 3. Task loop (every feature, fix, refactor)

1. **Success criteria** you can observe ("endpoint returns 409 on duplicate", "screen shows the empty state"). No observable criterion means the task is not understood yet.
2. **Precedent check**: find the closest existing implementation and copy its shape, but first ask whether it is a pattern or a weed. Count occurrences, check if a newer way exists, look for workaround smells (sleeps, timers to fix ordering, broad catches, `any`, disabled lint, retry loops around logic bugs). Never copy a weed.
3. **Simplest design** that meets the criteria. No speculative options, layers or generic frameworks. Abstract on the third repetition.
4. **Small verified steps**: change, run the narrowest check that can fail, continue.
5. **No disguised quick fixes.** If the right fix is "a larger change", say so and propose it. Do not land a workaround with a comment explaining why it is fine: that comment is how the workaround spreads to the next hundred files.
6. **Verify for real** (section 6) and **self-review the diff** as a hostile reviewer: every hunk serves the task, every caller of a changed signature is updated, no debris.
7. **Report** (section 9).

## 4. Defect to safeguard (the core loop)

Trigger: a bug is found, a test fails for a real reason, the owner or a reviewer corrects the agent, the
same mistake shows up twice, or an agent writes a comment justifying a workaround.

1. **Root cause**, not symptom. Reproduce it first.
2. **Why did the system allow it?** Name the layer (section 0) that should have stopped it.
3. **Will it recur?** Search for siblings: the same pattern elsewhere in the codebase.
4. **Choose the encoding** at the lowest layer that fits:

| Defect | Encode as (first that fits) |
|---|---|
| Wrong shape, null, units, mixed-up IDs | Types: strict mode, branded/new types, discriminated unions, exhaustive matching |
| Forbidden import, layer leak, wrong thread or process | Dependency rule in lint or an architecture test |
| Misuse of an API that needs nuance | Ban it in product code, ship a narrow safe wrapper, lint message points to the wrapper |
| Invalid data crossing a boundary | Schema validation at the edge plus a contract test |
| Bad data stored | DB constraint (NOT NULL, CHECK, UNIQUE, FK) in a migration |
| Behavior regression | Regression test at the lowest level that reproduces it |
| Race, ordering, double submit, state bug | Explicit state machine, idempotency key, property-based test; model checking for critical flows |
| Security hole | Secure-by-default wrapper, authz middleware, lint on dangerous sinks, secret scanning |
| Performance regression | Budget check in CI (bundle size, query count, benchmark threshold) |
| "The agent keeps doing X" and X is machine-detectable | Lint rule whose message says what to do instead |
| Truly judgment-only | One line in the agent instruction file, with the reason. Last resort. |

5. **Implement the smallest effective safeguard.** Its error message is an instruction for the next agent: name the root cause and the correct alternative, not just "forbidden". Wire it into something that already runs on every change (the test script, CI, a pre-commit hook); a check nobody runs is not a safeguard. For data invariants, guard the last door too (the write path or a DB constraint), not only the function that had the bug.
6. **Prove it fires.** Reintroduce the defect (or add a fixture that violates the rule), watch the check fail, restore, watch it pass: `prove-it-fires.mjs` does this and restores the file even on interrupt. A safeguard you never saw fail is unproven.
7. **Existing occurrences**: fix them now if few; if many, block new ones first and ratchet the old ones down (`ratchet.mjs`, or the tool's own baseline). Order always: block, clean, then strengthen verification. Custom rule needed? [references/lint-rule-authoring.md](references/lint-rule-authoring.md).
8. **Record it** in the commit message (defect, layer, safeguard). If the project keeps a guardrails ledger, add one line there. Template and recipes in many ecosystems: [references/safeguard-recipes.md](references/safeguard-recipes.md).

Not a safeguard: a new paragraph in AGENTS.md when a check was possible, a comment telling future agents
what not to do, a suppression to get green, a test weakened until it passes.

## 5. Architecture integrity

- **Structure is context.** Directory and file names carry the constraint (`main/` vs `renderer/` vs `shared/`, `domain/` with no I/O, `*.server.ts`, `*.hot.ts` for code that must not allocate). Then enforce the boundary with a dependency rule, not with a README.
- **Nuance tends to produce slop.** When an API needs expertise to use correctly (effects, raw SQL, manual locks, timers, global state, raw `fetch` to internal services), wrap the correct use in a narrow API and ban the raw one outside the wrapper.
- **Explicit contracts** at every boundary: typed inputs and outputs, typed or tagged errors, versioned external APIs. One way to do each thing: when you add a new way, delete or ratchet out the old one.
- **Cohesion and coupling**: business rules in one place; side effects at the edges; dependencies point inward; no cycles.
- **Complexity has to pay rent.** No pattern, layer or library without a benefit you can state in one sentence for this project.
- **Gardening**: workarounds, deprecated APIs and tech debt get copied because they look established. When you find one, count it, block new copies, then migrate the old ones.

Boundary recipes and API design patterns: [references/safeguard-recipes.md](references/safeguard-recipes.md).

## 6. Verification: the agent checks its own work

Most effort should go here, because writing code is now cheap and trusting it is not.

1. **Static**: typecheck, lint, build. Necessary, never sufficient.
2. **Tests**: behavior, not implementation; new logic and every fixed bug get one.
3. **Runtime**: run the real thing the way a user does: drive the UI (browser automation, DevTools protocol), call the endpoint, run the CLI, query the database after the write. Look at the screen in the states that matter.
4. **Properties**: for parsers, serializers, state machines, money and permissions, property-based tests find inputs nobody thought of.
5. **Formal** (rare, high value): model checking or proofs for distributed flows, concurrency, and algorithms where a bug is costly. Another layer, not a silver bullet.
6. **Intent**: restate the expected behavior as states and transitions from the user's point of view; for non-trivial flows draw it (statechart or sequence diagram) and compare with the request before and after building.

**Artifacts are the review**: command output, screenshots, short videos, before/after numbers, diagrams.
Attach them to the report so the reviewer checks evidence, not vibes.

Projects with UI or many flows deserve a reusable **verification kit**: a feature map (every feature from
the user's point of view, how to reach it, what proves it works) and a small driver CLI the agent reuses
instead of improvising clicks each time. How to build one: [references/verification-kit.md](references/verification-kit.md).
Start from [templates/verify-skill.template.md](templates/verify-skill.template.md), fill it from the repo
(not from an interview), and run every command in it once before handing it over.

Keep verification bounded: cover the success criteria, fix everything found in one batch, confirm once, stop.

## 7. Code quality and review

- **Comments default to none.** Allowed: why the code is this way when neither code nor a check can say it (external constraint, link to spec or bug, non-obvious invariant), public API docs, license headers, required pragmas. Not allowed: narration, instructions to future agents, justification of a workaround, TODO without a tracked issue. A comment that states a constraint should become the constraint (type, assertion, lint, test).
- **No unsolicited Markdown**: no summary files, notes or per-change READMEs unless asked. They go stale and become places to rationalize shortcuts.
- **Avoid**: duplicated business logic, premature abstraction, functions doing several jobs, hidden side effects, dead code, unneeded dependencies, warning suppressions without a reason and a narrow scope, refactors unrelated to the task (propose them separately).
- **Reviewing**: start from the evidence (does it work, does it match the intent), then look for defects that matter: correctness, security, data integrity, boundary violations, weeds being copied. For every finding ask the section 4 question: can a check make this finding impossible next time? Severity, file:line, why, fix. "Nothing to change" is a valid result.

Domain checklists (frontend, backend and APIs, databases, integrations, AI features, infra and DevOps,
security): [references/domains.md](references/domains.md).

## 8. Continuous improvement and automation

- **Mine the history**: repeated review comments, reverts, flaky tests, recurring bug classes. Each repeat is a missing safeguard; encode it (section 4).
- **Watch the signals**: safeguards added, revert rate, time to green, flaky test count, review findings per PR. Fewer findings per review over time means the environment is doing the reviewing.
- **Automate last.** Agents that merge their own PRs, fuzzers that open fix PRs, release bots: only after the inner loop is good (block, clean, verify). Automating a loop that produces slop produces more slop and burns more tokens.

## 9. Report

Status first (done, done with concerns, blocked). Then: what changed and why; evidence (commands and
results, artifacts); safeguards added (defect, layer, proof it fired); gaps found but not fixed, as
proposals; anything not verified and how to verify it. Short and specific.

## 10. Red flags

| Thought | Instead |
|---|---|
| "I'll add a note to AGENTS.md so it doesn't happen again" | Can a type, lint rule, test or constraint catch it? Do that. |
| "Quick fix now, it would be a larger change otherwise" | Say it is larger. Propose the real fix. No justifying comment. |
| "This pattern is used everywhere, so it's right" | Count it, date it, check for a newer way. Weeds are common too. |
| "The check passes, so it's done" | Run the real behavior and attach the artifact. |
| "The new rule works" | Did you see it fail on the original defect? |
| "Let me suppress this warning" | Fix the cause, or justify a narrow suppression in one line. |
| "I'll write a summary.md of the changes" | Put it in the report or the commit, not a new file. |
| "Let's automate this whole flow" | Is the inner loop already producing good code? |

## References

- [references/project-baseline.md](references/project-baseline.md): harness audit checklist, tool map per ecosystem, greenfield floor, baseline report template. Read in section 2.
- [references/safeguard-recipes.md](references/safeguard-recipes.md): lint, dependency, type, DB and test recipes, ratchets, proving a rule fires, guardrails ledger. Read in sections 4 and 5.
- [references/verification-kit.md](references/verification-kit.md): feature map, driver CLI, artifacts, property-based and formal verification, statecharts. Read in section 6.
- [references/lint-rule-authoring.md](references/lint-rule-authoring.md): custom rules in ast-grep, Semgrep and ESLint, tested with the past mistake, rolled out with a baseline. Read when a config rule cannot express the defect.
- [references/domains.md](references/domains.md): preventive checklists per domain. Read when the task touches that domain.
- [templates/verify-skill.template.md](templates/verify-skill.template.md): skeleton of a project-local verification skill (launch, doctor, drive, feature map, evidence, cleanup).
- [references/sources.md](references/sources.md): the talk this method comes from, with timestamps, and what was added.

Installed copies live in `~/.claude/skills/engineering-excellence/references/` (or the equivalent skills folder of your agent).
