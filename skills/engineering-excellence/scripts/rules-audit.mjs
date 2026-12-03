#!/usr/bin/env node
// Rules audit: which rules in your agent instruction files are actually enforced?
// Reads AGENTS.md / CLAUDE.md / .cursor rules / copilot instructions, extracts directive lines,
// and looks for an enforcer (lint config, ratchet, test, CI, hook) that mentions the same anchor.
// A checkable rule with no enforcer is a wish. No dependencies. Node 18+.
//
// Usage: node rules-audit.mjs [repoPath] [--json] [--strict]
//   --strict  exit 1 when a checkable rule has no enforcer (use in CI once the backlog is cleared)
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";

const args = process.argv.slice(2);
const root = resolve(args.find((a) => !a.startsWith("--")) ?? ".");
const asJson = args.includes("--json");
const strict = args.includes("--strict");
const SKIP = new Set([".git", "node_modules", "dist", "build", ".next", "coverage", "vendor", ".venv", "target", ".overclock-app"]);

function listFiles() {
  try {
    const out = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
    return out.split("\0").filter(Boolean);
  } catch {
    const acc = [];
    const walk = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        if (SKIP.has(e.name)) continue;
        const full = join(d, e.name);
        if (e.isDirectory()) walk(full);
        else if (e.isFile()) acc.push(relative(root, full).split(sep).join("/"));
      }
    };
    walk(root);
    return acc;
  }
}

