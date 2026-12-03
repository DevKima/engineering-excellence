# Domain checklists

Contents
1. Frontend
2. Backend and APIs
3. Databases
4. External integrations
5. AI-powered features
6. Infrastructure and DevOps
7. Security (all domains)
8. Refactoring and maintenance

Each line pairs a recurring failure with the safeguard that prevents it. Use the ones that apply; the
project's own conventions win.

## 1. Frontend

| Failure | Safeguard |
|---|---|
| Effects used for derived state, render loops, stale closures | Ban the raw API in product code, provide subscription and data hooks (safeguard-recipes section 2) |
| Missing loading, empty, error states | Typed state unions; verify each state on screen with screenshots |
| UI blocked by heavy work on the main thread | Boundary rule keeping heavy modules out of UI code; performance budget in CI |
| Layout breaks on mobile | Screenshot at a narrow width as part of verification |
| Inaccessible controls | Lint for accessibility (jsx-a11y or equivalent); driver selects by role and name, so missing names fail fast |
| Hard-coded colors and spacing drift from the design system | Lint or stylelint rule against literal values outside the token files |
| Server data shaped differently than the UI assumes | Shared schema or generated types from the API contract |

## 2. Backend and APIs

| Failure | Safeguard |
|---|---|
| Unvalidated input reaches business logic | Schema parse at the edge for body, query, params, headers, webhooks, queue messages |
| Missing authorization on a new route | Deny by default: routes require an explicit policy; test that an anonymous and a wrong-tenant call fail |
| Duplicate side effects on retry (double charge, double email) | Idempotency key with a unique constraint; handlers safe to replay |
| Errors swallowed or leaked to clients | One error envelope; lint against empty catch blocks; internal details never in responses |
| Unbounded queries and payloads | Pagination required by the API helper; size limits at the edge |
| Contract drift between server and clients | Versioned contract (OpenAPI, GraphQL schema, protobuf) checked in CI |
| Slow external calls hang requests | One HTTP client with timeouts and retries; raw clients banned |

## 3. Databases

| Failure | Safeguard |
|---|---|
| Invalid or orphan rows | NOT NULL, CHECK, UNIQUE, FK constraints in migrations |
| Data from one tenant visible to another | Tenant filter applied in one data-access module or row-level security, plus a cross-tenant test |
| Migration locks production | Expand and contract migrations; constraints added `NOT VALID` then validated; indexes built concurrently |
| N+1 queries | Query count assertion in tests for hot paths; data loader or join |
| Schema and code out of sync | Migrations versioned and applied in CI against a real database |

## 4. External integrations

| Failure | Safeguard |
|---|---|
| Provider response changes shape | Validate every response with a schema; fail loudly with the raw payload logged (minus secrets and personal data) |
| Webhook forged or replayed | Signature verification and an event ID store with a unique constraint |
| Rate limits and outages cascade | Timeouts, retries with backoff and jitter, circuit breaking, a queue for non-urgent work |
| Tests hit the real provider | Recorded fixtures or a fake behind the same interface; one opt-in smoke test against the sandbox |
| Credentials in code | Config from environment, secret scanning in CI |

## 5. AI-powered features

| Failure | Safeguard |
|---|---|
| Model output trusted as valid data | Structured output with a schema; parse and reject invalid responses; retry with the validation error |
| Prompt injection through retrieved content or user files | Treat all model input and output as untrusted; tools run with least privilege; destructive actions need confirmation |
| Silent quality regressions after a prompt or model change | An eval set with graded cases run before shipping prompt or model changes |
| Runaway cost or latency | Token and time budgets per request; caching of stable prompt prefixes; alerts on spend |
| Invented facts reach users | Grounding in retrieved sources with citations; refusal path when sources are missing |
| Personal data sent to providers without need | Redaction before the call; data processing documented |

## 6. Infrastructure and DevOps

| Failure | Safeguard |
|---|---|
| Works locally, breaks in CI or production | Same versions pinned (lockfiles, runtime version files, container images by digest where practical) |
| Manual changes drift from config | Infrastructure as code; changes only through reviewed commits |
| Broken deploys reach users | Required CI checks, staged rollout or preview environments, health checks, one-command rollback |
| Secrets in logs, images or repos | Secret store, scanning in CI and on push, build args never carrying secrets |
| Nobody notices failures | Error tracking and alerts on the signals users feel (errors, latency, failed jobs) |

## 7. Security (all domains)

- Secrets never in the repository, logs, error messages, screenshots or agent briefings; refer to them by variable name. A committed secret is compromised: rotate it, removing the file does not clean history.
- Validate at every trust boundary; encode or escape at every output sink; parameterize every query.
- Authorization checked server-side on every path; deny by default.
- Least privilege for services, tokens, CI jobs and agent tools.
- Dependencies: lockfile committed, audit in CI, new dependencies are a decision (maintenance, license, size).
- Personal data: collect the minimum, keep it out of logs, know where it is stored and for how long.
- Prefer a mechanism (middleware, wrapper, lint rule, CI scan) over a reminder for each item above.

## 8. Refactoring and maintenance

- Characterize first: tests that pin current behavior before moving code.
- One kind of change per commit: move, then rename, then change behavior, never all at once.
- When replacing a pattern, add the lint rule that blocks the old one in the same change, then migrate call sites (ratchet if many).
- Delete dead code and stale docs instead of commenting them out; history keeps them.
- Refactors unrelated to the current task go in a separate proposal, not inside a feature diff.
