# Safeguard recipes

Contents
1. Anatomy of a good safeguard message
2. Ban a nuanced API and ship a wrapper
3. Enforce boundaries between layers or processes
4. Types that make wrong states unrepresentable
5. Data integrity in the database
6. Regression tests that pin the bug
7. Ratchets for existing violations
8. Prove the safeguard fires
9. API design that removes whole bug classes
10. Guardrails ledger

Snippets show the shape. Config keys move between major versions, so confirm against the installed
version's docs before pasting. Paths like `src/framework/` are examples; use the project's real layout.

## 1. Anatomy of a good safeguard message

The message is the instruction the next agent will read at the exact moment it matters. It should say:
what is wrong, why it hurts, what to do instead, and where to read more.

WRONG: `"useEffect is not allowed"`
RIGHT: `"useEffect is banned in product code: it causes render loops and stale closures. Derive the value during render, or use useSubscription() from src/framework. Rationale: docs/adr/012."`

A bare "forbidden" invites a workaround that dodges the rule. A message that names the root cause and the
alternative makes the right fix the easiest one.

## 2. Ban a nuanced API and ship a wrapper

ESLint (flat config):

```js
// eslint.config.js
export default [
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/framework/**"], // the wrapper itself may use the raw API
    rules: {
      "no-restricted-imports": ["error", {
        paths: [{
          name: "react",
          importNames: ["useEffect"],
          message: "Banned in product code (render loops, stale closures). Use useSubscription() from src/framework or derive during render.",
        }],
      }],
      "no-restricted-syntax": ["error", {
        selector: "CallExpression[callee.property.name='useEffect']",
        message: "React.useEffect is banned in product code. Use useSubscription() from src/framework.",
      }],
    },
  },
];
```

Python (ruff):

```toml
[tool.ruff.lint]
extend-select = ["TID251"]

[tool.ruff.lint.flake8-tidy-imports.banned-api]
"requests".msg = "Use app.http.client: it sets timeouts, retries and tracing that raw requests calls forget."
"datetime.datetime.now".msg = "Inject the clock (app.clock.now) so tests control time and timezones stay explicit."
```

Rust (`clippy.toml`):

```toml
disallowed-methods = [
  { path = "std::thread::sleep", reason = "Blocks the executor. Use tokio::time::sleep or the injected clock." },
]
```

Go (golangci-lint v2 shown; v1 used `linters-settings` and `p:`):

```yaml
version: "2"
linters:
  enable: [forbidigo]
  settings:
    forbidigo:
      forbid:
        - pattern: ^time\.Sleep$
          msg: "Sleeping to fix ordering hides a race. Wait on a channel or use the injected clock."
```

.NET (`BannedSymbols.txt` with Microsoft.CodeAnalysis.BannedApiAnalyzers):

```
P:System.DateTime.Now;Use IClock.Now so tests control time
```

Typical candidates for a ban plus wrapper: effects and subscriptions, raw timers used to fix ordering,
raw SQL string building, raw HTTP to internal services, direct env var reads, `Date.now()` or `random` in
domain code, global mutable singletons, manual locking, `dangerouslySetInnerHTML` or `eval`.

## 3. Enforce boundaries between layers or processes

Directory names carry the rule; a tool enforces it.

dependency-cruiser:

```js
// .dependency-cruiser.cjs
module.exports = {
  forbidden: [
    {
      name: "renderer-not-to-main",
      severity: "error",
      comment: "Renderer code must not import main-process code (blocks the UI thread). Talk through shared/ipc.",
      from: { path: "^src/electron-renderer" },
      to: { path: "^src/electron-main" },
    },
    { name: "no-circular", severity: "error", from: {}, to: { circular: true } },
  ],
};
```

ESLint only, per directory:

```js
{
  files: ["src/electron-renderer/**"],
  rules: {
    "no-restricted-imports": ["error", { patterns: [{
      group: ["**/electron-main/**"],
      message: "Renderer cannot import main-process code. Send a message through shared/ipc.",
    }] }],
  },
}
```

Python (import-linter, in `.importlinter` or `pyproject.toml`):

```ini
[importlinter]
root_package = app

[importlinter:contract:layers]
name = Layers point inward
type = layers
layers =
    app.api
    app.services
    app.domain

[importlinter:contract:pure-domain]
name = Domain has no I/O
type = forbidden
source_modules =
    app.domain
forbidden_modules =
    sqlalchemy
    httpx
```

JVM (ArchUnit):

```java
@ArchTest
static final ArchRule domainIsFrameworkFree =
    noClasses().that().resideInAPackage("..domain..")
        .should().dependOnClassesThat().resideInAPackage("org.springframework..")
        .because("domain rules must be testable without a container");
```

Go gets a boundary for free: code under `internal/` cannot be imported from outside its parent tree.
Rust: keep items `pub(crate)` unless another crate truly needs them.

