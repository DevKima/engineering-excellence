#!/usr/bin/env node
// Trust audit: how far can an agent be trusted in this repository?
// Scores the guardrails that exist (types, lint, tests, CI gate, boundaries, schemas, secrets,
// verification), counts "weeds" agents would copy, measures prose debt in agent instruction files,
// and mines git history for recurring fixes. Read-only. No dependencies. Node 18+.
//
// Usage: node trust-audit.mjs [repoPath] [--json] [--save]
//   --save  append this run to .trust-history.json in the repo and print the trend since the last run
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join, relative, resolve, sep } from "node:path";

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const root = resolve(args.find((a) => !a.startsWith("--")) ?? ".");

const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", "out", ".next", ".nuxt", "coverage", "vendor", ".venv", "venv", "__pycache__", "target", ".gradle", ".dart_tool", ".turbo", ".cache", ".overclock-app"]);
const SOURCE_EXT = new Set([".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts", ".vue", ".svelte", ".py", ".go", ".rs", ".java", ".kt", ".cs", ".dart", ".rb", ".php", ".swift"]);
const MAX_BYTES = 512 * 1024;
const GENERATED = /(^|\/)(generated|gerad[oa]s?|__generated__|gen)\/|\.(g|freezed|gr|pb|min)\.[a-z]+$|\.d\.ts$|_pb2\.py$/i;

// ---------- file inventory ----------
function gitFiles() {
  try {
    const top = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (resolve(top) !== root) return null;
    const out = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
    return out.split("\0").filter(Boolean);
  } catch {
    return null;
  }
}
function walk(dir, acc = []) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
  for (const e of entries) {
    if (SKIP_DIRS.has(e.name)) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) walk(full, acc);
    else if (e.isFile()) acc.push(relative(root, full).split(sep).join("/"));
  }
  return acc;
}
const tracked = gitFiles();
const isGit = tracked !== null;
const files = (tracked ?? walk(root)).filter((f) => !f.split("/").some((p) => SKIP_DIRS.has(p)));
const has = (re) => files.some((f) => re.test(f));
const find = (re) => files.filter((f) => re.test(f));
const read = (f) => {
  try {
    const p = join(root, f);
    if (statSync(p).size > MAX_BYTES) return "";
    return readFileSync(p, "utf8");
  } catch { return ""; }
};
const readAll = (re) => find(re).map(read).join("\n");
const stripJsonComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");

// ---------- stack ----------
const pkgFiles = find(/(^|\/)package\.json$/);
const pkgs = pkgFiles.map((f) => { try { return JSON.parse(read(f)); } catch { return {}; } });
const deps = new Set(pkgs.flatMap((p) => Object.keys({ ...p.dependencies, ...p.devDependencies, ...p.peerDependencies })));
const scripts = Object.assign({}, ...pkgs.map((p) => p.scripts ?? {}));
const pyproject = readAll(/(^|\/)(pyproject\.toml|setup\.cfg|requirements[^/]*\.txt)$/);