const files = listFiles();
const INSTRUCTION = /(^|\/)(AGENTS\.md|CLAUDE\.md|GEMINI\.md|CONVENTIONS\.md|\.cursorrules|\.windsurfrules|\.github\/copilot-instructions\.md|\.cursor\/rules\/[^/]+\.mdc?)$/i;
// What can make a rule true, by how much we trust a mention in it:
//   checker   - its only job is to detect or forbid things (lint configs, ratchet, guard tests): any mention counts
//   sectioned - mixed files where only the lint/type-check sections count (Cargo [lints], pyproject [tool.ruff] ...)
//   runner    - CI and hooks: they prove a COMMAND runs; a name counts only on a line that greps/scans for it
//   ignore    - .gitignore/.gitattributes: count only for path rules about committing files
const CHECKER = /(^|\/)(eslint\.config\.[cm]?[jt]s|\.eslintrc(\.[a-z]+)?|biome\.jsonc?|\.oxlintrc\.json|oxlint\.json|\.dependency-cruiser\.[cm]?js(on)?|\.ratchet\.json|ruff\.toml|\.ruff\.toml|\.importlinter|\.?mypy\.ini|\.flake8|\.pylintrc|\.golangci\.(ya?ml|toml|json)|\.?clippy\.toml|deny\.toml|\.cargo\/config\.toml|\.?rustfmt\.toml|\.semgrep\.ya?ml|sgconfig\.ya?ml|BannedSymbols\.txt|detekt\.ya?ml|\.rubocop\.yml|\.swiftlint\.ya?ml|\.clang-tidy|\.clang-format|\.prettierrc(\.[a-z]+)?|prettier\.config\.[cm]?[jt]s|\.stylelintrc(\.[a-z]+)?|stylelint\.config\.[cm]?[jt]s|.markdownlint[^/]*|dprint.json|tsconfig[^/]*\.json)$|^(\.semgrep|lint-rules|eslint-rules|tools\/lint)\/|^rules\/.+\.ya?ml$|(^|\/)[^/]*(architecture|boundar|layer|rules?|lint|guard|forbid|banned)[^/]*\.(test|spec)\.[a-z]+$/i;
const SECTIONED = [
  [/(^|\/)Cargo\.toml$/, /^\[(workspace\.)?lints/],
  [/(^|\/)pyproject\.toml$/, /^\[tool\.(ruff|mypy|pylint|pyright|basedpyright|importlinter|flake8|deptry|bandit)/],
  [/(^|\/)(setup\.cfg|tox\.ini)$/, /^\[(flake8|mypy|pylint|isort|importlinter)/],
];
const RUNNER = /^(\.github\/workflows|\.husky|\.githooks)\/|(^|\/)(\.pre-commit-config\.yaml|lefthook\.ya?ml)$/i;
const IGNORE = /(^|\/)\.git(ignore|attributes)$/;

const read = (f) => {
  try {
    const p = join(root, f);
    return statSync(p).size > 1024 * 1024 ? "" : readFileSync(p, "utf8");
  } catch { return ""; }
};
function stripComments(f, t) {
  if (/\.(m?[jt]sx?|c[jt]s|jsonc?)$/i.test(f)) return t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
  if (/(\.(ya?ml|toml|ini|cfg|py|sh|flake8|pylintrc)|ignore|attributes|BannedSymbols\.txt)$/i.test(f) || /^\.(husky|githooks)\//.test(f)) return t.replace(/(^|\s)#.*$/gm, "$1");
  return t;
}
function sectionText(t, header) {
  let on = false;
  return t.split(/\r?\n/).filter((l) => (/^\s*\[/.test(l) ? (on = header.test(l.trim())) : on)).join("\n");
}
function jsonKeys(t, keys) {
  try { const j = JSON.parse(t); return keys.map((k) => (j[k] === undefined ? "" : JSON.stringify(j[k]))).join("\n"); } catch { return ""; }
}

const instructionFiles = files.filter((f) => INSTRUCTION.test(f));
const notInstr = files.filter((f) => !INSTRUCTION.test(f));
const checkers = [];
for (const f of notInstr) {
  if (CHECKER.test(f)) checkers.push({ f, text: stripComments(f, read(f)) });
  else if (/(^|\/)package\.json$/.test(f)) { const t = jsonKeys(read(f), ["eslintConfig", "prettier", "stylelint"]); if (t.trim()) checkers.push({ f, text: t }); }
  else if (/(^|\/)deno\.jsonc?$/.test(f)) { const t = jsonKeys(stripComments(f, read(f)), ["lint", "fmt", "compilerOptions"]); if (t.trim()) checkers.push({ f, text: t }); }
  else for (const [re, header] of SECTIONED) if (re.test(f)) { const t = sectionText(stripComments(f, read(f)), header); if (t.trim()) checkers.push({ f, text: t }); }
}
const runners = notInstr.filter((f) => RUNNER.test(f)).map((f) => ({ f, text: stripComments(f, read(f)) }));
const ignores = notInstr.filter((f) => IGNORE.test(f)).map((f) => ({ f, text: stripComments(f, read(f)) }));
const enforcerFiles = [...new Set([...checkers, ...runners, ...ignores].map((e) => e.f))];

// package.json scripts that CI or a hook actually reaches (directly or through other scripts).
const scripts = new Map();
for (const f of notInstr.filter((x) => /(^|\/)package\.json$/.test(x))) {
  try { for (const [k, v] of Object.entries(JSON.parse(read(f)).scripts || {})) scripts.set(k, [...(scripts.get(k) || []), { f, v: String(v) }]); } catch {}
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const invokes = (text, name) => new RegExp(`\\b(npm|pnpm|yarn|bun)(\\s+run)?\\s+${esc(name)}(?![\\w:-])`).test(text);
const reached = new Map();
let frontier = [...scripts.keys()].filter((k) => runners.some((r) => invokes(r.text, k)));
for (const k of frontier) reached.set(k, scripts.get(k)[0].f);
for (let depth = 0; depth < 4 && frontier.length; depth++) {
  const next = [];
  for (const k of [...scripts.keys()]) if (!reached.has(k) && frontier.some((p) => scripts.get(p).some((s) => invokes(s.v, k)))) { reached.set(k, scripts.get(k)[0].f); next.push(k); }
  frontier = next;
}
const reachedValues = [...reached.keys()].flatMap((k) => scripts.get(k).map((s) => ({ f: s.f, v: s.v })));

const STRONG = /\b(never|don'?t|do not|must|always|avoid|forbidden|banned|not allowed|prefer|should not|shouldn'?t|nunca|não (use|faça|importe|chame|adicione|edite|crie|commite)|sempre|proibido|evite|deve)\b/i;
const COMMAND = /^(npm|pnpm|yarn|npx|pnpx|bun|bunx|deno|node|uv|uvx|python3?|pytest|ruff|mypy|cargo|go|make|just|gradle|\.\/gradlew|mvn|dotnet|bundle|rake|composer|tox|nox|turbo|nx|pre-commit|biome|eslint|tsc|vitest|jest|prettier)\s+\S/i;
const STOP = new Set(["the", "and", "for", "with", "from", "into", "that", "this", "use", "code", "file", "files"]);

function distinctive(a, quoted) {
  if (a.length < 3 || STOP.has(a.toLowerCase())) return false;
  if (COMMAND.test(a)) return true;
  if (/^https?:|(^|[./])(www|com|org|io|dev|net)([./]|$)/i.test(a)) return false;   // links and domains
  if (/^\.[a-z0-9]+$/i.test(a)) return false;                                         // a bare extension (.js)
  if ((/^[a-z]+$/.test(a) || /^[A-Z][a-z]+$/.test(a)) && !(quoted && a.length >= 4)) return false; // an ordinary word, unless written as code
  if (a.includes("/") && !/[.*]/.test(a.split("/").filter(Boolean).pop() || "")) {   // a/b with no extension:
    const p = a.replace(/^\.\//, "").replace(/\/$/, "");                              // only a real directory counts
    if (!files.some((f) => f === p || f.startsWith(p + "/"))) return false;
  }
  return true;
}
function anchorsOf(line) {
  const a = new Set();
  const quoted = new Set();
  for (const m of line.matchAll(/`([^`]{2,60})`/g)) { a.add(m[1].trim()); quoted.add(m[1].trim()); }
  for (const m of line.matchAll(/\b([a-z][\w-]*\/[\w./*-]+)\b/gi)) a.add(m[1]);                // paths like src/db
  for (const m of line.matchAll(/\b([A-Za-z_$][\w$]*\.[A-Za-z_$][\w$.]*)\(?/g)) if (!/^(e\.g|i\.e|etc)\b/i.test(m[1])) a.add(m[1]); // dotted.calls
  for (const m of line.matchAll(/\b([a-z]+[A-Z][A-Za-z0-9]+)\b/g)) a.add(m[1]);                // camelCase identifiers
  for (const m of line.matchAll(/\b([A-Za-z_]\w*)\(\)/g)) a.add(m[1]);                         // fn()
  return [...a].filter((x) => distinctive(x, quoted.has(x)));
}
const mentions = (text, needle) => new RegExp(`(?<![\\w$])${esc(needle)}(?![\\w$])`, "i").test(text);
const SCAN = /\b(grep|rg|git grep|ast-grep|sg scan|semgrep|ratchet|forbid|banned?)\b/i;
// Files whose every entry is a ban: a mention there is the rule itself.
const BAN_FILE = /(^|\/)(\.ratchet\.json|BannedSymbols\.txt|\.semgrep\.ya?ml|sgconfig\.ya?ml|\.dependency-cruiser\.[cm]?js(on)?|\.importlinter|deny\.toml|\.?clippy\.toml)$|^(\.semgrep|lint-rules|eslint-rules|tools\/lint)\/|^rules\/.+\.ya?ml$/i;
// Anywhere else a mention counts only next to words that forbid something, or as a config key being turned on.
// A name that merely appears in a config or a test (a tsconfig include, a fixture) proves nothing.
const RESTRICT = /(restrict|banned?|forbid|disallow|\bdeny|denied|not allowed|must not|never|violation|offend|\breject|\bno-[a-z]|doesNotMatch|not\.to(Contain|Match|Include)|toHaveLength\(0\)|count:\s*0|max:\s*0)/i;
function enforcesIn(c, needle) {
  if (BAN_FILE.test(c.f)) return mentions(c.text, needle);
  const lines = c.text.split(/\r?\n/);
  const key = new RegExp(`^\\s*["']?${esc(needle)}["']?\\s*[:=]`, "i");
  return lines.some((l, i) => (key.test(l) && !/[:=]\s*["']?(false|off|0)\b/i.test(l)) ||
    (mentions(l, needle) && RESTRICT.test(lines.slice(Math.max(0, i - 3), i + 4).join("\n"))));
}

function enforcersOf(anchor, line) {
  const needle = anchor.replace(/^\.\//, "");
  const by = [];
  if (COMMAND.test(needle)) {
    const cmd = needle.replace(/\s+/g, " ");
    const m = cmd.match(/^(npm|pnpm|yarn|bun)(?: run)? ([\w:.-]+)$/);
    for (const r of runners) if (r.text.split(/\r?\n/).some((l) => !/\b(echo|printf)\b/.test(l) && l.replace(/\s+/g, " ").includes(cmd))) by.push(r.f);
    if (m && reached.has(m[2])) by.push(reached.get(m[2]));
    const bare = cmd.replace(/^(npx|pnpx|bunx|uvx|uv run|python3? -m)\s+/, "");
    for (const s of reachedValues) if (s.v.replace(/\s+/g, " ").includes(bare)) by.push(s.f);
    return by;
  }
  for (const c of checkers) if (enforcesIn(c, needle)) by.push(c.f);
  for (const r of runners) if (r.text.split(/\r?\n/).some((l) => SCAN.test(l) && mentions(l, needle))) by.push(r.f);
  if (/\//.test(needle) && /\b(commit|check(ed)? in|version(ed)?|track(ed)?|ignored?|versione|commite|suba)\b/i.test(line))
    for (const g of ignores) if (g.text.split(/\r?\n/).some((l) => l.trim() && mentions(l, needle.replace(/\/$/, "")))) by.push(g.f);
  return by;
}

const rules = [];
for (const f of instructionFiles) {
  let inFence = false;
  read(f).split(/\r?\n/).forEach((raw, i) => {
    if (/^\s*```/.test(raw)) { inFence = !inFence; return; }
    if (inFence) return;
    const line = raw.trim();
    if (line.length < 12 || line.startsWith("#") || line.startsWith("|")) return;
    const prose = line.replace(/`[^`]*`/g, " ");
    if (!(STRONG.test(prose) || /^[-*>\d.)\s]*no\s/i.test(prose))) return;
    const anchors = anchorsOf(line);
    const where = [];
    if (/\b(enforced|checked|blocked|guarded|caught) by\b|\bverificad[oa] por\b|\bbloquead[oa] por\b/i.test(line)) {
      for (const a of anchors) {
        const p = a.replace(/^\.\//, "").replace(/\/$/, "");
        if (files.some((x) => x === p || x.startsWith(p + "/")) && !instructionFiles.includes(p)) where.push(p);
      }
    }
    for (const anchor of anchors) for (const e of enforcersOf(anchor, line)) if (!where.includes(e)) where.push(e);
    const status = !anchors.length ? "judgment" : where.length ? "enforced" : "prose-only";
    rules.push({ at: `${f}:${i + 1}`, rule: line.replace(/^[-*>\d.)\s]+/, "").slice(0, 140), status, anchors, enforcedBy: where.slice(0, 3) });
  });
}

const checkable = rules.filter((r) => r.status !== "judgment");
const enforced = checkable.filter((r) => r.status === "enforced");
const coverage = checkable.length ? Math.round((100 * enforced.length) / checkable.length) : 100;
const report = { repo: basename(root), instructionFiles, enforcerFiles: enforcerFiles.length, rules: rules.length, checkable: checkable.length, enforced: enforced.length, coverage, items: rules };

if (asJson) console.log(JSON.stringify(report, null, 2));
else {
  const out = [];
  out.push(`Rules audit: ${report.repo}`);
  out.push(`Instruction files: ${instructionFiles.join(", ") || "none found"}`);
  out.push(`Directive lines: ${rules.length}  |  machine-checkable: ${checkable.length}  |  enforced: ${enforced.length}  |  enforcement coverage: ${coverage}%`);
  out.push("");
  const label = { "prose-only": "PROSE ONLY", enforced: "ENFORCED  ", judgment: "JUDGMENT  " };
  for (const r of [...rules].sort((a, b) => ["prose-only", "enforced", "judgment"].indexOf(a.status) - ["prose-only", "enforced", "judgment"].indexOf(b.status))) {
    out.push(`${label[r.status]} ${r.at}`);
    out.push(`           ${r.rule}`);
    if (r.status === "enforced") out.push(`           by: ${r.enforcedBy.join(", ")}`);
    if (r.status === "prose-only") out.push(`           anchors with no enforcer: ${r.anchors.slice(0, 4).join(", ")}`);
  }
  if (!rules.length) out.push("No directive lines found. Nothing to enforce, or no instruction file yet.");
  else {
    out.push("");
    out.push("PROSE ONLY = names something a tool can detect, but nothing detects it. Encode it (lint, dependency rule, test, ratchet), prove it fires, then shorten the line to point at the enforcer.");
    out.push("JUDGMENT   = no concrete anchor; fine as prose if it truly needs judgment.");
  }
  console.log(out.join("\n"));
}
process.exitCode = strict && enforced.length < checkable.length ? 1 : 0;
