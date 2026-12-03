# Sources

## Primary source

Lauren Tan (poteto), "All Code Is Slop (Except Mine)", AI Engineer, published November 2026, about 17
minutes. https://www.youtube.com/watch?v=O_zcc6Xl12g

What the talk teaches, with approximate timestamps:

| Time | Idea | Where it lives in this skill |
|---|---|---|
| 1:00 | The engineer's job is keeping or raising quality while output grows massively | Goal statement |
| 1:30 | Trust comes from investing in the agent's environment, not from blind faith; low trust loop (agent writes, human verifies) vs high trust loop (agent writes and verifies) | Goal statement, section 6 |
| 2:00 | Inverted pyramid: codebase, static analysis, verification, a little prose, human review | Section 0 |
| 3:00 | Turn every correction into a deterministic check instead of another line in the rules file | Section 4 |
| 3:30 | The codebase is a garden: agents copy workarounds and anti-patterns because they look established | Sections 3 and 5 |
| 5:00 | Anything that needs nuance to use well tends to produce slop; ban it and design better APIs (example: a banned effect hook outside the framework) | Section 5, recipes section 2 |
| 6:00 | Directory structure as context: separate main and renderer folders with imports between them banned by tooling | Section 5, recipes section 3 |
| 7:00 | Agents use Markdown and comments to justify not doing the right thing, and over-rotate on small corrections | Section 7 |
| 7:30 | Case study: quick-fix timers spread through a codebase with justifying comments and hurt performance | Section 3, step 5 |
| 8:30 | Ban most comments: they go stale, nobody reads them, they are escape hatches, they are not enforceable | Section 7 |
| 9:00 | Lint messages that tell the agent to fix the root cause; every correction becomes a check or a design change | Section 4, recipes section 1 |
| 9:40 | Review shrinks to verification artifacts: videos, screenshots, diagrams | Section 6, verification kit section 4 |
| 10:00 | Runtime verification with a feature map and a reusable driver CLI | Verification kit sections 2 and 3 |
| 10:50 | Formal verification (model checking user flows, proofs for a virtualization library) and property-based UI tests, as one more layer | Verification kit sections 5 and 6 |
| 12:00 | Most tokens go to verification; old techniques became affordable because agents make them cheap | Section 6 |
| 13:00 | Statecharts to check that the agent understood the intent | Verification kit section 7 |
| 13:30 | Reported results: very high PR volume, low and stable revert rate, performance improved | (context only) |
| 15:00 | Before automating: lint to block new occurrences, clean old patterns, make verification strong; automating a sloppy inner loop produces more slop | Sections 4 and 8 |

## Added for this skill (not from the talk)

The talk covers the environment layer. The request for this skill asked for a universal methodology, so
these parts were added from general engineering practice:

- Project baseline and harness audit, greenfield floor, tool map per ecosystem.
- The defect-to-encoding table, ratchets, the "prove the safeguard fires" step, the guardrails ledger.
- Type design, database constraints, API design patterns that remove bug classes.
- Domain checklists for frontend, backend, databases, integrations, AI features, infrastructure, security, refactoring.
- Report format and red-flag table.
- Bundled tools: `trust-audit.mjs` (trust level, weeds, prose debt, fix hotspots, trend), `rules-audit.mjs` (rule to enforcer coverage), `ratchet.mjs` (language-agnostic baseline that only shrinks), `prove-it-fires.mjs` (inject, fail, restore, pass), plus the lint rule authoring guide and the verification skill template.

## Related work

Lauren Tan publishes her own skill pack, pstack (github.com/cursor/plugins, folder `pstack`), with slash
commands such as `/correct` and `/create-verification-skill`. This skill does not copy it. It is built to
complement it: it triggers on its own in any agent that reads `SKILL.md`, it is stack-agnostic, and it
ships runnable tools that measure and enforce instead of procedures only. If you use Cursor, try both.

Wording in this skill is original. Short phrases quoted from the talk are attributed to it.
