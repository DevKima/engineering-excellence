# Are the rules in AGENTS.md enforced? A sample from the 100 most-starred repos

December 2026. Everything needed to check or redo this is in this folder.

## Result

I drew one rule at random from the agent instruction files of each of 83 popular repositories. 53 of them are
concrete rules a tool could check, and of those **14 are enforced by anything** (CI, lint, a test, a hook, the
type system). That is **26%**, with a 95%
confidence interval of 16% to 40%. About three in four rules that a tool could check are only text the agent may
or may not follow.

| Verdict | Rules |
|---|---|
| Enforced: something in the repo fails when the rule is broken | 14 |
| Not enforced: a tool could check it, nothing does | 39 |
| Judgment: a real rule that needs understanding to check | 19 |
| Not a rule: the line describes how things work | 11 |

Adoption, for context: of the 1,000 most-starred GitHub repositories with commits since October 2026, **469 (47%)**
have an `AGENTS.md` or `CLAUDE.md` at the root.

## Method

1. **Population.** GitHub search, `stars:>15000 pushed:>2026-10-01`, sorted by stars, first 1,000 results
   ([scripts/find.mjs](scripts/find.mjs)). A GraphQL query checked each root for `AGENTS.md`, `CLAUDE.md`,
   `.github/copilot-instructions.md`, `.cursorrules` and `GEMINI.md`.
2. **Sample.** The 100 most-starred repositories with a root `AGENTS.md` or `CLAUDE.md`, with no hand filtering
   ([repos.json](repos.json) lists them with the commit audited). Sparse, shallow clones at that commit
   ([scripts/clone.sh](scripts/clone.sh)).
3. **Candidate rules.** `rules-audit.mjs` from this repository listed, in every instruction file of each repo, the
   directive lines (never, always, must, avoid, prefer...) that name something concrete: a path, an identifier,
   a command, a config key. 83 of the 100 repositories had at least one.
4. **Draw.** One rule per repository, uniformly at random with a fixed seed ([scripts/draw.mjs](scripts/draw.mjs)),
   so no single large repository dominates.
5. **Judgment.** Four AI agents (Claude), 20 or 21 rules each, followed the written brief in
   [judge-brief.md](judge-brief.md). They did not see the tool's verdict. Each looked at what CI runs, followed it
   into scripts, lint configs, type configs and tests, and wrote a verdict with `file:line` evidence. Every verdict
   and its evidence is in [rules.json](rules.json). They were spot-checked, not reviewed one by one by a person:
   check the evidence before quoting a single case.
6. **Numbers** ([scripts/tally.mjs](scripts/tally.mjs)): share enforced among enforced plus not enforced, Wilson
   95% interval.

## How good is `rules-audit` at this?

The same 53 rules give a direct measure of the bundled tool against the judged verdicts:

| | Judged enforced | Judged not enforced |
|---|---|---|
| Tool says enforced | 5 | 5 |
| Tool says prose only | 9 | 34 |

It agrees on 74% of rules. When it says enforced it is right half of the time, and it finds about a third of the
rules that really are enforced. The tool is a fast list of where to look, not a verdict: confirm each line by
reading the check, then prove it with `prove-it-fires.mjs`.

Running the tool on these repositories also exposed defects in the tool itself. The first version counted any
mention as enforcement (a word in a CI comment, a dependency in `package.json`, a folder in a `tsconfig`) and
reported 57% coverage for the same repositories. Each case is now a regression test in
`scripts/skill-scripts.test.mjs`.

## Limits

- 53 rules is a small sample; the interval is wide. The direction (most rules are not enforced) holds at either end.
- One rule per repository. Repositories with hundreds of rules weigh as much as those with five.
- Only rules that name something concrete were drawn. Rules written in general terms were not sampled.
- Judges had a budget of about 10 lookups per rule and could not see GitHub settings (branch protection, required
  reviews) or CI that lives in another repository. Both would only move rules from not enforced to enforced, so the
  true share could be somewhat higher.
- Some files are rule packs meant for other projects or vendored copies; their rules were judged as they stand in
  the repository.

## Reproduce

```sh
mkdir work && cd work
node ../scripts/find.mjs                 # candidates.json, sample.json (needs an authenticated gh)
xargs -P 6 -n 1 ../scripts/clone.sh < <(node -e 'console.log(require("./sample.json").map(r=>r.full).join("\n"))')
node ../scripts/audit.mjs                # results.json
node ../scripts/draw.mjs                 # picks.json and four judge batches
# judge each batch with judge-brief.md, write judge/out-N.json, then:
node ../scripts/tally.mjs
```

Star counts and default branches move; [repos.json](repos.json) pins the commits used here.
