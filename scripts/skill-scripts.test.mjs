// Behavior tests for the scripts bundled with the engineering-excellence skill.
// Run: node --test scripts/skill-scripts.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), "..", "skills", "engineering-excellence", "scripts");
const node = (script, args, cwd) => spawnSync(process.execPath, [join(SCRIPTS, script), ...args], { cwd, encoding: "utf8" });

function repo(files) {
  const root = mkdtempSync(join(tmpdir(), "ee-scripts-"));
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), c);
  }
  return root;
}
const done = (root) => rmSync(root, { recursive: true, force: true });

const garden = {
  "package.json": JSON.stringify({ name: "x", dependencies: { express: "4" } }),
  "AGENTS.md": "- Never import `src/db` from `src/routes`.\n- Do not use `setTimeout` to fix ordering.\n- Prefer small, readable functions over clever ones.\n",
  "src/routes/a.js": "import { q } from '../db/store.js';\nexport const r = () => setTimeout(() => q(), 0);\n",
  "src/services/b.js": "export function p(t) {\n  try { return JSON.parse(t); } catch {}\n}\n",
  "src/db/store.js": "export const q = () => [];\n",
};

test("trust-audit finds weeds, prose debt and a low trust level", () => {
  const root = repo(garden);
  try {
    const r = node("trust-audit.mjs", [root, "--json"], root);
    assert.equal(r.status, 0, r.stderr);
    const report = JSON.parse(r.stdout);
    const weed = (n) => report.weeds.find((w) => w.name === n).count;
    assert.equal(weed("timer used as a fix"), 1);
    assert.equal(weed("swallowed error"), 1);
    assert.equal(report.proseDebt.machineCheckableCandidates, 2);
    assert.ok(report.trustLevel <= 1, `level ${report.trustLevel}`);
    assert.equal(report.checks.find((c) => c.id === "ci").status, "missing");
    assert.ok(report.next.length > 0);
  } finally { done(root); }
});

test("trust-audit --save records history and reports the trend", () => {
  const root = repo(garden);
  try {
    node("trust-audit.mjs", [root, "--save"], root);
    const second = node("trust-audit.mjs", [root, "--save"], root);
    assert.match(second.stdout, /Trend since \d{4}-\d{2}-\d{2}: level 0, score 0/);
    assert.equal(JSON.parse(readFileSync(join(root, ".trust-history.json"), "utf8")).length, 2);
  } finally { done(root); }
});

test("rules-audit separates prose-only, enforced and judgment rules", () => {
  const root = repo({ ...garden, ".ratchet.json": JSON.stringify({ rules: [{ name: "t", pattern: "setTimeout\\(", paths: ["src"], max: 1, message: "m" }] }) });
  try {
    const report = JSON.parse(node("rules-audit.mjs", [root, "--json"], root).stdout);
    const byAnchor = (a) => report.items.find((i) => i.anchors.includes(a));
    assert.equal(byAnchor("setTimeout").status, "enforced");
    assert.equal(byAnchor("src/db").status, "prose-only");
    assert.ok(report.items.some((i) => i.status === "judgment"));
    assert.equal(node("rules-audit.mjs", [root, "--strict"], root).status, 1);
  } finally { done(root); }
});

test("ratchet blocks new occurrences and only ever lowers the baseline", () => {
  const root = repo(garden);
  try {
    assert.equal(node("ratchet.mjs", ["init", "--name", "no-timer", "--pattern", "setTimeout\\(", "--paths", "src", "--message", "fix the caller"], root).status, 0);
    assert.equal(node("ratchet.mjs", ["check"], root).status, 0);
    writeFileSync(join(root, "src/services/c.js"), "setTimeout(() => 1, 0);\n");
    const fail = node("ratchet.mjs", ["check"], root);
    assert.equal(fail.status, 1);
    assert.match(fail.stdout, /fix the caller/);
    rmSync(join(root, "src/services/c.js"));
    rmSync(join(root, "src/routes/a.js"));
    node("ratchet.mjs", ["update"], root);
    assert.equal(JSON.parse(readFileSync(join(root, ".ratchet.json"), "utf8")).rules[0].max, 0);
    writeFileSync(join(root, "src/routes/a.js"), "setTimeout(() => 1, 0);\n");
    node("ratchet.mjs", ["update"], root);
    assert.equal(JSON.parse(readFileSync(join(root, ".ratchet.json"), "utf8")).rules[0].max, 0, "update must never raise");
  } finally { done(root); }
});

test("prove-it-fires: proven when the check fails on the probe and passes after", () => {
  const root = repo({ "check.mjs": "import { existsSync } from 'node:fs';\nif (existsSync('bad.txt')) { console.log('BAD FILE FOUND'); process.exit(1); }\n" });
  try {
    const r = node("prove-it-fires.mjs", ["--run", `"${process.execPath}" check.mjs`, "--probe", "bad.txt", "--content", "x", "--expect", "BAD FILE"], root);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /PROVEN/);
    assert.equal(existsSync(join(root, "bad.txt")), false, "probe must be removed");
  } finally { done(root); }
});

test("prove-it-fires: mutation that no check catches is NOT PROVEN and the file is restored", () => {
  const root = repo({ "lib.js": "export const add = (a, b) => a + b;\n", "check.mjs": "process.exit(0);\n" });
  try {
    const r = node("prove-it-fires.mjs", ["--run", `"${process.execPath}" check.mjs`, "--mutate", "lib.js", "--find", "a + b", "--replace", "a - b"], root);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /NOT PROVEN/);
    assert.equal(readFileSync(join(root, "lib.js"), "utf8"), "export const add = (a, b) => a + b;\n");
  } finally { done(root); }
});

