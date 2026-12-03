<p align="center">
  <img src="assets/banner.svg" alt="engineering-excellence: every mistake your agent makes becomes a check it can never repeat" width="100%">
</p>

<p align="center">
  <a href="https://github.com/DevKima/engineering-excellence/actions/workflows/validate.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/DevKima/engineering-excellence/validate.yml?branch=main&style=flat-square&label=tests&labelColor=17191B&color=ECEEEA"></a>
  <img alt="Node 18+" src="https://img.shields.io/badge/node-18%2B-ECEEEA?style=flat-square&labelColor=17191B">
  <img alt="zero dependencies" src="https://img.shields.io/badge/dependencies-0-ECEEEA?style=flat-square&labelColor=17191B">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-ECEEEA?style=flat-square&labelColor=17191B"></a>
</p>

<p align="center"><b>English</b> · <a href="README.pt-BR.md">Português</a></p>

Your agent wrote `setTimeout(fn, 0)` to "fix" a race. You told it not to. You added a line to
`AGENTS.md`. Two weeks later another agent copied the same hack from the code, because the code is what
agents read most. This skill stops that loop: every mistake becomes a check that fails the build, and the
agent proves the check works before it says done.

> **How common is this?** We drew one rule at random from the `AGENTS.md` / `CLAUDE.md` of each of the 100
> most-starred repos that have one. Of the rules a tool could check, **26% are enforced by anything**. The rest are
> text the agent may or may not follow. [The study, with every verdict and its evidence](research/agent-rules-2026-12/).

## Install

```sh
npx skills add DevKima/engineering-excellence --skill engineering-excellence
```

<details>
<summary>Manual install (Claude Code, Codex, Cursor, other agents)</summary>

```sh
git clone https://github.com/DevKima/engineering-excellence.git
cp -r engineering-excellence/skills/engineering-excellence ~/.claude/skills/   # Claude Code, every project
cp -r engineering-excellence/skills/engineering-excellence ~/.codex/skills/    # Codex
```

Only one project: copy the folder into that project's `.claude/skills/` (or your agent's skills folder).
The skill triggers on its own. To make sure it loads at the start of every project, add this line to your
global `CLAUDE.md` or `AGENTS.md`:

```markdown
- Starting work in a project, or a bug or correction just happened: load the `engineering-excellence` skill.
```
</details>

## Try it in 30 seconds

No install, no dependencies. Point it at any repo:

```sh
node ~/.claude/skills/engineering-excellence/scripts/trust-audit.mjs path/to/your/repo
node ~/.claude/skills/engineering-excellence/scripts/rules-audit.mjs path/to/your/repo
```

The first tells you how far you can trust an agent in that codebase and what to fix first. The second
reads your `AGENTS.md` / `CLAUDE.md` / `.cursor/rules` and tells you which rules anything actually
enforces. On most repos the answer is close to zero.

## What you can ask for

Say it in plain words, or type the mode after the skill name.

| You say | Mode | What the agent does |
|---|---|---|
| "I just took over this repo, what do we fix first?" | `audit` | Runs the trust audit, confirms each finding in the code, fixes the cheapest high-value gap, reports the level before and after |
| "It did X again. Make it stop for good." | `correct` | Root cause, then the highest layer that can block it (API, type, lint, test, constraint), proves the check fires on the original mistake, shortens the prose rule to point at it |
| "Are our agent rules actually followed?" | `rules` | Classifies every rule as enforced, prose only or judgment; encodes the prose-only ones |
| "This hack is all over the codebase" | `garden` | Blocks new copies with a ratchet today, burns the old ones down over time |
| "Agents keep guessing how to test the app" | `verify-kit` | Writes a project verification skill: launch, doctor, drive commands, feature map, evidence |

## How it works

<p align="center">
  <img src="assets/pyramid.svg" alt="The trust pyramid: codebase, static analysis, verification, prose, human review" width="100%">
</p>

1. **Put each fix as high as it can go.** An API that cannot be misused beats a lint rule. A lint rule beats a test. A test beats a sentence in `AGENTS.md`. A sentence beats hoping a reviewer notices.
2. **Every correction becomes code.** "Don't do X" is a wish. A failing check with a message that names the fix is a rule.
3. **A check you never saw fail is not a check.** Inject the defect, watch it fail, restore, watch it pass.
4. **The codebase is a garden.** Agents copy what is already there. One hack left in place is a template for the next ten.
5. **Block, then clean, then automate.** Automating a sloppy loop produces more slop, faster.

## The tools

Four scripts ship inside the skill. Node 18+, zero dependencies, any language in the target repo. The
agent runs them for you; you can also run them yourself.