const stack = [];
if (pkgFiles.length || has(/\.(m|c)?[jt]sx?$/)) stack.push(has(/(^|\/)tsconfig[^/]*\.json$/) || has(/\.(m|c)?tsx?$/) ? "TypeScript" : "JavaScript");
if (pyproject || has(/\.py$/)) stack.push("Python");
if (has(/(^|\/)go\.mod$/)) stack.push("Go");
if (has(/(^|\/)Cargo\.toml$/)) stack.push("Rust");
if (files.some((f) => /(^|\/)(pom\.xml|build\.gradle(\.kts)?)$/.test(f) && !/(^|\/)(android|ios|macos|linux|windows)\//.test(f))) stack.push("JVM");
if (has(/\.csproj$/)) stack.push(".NET");
if (has(/(^|\/)pubspec\.yaml$/)) stack.push("Dart/Flutter");
if (has(/(^|\/)Gemfile$/)) stack.push("Ruby");
if (has(/(^|\/)composer\.json$/)) stack.push("PHP");
const compiled = stack.some((s) => ["Go", "Rust", "JVM", ".NET", "Dart/Flutter"].includes(s));

// ---------- checks ----------
const checks = [];
const add = (id, layer, label, status, evidence, fix) => checks.push({ id, layer, label, status, evidence, fix });

// Types
{
  const tsconfigs = find(/(^|\/)tsconfig[^/]*\.json$/);
  const strictTs = tsconfigs.some((f) => /"strict"\s*:\s*true/.test(stripJsonComments(read(f))));
  const pyStrict = /strict\s*=\s*true|typeCheckingMode\s*=\s*"strict"|\[tool\.mypy\]|\[tool\.pyright\]/.test(pyproject) || has(/(^|\/)(mypy\.ini|pyrightconfig\.json)$/);
  if (strictTs || (compiled && !tsconfigs.length && !pyproject)) add("types", "static", "Strict types", "present", strictTs ? "tsconfig strict: true" : `compiled language (${stack.join(", ")})`);
  else if (tsconfigs.length || pyStrict) add("types", "static", "Strict types", "partial", tsconfigs.length ? "tsconfig without strict: true" : "type checker configured, strictness unclear", "Turn on strict mode and run the type checker in CI.");
  else if (stack.includes("JavaScript") || stack.includes("Python")) add("types", "static", "Strict types", "missing", "no type checker found", "Add TypeScript (or JSDoc + checkJs) / mypy or pyright in strict mode.");
  else if (compiled) add("types", "static", "Strict types", "present", `compiled language (${stack.join(", ")})`);
  else add("types", "static", "Strict types", "n/a", "no source language detected");
}
// Lint
{
  const lintFiles = find(/(^|\/)(eslint\.config\.[cm]?[jt]s|\.eslintrc(\.[a-z]+)?|biome\.jsonc?|\.oxlintrc\.json|ruff\.toml|\.ruff\.toml|\.golangci\.ya?ml|clippy\.toml|detekt\.ya?ml|\.rubocop\.yml|phpstan\.neon(\.dist)?|analysis_options\.yaml|\.editorconfig-checker)$/);
  const ruff = /\[tool\.ruff/.test(pyproject);
  const custom = readAll(/(^|\/)(eslint\.config\.[cm]?[jt]s|\.eslintrc(\.[a-z]+)?|biome\.jsonc?|\.golangci\.ya?ml|clippy\.toml)$/);
  const projectRules = /no-restricted-(imports|syntax)|disallowed-(methods|types)|forbidigo|banned-api|noRestrictedImports/.test(custom + pyproject);
  if (lintFiles.length || ruff) add("lint", "static", "Linter", projectRules ? "present" : "partial", `${[...lintFiles.slice(0, 3), ruff ? "pyproject [tool.ruff]" : ""].filter(Boolean).join(", ")}${projectRules ? " with project-specific rules" : " (defaults only)"}`, projectRules ? undefined : "Encode your first project rule (banned API or import) with a message that names the fix.");
  else add("lint", "static", "Linter", "missing", "no linter config found", "Add the ecosystem's standard linter with zero warnings from now on.");
}
// Tests
const testFiles = files.filter((f) => /(\.|_)(test|spec)\.[a-z]+$|(^|\/)test_[^/]+\.py$|_test\.go$|(^|\/)(tests?|__tests__|spec)\/.+\.[a-z]+$/.test(f) && SOURCE_EXT.has(extname(f)));
{
  if (testFiles.length >= 5) add("tests", "static", "Automated tests", "present", `${testFiles.length} test files`);
  else if (testFiles.length) add("tests", "static", "Automated tests", "partial", `only ${testFiles.length} test file(s)`, "Add a regression test for every bug fixed from now on.");
  else add("tests", "static", "Automated tests", "missing", "no test files found", "Add a test runner and one test of real behavior.");
}
// CI gate
const ciFiles = find(/^(\.github\/workflows\/[^/]+\.ya?ml|\.gitlab-ci\.yml|azure-pipelines\.ya?ml|\.circleci\/config\.yml|bitbucket-pipelines\.yml|\.buildkite\/.+\.ya?ml|Jenkinsfile)$/);
const ciText = ciFiles.map(read).join("\n");
{
  const runsChecks = /\b(test|lint|typecheck|tsc|pytest|vitest|jest|go (test|vet)|cargo (test|clippy)|ruff|mypy|pyright|gradle\w* (test|check)|mvn\w* (test|verify)|dotnet test|flutter (test|analyze))\b/.test(ciText);
  if (ciFiles.length && runsChecks) add("ci", "static", "CI runs the checks", "present", ciFiles.slice(0, 2).join(", "), undefined);
  else if (ciFiles.length) add("ci", "static", "CI runs the checks", "partial", "CI exists but no test/lint/type step detected", "Run types, lint and tests in CI and make the job required for merging.");
  else add("ci", "static", "CI runs the checks", "missing", "no CI config found", "Add one CI job (types, lint, tests) and make it required for merging.");
}
// Boundaries
{
  const lintText = readAll(/(^|\/)(eslint\.config\.[cm]?[jt]s|\.eslintrc(\.[a-z]+)?)$/);
  const signals = [];
  if (has(/(^|\/)\.dependency-cruiser\.[cm]?js(on)?$/)) signals.push("dependency-cruiser");
  if (/eslint-plugin-boundaries|no-restricted-paths|@nx\/enforce-module-boundaries/.test(lintText) || deps.has("eslint-plugin-boundaries")) signals.push("eslint boundaries");
  if (/no-restricted-imports/.test(lintText)) signals.push("no-restricted-imports");
  if (has(/(^|\/)\.importlinter$/) || /\[tool\.importlinter\]|\[importlinter\]/.test(pyproject)) signals.push("import-linter");
  if (/depguard/.test(readAll(/(^|\/)\.golangci\.ya?ml$/))) signals.push("depguard");
  if (/archunit|konsist|NetArchTest/i.test(readAll(/(^|\/)(pom\.xml|build\.gradle(\.kts)?|[^/]+\.csproj)$/))) signals.push("architecture tests");
  if (has(/(^|\/)internal\/.+\.go$/)) signals.push("Go internal/ packages");
  if (find(/(^|\/)(architecture|layers?|boundaries)\.(test|spec)\.[a-z]+$/).length) signals.push("architecture test");
  if (signals.length) add("boundaries", "codebase", "Enforced module boundaries", "present", signals.join(", "));
  else add("boundaries", "codebase", "Enforced module boundaries", files.length > 40 ? "missing" : "partial", "layers are not enforced by any tool", "Encode the most important boundary (UI vs server, domain vs I/O) as a dependency rule.");
}
// Schemas at the edge
{
  const schemaLibs = ["zod", "valibot", "yup", "joi", "ajv", "superstruct", "io-ts", "@sinclair/typebox", "arktype", "class-validator"].filter((d) => deps.has(d));
  if (/pydantic|marshmallow|attrs|msgspec/.test(pyproject)) schemaLibs.push("python schema lib");
  const inputSurface = ["express", "fastify", "koa", "hono", "next", "@nestjs/core", "@remix-run/node", "@sveltejs/kit", "nuxt", "electron", "react", "vue", "svelte", "@angular/core", "@supabase/supabase-js", "openai", "@anthropic-ai/sdk", "ai"].some((d) => deps.has(d))
    || /fastapi|flask|django|starlette|aiohttp|anthropic|openai/.test(pyproject)
    || has(/(^|\/)(routes?|api|handlers?|controllers?|webhooks?)\//);
  if (!schemaLibs.length && !inputSurface) add("schemas", "static", "Input validated by schemas", "n/a", "no HTTP, UI or LLM input surface detected");
  else if (schemaLibs.length) add("schemas", "static", "Input validated by schemas", "present", schemaLibs.join(", "));
  else add("schemas", "static", "Input validated by schemas", "missing", "no schema validation library found", "Parse every external input (HTTP, webhooks, files, LLM output) with a schema at the edge.");
}
// Data integrity
{
  const migrations = find(/(^|\/)(migrations?|migrate|db\/migrate|alembic\/versions|supabase\/migrations)\/.+\.(sql|ts|js|py|rb|go)$/);
  const schemaFiles = find(/(^|\/)(schema\.prisma|drizzle\.config\.[jt]s|[^/]*schema\.sql)$/);
  const usesDb = migrations.length || schemaFiles.length || ["pg", "postgres", "mysql2", "better-sqlite3", "sqlite3", "@prisma/client", "drizzle-orm", "mongoose", "typeorm", "sequelize", "knex", "@supabase/supabase-js"].some((d) => deps.has(d)) || /sqlalchemy|psycopg|django/.test(pyproject);
  if (!usesDb) add("data", "static", "Database constraints in migrations", "n/a", "no database detected");
  else if (migrations.length) {
    const sql = migrations.slice(0, 200).map(read).join("\n");
    const constraints = (sql.match(/\b(CHECK|UNIQUE|FOREIGN KEY|REFERENCES|NOT NULL)\b/gi) ?? []).length;
    add("data", "static", "Database constraints in migrations", constraints ? "present" : "partial", `${migrations.length} migration file(s), ${constraints} constraint keyword(s)`, constraints ? undefined : "Move data rules into NOT NULL / CHECK / UNIQUE / FK constraints.");
  } else add("data", "static", "Database constraints in migrations", "partial", "database used but no versioned migrations found", "Version every schema change as a migration.");
}
// Secrets
{
  const gi = read(".gitignore");
  const envIgnored = /(^|\n)\s*\/?\.env/.test(gi);
  const committedEnv = files.filter((f) => /(^|\/)\.env(\.[^/]*)?$/.test(f) && !/\.(example|sample|template)$/.test(f));
  const scanning = /gitleaks|trufflehog|detect-secrets|secretlint|ggshield/.test(ciText + readAll(/(^|\/)(\.pre-commit-config\.yaml|package\.json|\.husky\/[^/]+|\.githooks\/[^/]+)$/)) || has(/(^|\/)\.gitleaks\.toml$/);
  if (committedEnv.length && isGit) add("secrets", "static", "Secrets kept out of the repo", "missing", `tracked env file(s): ${committedEnv.join(", ")}`, "Untrack these files, rotate every key in them, add .env* to .gitignore.");
  else if (envIgnored && scanning) add("secrets", "static", "Secrets kept out of the repo", "present", ".env ignored + secret scanning");
  else add("secrets", "static", "Secrets kept out of the repo", "partial", `${envIgnored ? ".env ignored" : ".env not in .gitignore"}, ${scanning ? "scanning on" : "no secret scanning"}`, "Ignore .env*, commit only .env.example with empty values, add gitleaks (or similar) to CI.");
}
// Lockfile
{
  const lock = find(/(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|uv\.lock|poetry\.lock|Pipfile\.lock|Cargo\.lock|go\.sum|composer\.lock|Gemfile\.lock|pubspec\.lock|gradle\.lockfile|packages\.lock\.json)$/);
  if (lock.length) add("lockfile", "static", "Dependencies locked", "present", lock.slice(0, 2).join(", "));
  else if (stack.length) add("lockfile", "static", "Dependencies locked", "missing", "no lockfile committed", "Commit the lockfile so every run installs the same versions.");
}
// Runtime verification kit
{
  const e2e = deps.has("@playwright/test") || deps.has("playwright") || deps.has("cypress") || deps.has("puppeteer") || deps.has("webdriverio") || /playwright|selenium/.test(pyproject) || has(/(^|\/)(playwright|cypress)\.config\.[cm]?[jt]s$/);
  const featureMap = has(/(^|\/)feature[-_ ]?map\.md$/i);
  const verifySkill = has(/(^|\/)\.(claude|codex|cursor|agents)\/skills\/[^/]*verif[^/]*\/SKILL\.md$/i);
  const parts = [e2e && "browser/e2e driver", featureMap && "feature map", verifySkill && "project verification skill"].filter(Boolean);
  if (featureMap || verifySkill) add("verify", "verification", "Agent can run and check the real app", e2e || verifySkill ? "present" : "partial", parts.join(", "));
  else if (e2e) add("verify", "verification", "Agent can run and check the real app", "partial", parts.join(", "), "Add a feature map and a small driver CLI so agents verify flows the same way every time.");
  else add("verify", "verification", "Agent can run and check the real app", "missing", "no runtime driver, feature map or verification skill", "Build a verification kit: feature map + driver (see verification-kit.md).");
}

// ---------- prose debt ----------
const instructionFiles = find(/(^|\/)(AGENTS\.md|CLAUDE\.md|GEMINI\.md|CONVENTIONS\.md|\.cursorrules|\.github\/copilot-instructions\.md|\.cursor\/rules\/[^/]+\.mdc?)$/i);
const proseRules = [];
for (const f of instructionFiles) {
  read(f).split(/\r?\n/).forEach((line, i) => {
    if (/\b(never|don'?t|do not|must not|avoid|always|forbidden|banned|nunca|não use|sempre|proibido|evite)\b/i.test(line) && line.trim().length > 12) proseRules.push(`${f}:${i + 1}: ${line.trim().slice(0, 110)}`);
  });
}

// ---------- weeds ----------
const WEEDS = [
  ["timer used as a fix", /\bsetTimeout\s*\(.*,\s*0\s*\)\s*;?\s*$|\brequestAnimationFrame\s*\(\s*\(\)\s*=>\s*\{?\s*(set|update|force)/],
  ["sleep in code", /\b(time\.sleep|Thread\.sleep|sleep)\s*\(\s*\d/],
  ["any type", /:\s*any\b|\bas\s+any\b|<any>/],
  ["type check silenced", /@ts-ignore|@ts-nocheck|#\s*type:\s*ignore|#\s*pyright:\s*ignore/],
  ["lint silenced", /eslint-disable|biome-ignore|#\s*noqa|\/\/\s*nolint|#\[allow\(|@SuppressWarnings|#pragma warning disable/],
  ["swallowed error", /catch\s*(\([^)]*\))?\s*\{\s*\}|except[^:\n]*:\s*(pass|\.\.\.)\s*$|_\s*=\s*err\b/],
  ["TODO / FIXME / HACK", /\b(TODO|FIXME|HACK|XXX)\b/],
];
const census = Object.fromEntries(WEEDS.map(([n]) => [n, { count: 0, files: new Map() }]));
let commentLines = 0, codeLines = 0, sourceFiles = 0;
for (const f of files) {
  if (/(^|\/)(trust-audit|ratchet|prove-it-fires)\.mjs$/.test(f)) continue;
  if (!SOURCE_EXT.has(extname(f)) || /(\.|_)(test|spec)\.|(^|\/)(tests?|__tests__)\//.test(f) || GENERATED.test(f)) continue;
  const text = read(f);
  if (!text) continue;
  sourceFiles++;
  const hashComments = /\.(py|rb)$/.test(f);
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    if (/^(\/\/|\/\*|\*|<!--)/.test(t) || (hashComments && t.startsWith("#") && !t.startsWith("#!"))) commentLines++;
    else codeLines++;
    for (const [name, re] of WEEDS) {
      if (re.test(line)) {
        const w = census[name];
        w.count++;
        w.files.set(f, (w.files.get(f) ?? 0) + 1);
      }
    }
  }
}
const weeds = Object.entries(census).map(([name, w]) => ({
  name,
  count: w.count,
  top: [...w.files.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([f, n]) => `${f} (${n})`),
}));
const commentRatio = codeLines ? commentLines / (commentLines + codeLines) : 0;

// ---------- history ----------
let history = null;
if (isGit) {
  try {
    const log = execFileSync("git", ["log", "--no-merges", "-n", "400", "--format=%x1e%s", "--name-only"], { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
    const commits = log.split("\x1e").filter(Boolean).map((c) => { const [subject, ...rest] = c.split("\n"); return { subject, files: rest.filter(Boolean) }; });
    const fixes = commits.filter((c) => /^(fix|hotfix|bugfix)(\(|:|!)|\b(fix(es|ed)?|bug|regress|corrig|conserta)\b/i.test(c.subject));
    const reverts = commits.filter((c) => /^revert\b/i.test(c.subject));
    const hot = new Map();
    for (const c of fixes) for (const f of c.files) if (SOURCE_EXT.has(extname(f)) && !GENERATED.test(f)) hot.set(f, (hot.get(f) ?? 0) + 1);
    history = {
      commits: commits.length,
      fixes: fixes.length,
      reverts: reverts.length,
      hotspots: [...hot.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([f, n]) => `${f} (${n} fixes)`),
    };
  } catch { history = null; }
}

// ---------- trust level ----------
const st = (id) => checks.find((c) => c.id === id)?.status ?? "n/a";
const ok = (id) => ["present", "n/a"].includes(st(id));
const someChecks = ["types", "lint", "tests"].some((id) => st(id) !== "missing");
const exists = (id) => st(id) !== "missing";
const gated = st("ci") === "present" && exists("tests") && exists("lint") && exists("types");
const shaped = gated && ok("boundaries") && ok("schemas") && ok("secrets") && ok("data");
const selfVerifying = shaped && ok("verify") && proseRules.length <= 15;
const level = selfVerifying ? 4 : shaped ? 3 : gated ? 2 : someChecks ? 1 : 0;
const LEVELS = [
  "Unguarded: nothing stops a bad change; every line needs a human.",
  "Checked by hand: checks exist but nothing enforces them on every change.",
  "Gated: CI blocks broken types, lint and tests.",
  "Shaped: the codebase itself blocks whole classes of mistakes.",
  "Self-verifying: agents can prove their own work on the real app.",
];
const scoreOf = { present: 2, partial: 1, missing: 0 };
const scored = checks.filter((c) => c.status !== "n/a");
const score = Math.round((100 * scored.reduce((s, c) => s + scoreOf[c.status], 0)) / (2 * Math.max(scored.length, 1)));

// Next safeguards: missing before partial, lower pyramid layers first.
const layerOrder = { codebase: 0, static: 1, verification: 2 };
const priority = ["ci", "secrets", "tests", "types", "lint", "boundaries", "schemas", "data", "lockfile", "verify"];
const next = checks
  .filter((c) => c.status === "missing" || c.status === "partial")
  .sort((a, b) => (a.status === b.status ? 0 : a.status === "missing" ? -1 : 1) || priority.indexOf(a.id) - priority.indexOf(b.id) || layerOrder[a.layer] - layerOrder[b.layer])
  .slice(0, 3);

const report = {
  repo: basename(root),
  stack,
  files: files.length,
  sourceFiles,
  trustLevel: level,
  trustLevelMeaning: LEVELS[level],
  score,
  checks,
  next: next.map((c) => ({ guardrail: c.label, fix: c.fix })),
  proseDebt: { instructionFiles, machineCheckableCandidates: proseRules.length, examples: proseRules.slice(0, 5) },
  weeds,
  commentRatio: Number(commentRatio.toFixed(3)),
  history,
};

// ---------- trend (--save) ----------
let trend = null;
if (args.includes("--save")) {
  const historyFile = join(root, ".trust-history.json");
  let past = [];
  try { past = JSON.parse(readFileSync(historyFile, "utf8")); } catch { past = []; }
  const weedTotal = weeds.reduce((s, w) => s + w.count, 0);
  const entry = { date: new Date().toISOString().slice(0, 10), level, score, weeds: weedTotal, proseDebt: proseRules.length };
  const prev = past[past.length - 1];
  trend = prev ? { since: prev.date, level: level - prev.level, score: score - prev.score, weeds: weedTotal - prev.weeds, proseDebt: proseRules.length - prev.proseDebt } : null;
  past.push(entry);
  writeFileSync(historyFile, `${JSON.stringify(past, null, 2)}\n`);
  report.trend = trend;
}

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const icon = { present: "[x]", partial: "[~]", missing: "[ ]", "n/a": "[-]" };
  const out = [];
  out.push(`Trust audit: ${report.repo}  (${stack.join(", ") || "unknown stack"}, ${files.length} files)`);
  out.push("");
  out.push(`Trust level ${level}/4  ${LEVELS[level]}`);
  out.push(`Guardrail score ${score}/100`);
  out.push("");
  out.push("Guardrails");
  for (const c of checks) out.push(`  ${icon[c.status]} ${c.label.padEnd(36)} ${c.evidence}`);
  out.push("");
  out.push("Next 3 safeguards (cheapest layer first)");
  if (next.length) next.forEach((n, i) => out.push(`  ${i + 1}. ${n.label}: ${n.fix}`));
  else out.push("  None. Keep converting every correction into a check.");
  out.push("");
  out.push(`Weeds agents will copy (${sourceFiles} source files scanned)`);
  for (const w of weeds) out.push(`  ${String(w.count).padStart(5)}  ${w.name}${w.top.length ? `   top: ${w.top.join(", ")}` : ""}`);
  out.push(`  comment lines: ${(commentRatio * 100).toFixed(1)}% of non-blank source lines`);
  out.push("");
  out.push(`Prose debt: ${proseRules.length} rule line(s) in agent instruction files that might be enforceable checks`);
  for (const e of proseRules.slice(0, 5)) out.push(`  ${e}`);
  if (history) {
    out.push("");
    out.push(`History (last ${history.commits} commits): ${history.fixes} fixes, ${history.reverts} reverts`);
    if (history.hotspots.length) out.push(`  Fixed again and again: ${history.hotspots.join(", ")}`);
  }
  if (trend) {
    const sign = (n) => (n > 0 ? `+${n}` : `${n}`);
    out.push("");
    out.push(`Trend since ${trend.since}: level ${sign(trend.level)}, score ${sign(trend.score)}, weeds ${sign(trend.weeds)}, prose debt ${sign(trend.proseDebt)}`);
  } else if (args.includes("--save")) {
    out.push("", "Saved the first data point to .trust-history.json. Run with --save again later to see the trend.");
  }
  console.log(out.join("\n"));
}
