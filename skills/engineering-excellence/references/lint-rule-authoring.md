# Writing your own lint rules

Contents
1. When a custom rule is worth it
2. Pick the engine
3. ast-grep: one YAML file, any language
4. Semgrep: patterns with exclusions
5. ESLint: a local rule in the repo
6. Test the rule with the past mistake
7. Rollout without a flood

Config rules (`no-restricted-imports`, `banned-api`) cover most needs: see safeguard-recipes.md first.
Write a custom rule when the mistake has a shape that a name or an import cannot capture: a call with a
specific argument, a missing option, a pattern inside a specific folder. Snippets show the shape; check
the installed tool's docs for exact options.

## 1. When a custom rule is worth it

Worth it when all three are true:
- The mistake happened at least twice, or once with a serious cost.
- It has a syntactic shape (you can describe it as code, not as intent).
- The correct alternative exists and can be named in the message.

Not worth it when the mistake is about intent or naming taste. Those stay as review or prose.

## 2. Pick the engine

| Need | Engine |
|---|---|
| Any language, structural pattern, zero JS knowledge | ast-grep |
| Pattern plus "unless this other pattern" exclusions, security sinks | Semgrep |
| JS/TS rule that needs scope, types or autofix inside an existing ESLint setup | ESLint local rule |
| Python import or call bans | ruff `banned-api`; structural cases: ast-grep or Semgrep |
| Go / Rust banned calls | forbidigo / clippy `disallowed_methods`; structural cases: ast-grep |

## 3. ast-grep: one YAML file, any language

```yaml
# sgconfig.yml
ruleDirs: [lint-rules]
testConfigs:
  - testDir: lint-rules/tests
```

```yaml
# lint-rules/no-zero-timeout.yml
id: no-zero-timeout
language: TypeScript
severity: error
message: A zero-delay timer hides an ordering bug. Fix the order in the caller, or use the framework scheduler in src/framework/schedule.ts.
rule:
  pattern: setTimeout($FN, 0)
files:
  - src/**
```

```yaml
# lint-rules/tests/no-zero-timeout-test.yml
id: no-zero-timeout
valid:
  - setTimeout(poll, 1000)
invalid:
  - setTimeout(() => render(), 0)
```

Run `ast-grep scan` in CI and `ast-grep test` for the rule tests.

## 4. Semgrep: patterns with exclusions

```yaml
rules:
  - id: http-call-without-timeout
    languages: [python]
    severity: ERROR
    message: Calls without a timeout hang the worker when the provider stalls. Use app.http.client, or pass timeout=.
    patterns:
      - pattern: requests.$METHOD(...)
      - pattern-not: requests.$METHOD(..., timeout=$T, ...)
```

## 5. ESLint: a local rule in the repo

```js
// eslint-rules/no-zero-timeout.js
export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      zeroTimeout: "A zero-delay timer hides an ordering bug. Fix the order in the caller, or use schedule() from src/framework.",
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        const [, delay] = node.arguments;
        if (node.callee.type === "Identifier" && node.callee.name === "setTimeout" && delay?.type === "Literal" && delay.value === 0) {
          context.report({ node, messageId: "zeroTimeout" });
        }
      },
    };
  },
};
```

```js
// eslint.config.js
import noZeroTimeout from "./eslint-rules/no-zero-timeout.js";

export default [
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { local: { rules: { "no-zero-timeout": noZeroTimeout } } },
    rules: { "local/no-zero-timeout": "error" },
  },
];
```

## 6. Test the rule with the past mistake

The `invalid` cases are the real code that caused the incident, trimmed. The `valid` cases are the
correct alternative and the nearest legitimate use, so the rule does not overreach.

```js
// eslint-rules/no-zero-timeout.test.js
import { RuleTester } from "eslint";
import rule from "./no-zero-timeout.js";

new RuleTester().run("no-zero-timeout", rule, {
  valid: ["setTimeout(poll, 1000)", "schedule(render)"],
  invalid: [{ code: "setTimeout(() => render(), 0)", errors: [{ messageId: "zeroTimeout" }] }],
});
```

RuleTester plugs into the test runner's `describe`/`it` (Vitest, Jest, Mocha). With another runner,
assign `RuleTester.describe` and `RuleTester.it` first. Then prove the rule fires on the real codebase
with `scripts/prove-it-fires.mjs` (probe mode), not only in its unit test.

## 7. Rollout without a flood

1. Run the rule once in report mode and count hits.
2. Few hits: fix them in the same change and turn the rule on as an error.
3. Many hits: turn it on as an error for new code with a baseline (`scripts/ratchet.mjs`, ESLint bulk suppressions, or the tool's baseline file), then burn the baseline down.
4. Shorten the matching line in AGENTS.md to point at the rule, so prose and enforcer never disagree. `scripts/rules-audit.mjs` shows which lines still have no enforcer.