## 4. Types that make wrong states unrepresentable

```ts
// Mixed-up IDs become compile errors
type UserId = string & { readonly __brand: "UserId" };
type OrgId = string & { readonly __brand: "OrgId" };

// A state that cannot be "loading and failed" at once
type Load<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ok"; data: T }
  | { status: "error"; error: AppError };

// Exhaustive handling: adding a status breaks every switch that forgot it
function assertNever(x: never): never { throw new Error(`Unhandled: ${JSON.stringify(x)}`); }
```

Turn on what the language offers: TypeScript `strict`, `noUncheckedIndexedAccess`, lint
`switch-exhaustiveness-check` and `no-explicit-any`; mypy or pyright strict; Kotlin and C# nullability;
Rust and Swift enums with exhaustive matches. Parse external input once at the edge into these types
("parse, don't validate"), so the rest of the code never sees raw data.

## 5. Data integrity in the database

Rules the data must always obey belong in the database, because every writer (app, script, migration,
another service, a future agent) goes through it.

```sql
ALTER TABLE orders ADD CONSTRAINT orders_total_nonnegative CHECK (total_cents >= 0);
ALTER TABLE memberships ADD CONSTRAINT memberships_user_org_unique UNIQUE (user_id, org_id);
```

On large live PostgreSQL tables add the constraint as `NOT VALID`, then `VALIDATE CONSTRAINT` in a
separate step, and build unique indexes `CONCURRENTLY`, so writes are not locked. Clean violating rows
first, or the validation fails. Keep every change in a versioned migration, never a manual console edit.

## 6. Regression tests that pin the bug

- Write the test **before** the fix and watch it fail for the reported reason. A test that passes before the fix does not test the bug.
- Put it at the lowest level that reproduces the defect: unit if the logic is local, integration if it lives in the wiring, end-to-end only when the bug exists only there.
- Name it after the behavior, not the ticket: `rejects_duplicate_payment_with_same_idempotency_key`.
- For input-dependent bugs, add a property-based test next to it so the neighbors of the failing input are covered too.

## 7. Ratchets for existing violations

When a new rule finds hundreds of old violations, do not disable it and do not stop the task to fix
everything. Block new occurrences now and make the old count only go down:

- Tool-native baselines: ESLint bulk suppressions (`eslint-suppressions.json`, recent ESLint 9.x), PHPStan baseline, detekt baseline, Betterer for TypeScript, per-file ignores listed in one place.
- Generic: a CI script counts occurrences and fails if the number is above the committed baseline; whoever lowers it updates the baseline in the same PR.

Then schedule the cleanup, worst offenders first, because each remaining old occurrence still teaches
agents the wrong pattern.

## 8. Prove the safeguard fires

| Safeguard | How to see it fail |
|---|---|
| Lint config rule | Create a temporary file with the violation, run the linter on it, expect a non-zero exit and your message, delete the file |
| Custom lint rule | Rule tester with `valid` and `invalid` cases (the original defect is an `invalid` case) |
| Type rule | A type-test file with `@ts-expect-error` (or the language equivalent) on the wrong usage, checked in CI |
| Boundary rule | Add the forbidden import on a scratch branch, run the tool, expect failure |
| DB constraint | Test that inserting the invalid row raises the constraint error |
| Regression test | Revert the fix locally, run the test, expect failure for the original reason |
| CI gate | Confirm the check is required for merge in the repo settings, not just present |

Report the evidence: the failing command and its message, then the passing run.

## 9. API design that removes whole bug classes

- **Required parameters over optional flags**: `send(email, { idempotencyKey })` with the key required, not optional.
- **Inject time, randomness and IDs**: domain code takes a clock and an ID generator, so tests are deterministic and timezone bugs surface.
- **One door for side effects**: all outbound HTTP through one client (timeouts, retries, tracing); all DB access through one module (tenant filter applied there, not at every call site).
- **Return errors as values** where the language allows (`Result`, tagged unions), so callers must handle them.
- **Idempotency by construction**: unique keys for operations that may be retried (payments, webhooks, jobs), enforced by a unique constraint.
- **Secure by default**: the easy path escapes output, parameterizes queries, checks authorization; the unsafe path has a long, greppable name and a lint rule.

## 10. Guardrails ledger

Optional. Useful when several agents work on the same repo, because it shows which mistakes are already
handled by machines. One line per safeguard:

```
| Date | Defect (symptom) | Root cause | Layer | Safeguard | Proof it fired |
|---|---|---|---|---|---|
| 2026-12-03 | UI froze on tab switch | renderer imported main-process module | static | dependency-cruiser rule renderer-not-to-main | scratch import failed with rule message |
```

Keep it short and factual. It is a record, not a place to explain workarounds.
