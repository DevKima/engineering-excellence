# Verification kit: how an agent proves its own work

Contents
1. Verification ladder
2. Feature map
3. Driver CLI
4. Artifacts for review
5. Property-based testing
6. Formal methods: when they pay
7. Checking intent with statecharts
8. Budget and stopping rule

## 1. Verification ladder

Climb only as high as the risk requires, but never stop at "it compiles".

| Level | Proves | Typical cost |
|---|---|---|
| Typecheck, lint, build | Code is well-formed and follows the encoded rules | Seconds |
| Unit and integration tests | Specified behavior holds for chosen examples | Seconds to minutes |
| Runtime check | The real app does the thing for a real user path | Minutes |
| Property-based tests | Behavior holds for generated inputs, including ones nobody imagined | Minutes |
| Model checking or proofs | An invariant holds for every interleaving or input in the model | Hours to days, rare |

Runtime means the actual artifact: the dev server in a browser, the packaged app, the deployed endpoint,
the CLI with real arguments, the row in the database after the write. A mocked happy path is not runtime
verification.

## 2. Feature map

A site map of the product from the user's point of view. It gives agents and humans the same vocabulary,
so "the thing in the left sidebar" has a name, a route and a way to check it.

Keep it in the project-local verification skill or the agent instruction folder, short enough to read in
one go:

```markdown
| Feature | Where (route / screen / command) | How to reach it | Proof it works | Driver command |
|---|---|---|---|---|
| Sign in | /login | open app logged out | lands on /dashboard, avatar visible | app login --user demo |
| Create invoice | /invoices/new | Dashboard > Invoices > New | row appears in list, total matches lines | app invoice create --lines 2 |
| Export CSV | Invoices toolbar | Invoices > Export | file downloads, header row matches spec | app invoice export --out tmp/x.csv |
```

Update it in the same change that adds, removes or renames a feature. A map that drifts from the product
is worse than none, so make drift visible: a test or script that checks every route in the map still exists
is a cheap safeguard.

## 3. Driver CLI

Instead of improvising clicks and selectors on every task, give agents a small, tested command set that
drives the app. Reuse saves tokens and removes flakiness that comes from ad hoc scripts.

Shape (names are examples):

```
app start                         # boot the app in a known state, print URL and PID
app reset --fixture demo          # seed deterministic data
app click --role button --name "Settings"   # accessible-name selectors survive restyling
app fill --label "Email" --value demo@example.com
app snapshot                      # accessibility tree or DOM summary as text
app screenshot out/settings.png
app logs --since 30s              # console and server errors since the last action
app stop                          # stop only what app start launched
```

Rules:
- Built on what the project already has (Playwright, the DevTools protocol, the framework's test driver, an HTTP client, the CLI itself).
- Selects by role and accessible name, not by CSS class.
- Fails loudly with a readable message; exits non-zero on error.
- Covered by its own small test so the driver does not rot.
- Writes screenshots and logs to an ignored folder, never the repo root.

For backend-only projects the "driver" is a script of real requests against a local instance plus queries
that check the stored result. For CLIs it is the CLI with fixtures.

A project-local verification skill can bundle the feature map and the driver usage, so every agent on the
project finds them automatically.

## 4. Artifacts for review

Reviewers judge evidence. Attach what proves the success criteria:

- Commands run and their real output (trimmed to the relevant lines).
- Screenshots of the states that matter: default, empty, loading, error, mobile width.
- A short screen recording for flows with motion or several steps.
- Before and after numbers for performance work, measured the same way twice.
- A state or sequence diagram for logic changes, compared with the request.
- For safeguards: the failing run on the defect, then the passing run.

Never describe an artifact you did not produce. If something could not be verified (missing credentials,
device, paid API), say exactly what and give the command the owner can run.

## 5. Property-based testing

Write a property ("for every valid input, X holds") and let the library generate hundreds of inputs and
shrink a failure to the smallest case.

Good properties:
- Round trip: `parse(format(x)) == x` (serializers, URL builders, money formatting).
- Invariant: totals never negative, a sorted list stays sorted, permissions never grow after a downgrade.
- Model comparison: the optimized implementation matches a simple slow one.
- State machine: random sequences of user actions never reach an invalid state (also works for UIs).

Libraries: fast-check (JS/TS), Hypothesis (Python), proptest (Rust), jqwik (JVM), rapid (Go), FsCheck (.NET).
Pin a failing seed as a regular regression test once found.

## 6. Formal methods: when they pay

Agents make writing specs and proofs much cheaper, which moves some formal work from "never" to
"sometimes". Worth it when a bug is expensive and hard to test:

- Distributed or multi-device flows (sync, notifications, retries, leader election): model in TLA+ and model-check with TLC, or use Alloy for structure and relations.
- Concurrency in a core library (queues, schedulers, virtualization, caches).
- Algorithms with crisp invariants where a counterexample is a real bug: proof assistants such as Lean, or verification-aware languages such as Dafny.

Keep the model small and focused on one property. Treat it as one more layer: the code can still diverge
from the model, so keep tests too.

## 7. Checking intent with statecharts

Misunderstood intent survives every test the agent writes, because the agent tests its own
misunderstanding. Before building non-trivial flows, write the behavior as states and transitions from the
user's point of view and compare with the request:

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Submitted: submit (valid)
  Draft --> Draft: submit (invalid) / show field errors
  Submitted --> Approved: approve
  Submitted --> Draft: request changes
  Approved --> [*]
```

Ask: is every state reachable and leavable? What happens on retry, refresh, back button, second tab,
expired session? Attach the diagram to the report when the flow changed; it is faster to review than code.

## 8. Budget and stopping rule

Verification is where most effort should go, but open-ended checking wastes money. Cover the success
criteria and the riskiest states, fix everything found in one batch, verify once more, stop. Report what
was covered and what was not.
