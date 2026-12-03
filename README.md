# engineering-excellence

A skill for AI coding agents (Claude Code, Codex and any agent that reads the `SKILL.md` format) that
makes every mistake an agent makes become a type, lint rule, test, database constraint or better API, so
the same mistake cannot come back. It also covers the first session in a project, architecture
boundaries, self-verification and code review.

Based on Lauren Tan's talk [All Code Is Slop (Except Mine)](https://www.youtube.com/watch?v=O_zcc6Xl12g)
(AI Engineer, 2026). Her argument: you trust agents by improving the environment they work in, not by
writing longer instructions. The skill turns that into a working method:

- **Where each fix goes**: codebase first, then static checks, then verification, and only then a line of prose.
- **Defect to safeguard**: find the root cause, pick the lowest layer that can block it, write the check, and watch it fail on the original bug before trusting it.
- **Project baseline**: what to look at in the first session in a repo, and the minimum setup for a new project.
- **Verification**: the agent runs the real app and attaches evidence (output, screenshots, diagrams) instead of saying "should work".

It works with any language or framework, uses the tools the project already has, and only suggests new
ones when something is missing. What came from the talk and what was added:
[sources.md](skills/engineering-excellence/references/sources.md).

## Install

Claude Code, available in every project (user level):

```sh
git clone https://github.com/caiobelatodemartine-cmd/engineering-excellence.git
cp -r engineering-excellence/skills/engineering-excellence ~/.claude/skills/
```

Only in one project: copy the folder to `.claude/skills/` inside that project.
Codex: copy it to `~/.codex/skills/`.

With the [skills CLI](https://github.com/vercel-labs/skills):

```sh
npx skills add caiobelatodemartine-cmd/engineering-excellence --skill engineering-excellence
```

To have agents load it at the start of every project, add a line like this to your global
`~/.claude/CLAUDE.md` (or `AGENTS.md` for Codex):

```markdown
- Starting work in a project, or a bug or correction just happened: load the `engineering-excellence` skill.
```

## What is inside

```
skills/engineering-excellence/
  SKILL.md                      the method (loaded when the skill triggers)
  references/
    project-baseline.md         harness audit, tool map per ecosystem, greenfield setup
    safeguard-recipes.md        lint, boundary, type, database and test recipes
    verification-kit.md         feature map, driver CLI, property-based and formal checks
    domains.md                  checklists for frontend, backend, data, integrations, AI, DevOps
    sources.md                  the talk, with timestamps, and what was added
scripts/validate-skills.mjs     format, link and privacy checks (runs in CI)
```

## Contributing

`scripts/validate-skills.mjs` checks the skill (frontmatter, links, size) and blocks secrets, email
addresses and personal home paths from being published. It runs in CI on every push. To run it locally
before each commit:

```sh
git config core.hooksPath .githooks
node --test scripts/validate-skills.test.mjs
node scripts/validate-skills.mjs
```

## Em português

A `engineering-excellence` ensina o agente de código a transformar cada erro em uma checagem automática
(tipo, regra de lint, teste, restrição no banco) em vez de mais uma linha de instrução, e a provar que o
trabalho funciona rodando o app de verdade. Para instalar, copie `skills/engineering-excellence` para
`~/.claude/skills/`.

## License

[MIT](LICENSE)