test("prove-it-fires refuses to overwrite an existing file", () => {
  const root = repo({ "keep.txt": "important" });
  try {
    const r = node("prove-it-fires.mjs", ["--run", "exit 1", "--probe", "keep.txt", "--content", "x"], root);
    assert.equal(r.status, 2);
    assert.equal(readFileSync(join(root, "keep.txt"), "utf8"), "important");
  } finally { done(root); }
});

test("rules-audit counts a rule that points at an existing enforcer file", () => {
  const root = repo({ "AGENTS.md": "- No timers in `src/`: enforced by `test/no-timers.test.js`.\n", "test/no-timers.test.js": "// scans src\n" });
  try {
    const report = JSON.parse(node("rules-audit.mjs", [root, "--json"], root).stdout);
    assert.equal(report.items.length, 1);
    assert.equal(report.items[0].status, "enforced");
    assert.deepEqual(report.items[0].enforcedBy, ["test/no-timers.test.js"]);
  } finally { done(root); }
});

test("rules-audit recognizes language config files as enforcers (Cargo.toml lints, mypy, prettier)", () => {
  const root = repo({
    "AGENTS.md": "- Never add `unsafe_code` blocks to the crate.\n- Always keep `disallow_untyped_defs` on for new modules.\n",
    "Cargo.toml": "[package]\nname = \"x\"\n\n[lints.rust]\nunsafe_code = \"forbid\"\n",
    "mypy.ini": "[mypy]\ndisallow_untyped_defs = True\n",
  });
  try {
    const report = JSON.parse(node("rules-audit.mjs", [root, "--json"], root).stdout);
    const byAnchor = (a) => report.items.find((i) => i.anchors.includes(a));
    assert.deepEqual(byAnchor("unsafe_code").enforcedBy, ["Cargo.toml"]);
    assert.deepEqual(byAnchor("disallow_untyped_defs").enforcedBy, ["mypy.ini"]);
    assert.equal(report.coverage, 100);
  } finally { done(root); }
});

test("rules-audit does not count a mention as enforcement (false positives seen on real repos)", () => {
  const root = repo({
    "AGENTS.md": [
      "- Never use `lodash` in new code.",
      "- Do not call `legacyFetch()` from components.",
      "- Never use `fork` for this.",
      "| Tool | Never `orchestratorMode` in tables |",
      "- Docs must pass `npm run lint:docs` before merge.",
      "- Never import `moment`; banned by the lint config.",
    ].join("\n") + "\n",
    "package.json": JSON.stringify({ dependencies: { lodash: "4" }, scripts: { lint: "npm run lint:docs && eslint .", "lint:docs": "markdownlint docs" } }),
    ".github/workflows/ci.yml": "jobs:\n  t:\n    steps:\n      # legacyFetch is slow, non-fork only\n      - run: echo legacyFetch\n      - run: npm run lint\n",
    "eslint.config.js": "// moment used to be allowed\nexport default [{ rules: { 'no-restricted-imports': ['error', 'moment'] } }];\n",
  });
  try {
    const report = JSON.parse(node("rules-audit.mjs", [root, "--json"], root).stdout);
    const byAnchor = (a) => report.items.find((i) => i.anchors.includes(a));
    assert.equal(byAnchor("lodash").status, "prose-only", "a dependency is not a ban");
    assert.equal(byAnchor("legacyFetch").status, "prose-only", "a comment or an echo in CI is not a check");
    assert.equal(byAnchor("fork").status, "prose-only", "a word inside a CI comment is not a check");
    assert.equal(report.items.some((i) => i.at.endsWith(":4")), false, "table rows are not rules");
    assert.deepEqual(byAnchor("npm run lint:docs").enforcedBy, ["package.json"], "CI runs lint, lint runs lint:docs");
    assert.deepEqual(byAnchor("moment").enforcedBy, ["eslint.config.js"]);
  } finally { done(root); }
});

test("rules-audit needs a ban, not a mention, in configs and guard-named tests", () => {
  const root = repo({
    "AGENTS.md": "- Never put helpers in `scripts/tmp`.\n- Do not call `retryForever()` in handlers.\n- Never use `oldClient` in new code.\n",
    "scripts/tmp/x.js": "1\n",
    "tsconfig.json": JSON.stringify({ include: ["scripts/tmp/**/*.ts"] }),
    "test/rules.test.js": "import { retryForever } from '../src/x.js';\ntest('retries', () => expect(retryForever()).toBe(1));\n",
    "test/client.guard.test.js": "const offenders = scan('src').filter((f) => f.text.includes('oldClient'));\nexpect(offenders).toHaveLength(0);\n",
  });
  try {
    const report = JSON.parse(node("rules-audit.mjs", [root, "--json"], root).stdout);
    const byAnchor = (a) => report.items.find((i) => i.anchors.includes(a));
    assert.equal(byAnchor("scripts/tmp").status, "prose-only", "a tsconfig include is not a ban");
    assert.equal(byAnchor("retryForever").status, "prose-only", "a feature test that uses the name is not a ban");
    assert.deepEqual(byAnchor("oldClient").enforcedBy, ["test/client.guard.test.js"]);
  } finally { done(root); }
});