| Script | Answers | Writes to the repo? |
|---|---|---|
| `trust-audit.mjs [repo] [--save]` | How much can I trust an agent here? Trust level 0 to 4, guardrail score, next 3 safeguards, weeds agents will copy, prose debt, files fixed over and over. `--save` keeps a history and shows the trend. | Only with `--save` |
| `rules-audit.mjs [repo] [--strict]` | Which rules in my agent instructions does anything enforce? `--strict` fails CI while prose-only rules exist. A lead list, not a verdict: measured on 53 real rules it agrees with careful judgment 74% of the time ([details](research/agent-rules-2026-12/#how-good-is-rules-audit-at-this)), so the agent confirms each line by reading the check. | No |
| `ratchet.mjs init / check / update` | Block new occurrences of a pattern while old ones can only go down. Works for any language, no linter needed. | `.ratchet.json` |
| `prove-it-fires.mjs` | Does this check really catch the mistake? Injects it, runs the check, restores the file (even on Ctrl+C). | Temporarily, always restored |

```sh
# freeze a bad pattern at today's count; new copies fail CI
node ratchet.mjs init --name no-zero-timer --pattern "setTimeout\(.*,\s*0\)" --paths src \
  --message "A zero-delay timer hides an ordering bug. Fix the order in the caller."

# prove the test suite catches a real regression
node prove-it-fires.mjs --run "npm test" --mutate src/pricing.js \
  --find "subtotal - discount" --replace "subtotal + discount"
```

## Does it actually work?

Tested on a small orders API with planted problems: routes importing the database, a `setTimeout(fn, 0)`
hack, a swallowed error, no CI, and an `AGENTS.md` with four rules. Each task ran twice from the same
starting commit, once with the skill and once without, with the same model.

| Task | Without the skill | With the skill |
|---|---|---|
| "What should we fix first?" | Found the negative-total money bug, validated input, 11 tests | Found the same bug **and** added a last guard in the store so no future caller can save a bad total, proved each guard by removing it and watching tests fail, reported trust level 1/4 and 0% rule coverage |
| "It used setTimeout again, make it stop" | Test that bans zero-delay timers, pre-commit hook | Same kind of test and hook, **6 variants of the hack injected one by one with `prove-it-fires`, all caught** |
| "Our rules are ignored, fix it" | Rule checker script, 3 rules covered, fixed the layer violations | 3 of 3 checkable rules enforced (**0% to 100%** measured by `rules-audit`), violations fixed, dead hack code deleted, each check proven to fire |

Honest reading: a strong model without the skill already does good work when the prompt asks for
prevention. The skill's difference is in the last mile: guards at the last door, checks proven to fire
instead of assumed, and numbers instead of "should be fine". Running these evals also found two bugs in
the tools themselves; both are fixed and covered by tests in `scripts/skill-scripts.test.mjs`.

## What is inside

```
skills/engineering-excellence/
  SKILL.md                     the method, loaded when the skill triggers
  scripts/                     trust-audit, rules-audit, ratchet, prove-it-fires
  references/
    project-baseline.md        first-session audit, tool map per ecosystem, greenfield floor
    safeguard-recipes.md       bans + wrappers, boundaries, types, DB constraints, regression tests
    lint-rule-authoring.md     custom rules in ast-grep, Semgrep and ESLint, tested with the past mistake
    verification-kit.md        feature map, driver CLI, property-based and formal checks
    domains.md                 checklists for frontend, backend, data, integrations, AI, DevOps
    sources.md                 the talk with timestamps, and what was added
  templates/
    verify-skill.template.md   skeleton of a project verification skill
```

## How it relates to other skills

| | This skill | pstack (Lauren Tan's own pack) |
|---|---|---|
| Turns corrections into checks | yes | `/correct` |
| Starts by itself when the situation fits | yes | no, slash commands |
| Measures the repo (trust level, rule coverage, trend) | yes | no |
| Proves a check fires with a bundled tool | `prove-it-fires.mjs` | as a written step |
| Works in | any agent that reads `SKILL.md` | Cursor |

They complement each other. If you use Cursor, try pstack too. `addyosmani/agent-skills` has a
`/constraints` command in the same spirit.

Starting a project from scratch? [project-brief](https://github.com/DevKima/project-brief) asks the owner five
questions once and writes the finish line down; this skill turns each "done when" line into a check.

## Credits

The method comes from Lauren Tan's talk
[All Code Is Slop (Except Mine)](https://www.youtube.com/watch?v=O_zcc6Xl12g) (AI Engineer, 2026). The
tools, recipes and checklists were added here; [sources.md](skills/engineering-excellence/references/sources.md)
lists which is which, with timestamps.

## Contributing

```sh
git config core.hooksPath .githooks      # validator runs before every commit
node --test scripts/validate-skills.test.mjs scripts/skill-scripts.test.mjs
node scripts/validate-skills.mjs         # format, links, secrets, personal paths
```

The README art is generated by `scripts/build-readme-art.mjs`.

## License

[MIT](LICENSE)
