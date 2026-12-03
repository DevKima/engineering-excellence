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
const read = (f) => {
  try {
    const p = join(root, f);
    return statSync(p).size > 1024 * 1024 ? "" : readFileSync(p, "utf8");
  } catch { return ""; }
};

const files = listFiles();
const INSTRUCTION = /(^|\/)(AGENTS\.md|CLAUDE\.md|GEMINI\.md|CONVENTIONS\.md|\.cursorrules|\.windsurfrules|\.github\/copilot-instructions\.md|\.cursor\/rules\/[^/]+\.mdc?)$/i;
const ENFORCER = /(^|\/)(\.gitignore|\.gitattributes|eslint\.config\.[cm]?[jt]s|\.eslintrc(\.[a-z]+)?|biome\.jsonc?|\.oxlintrc\.json|\.dependency-cruiser\.[cm]?js(on)?|\.ratchet\.json|ruff\.toml|\.ruff\.toml|pyproject\.toml|setup\.cfg|\.importlinter|\.golangci\.ya?ml|clippy\.toml|\.semgrep\.ya?ml|sgconfig\.ya?ml|BannedSymbols\.txt|detekt\.ya?ml|\.rubocop\.yml|tsconfig[^/]*\.json|\.pre-commit-config\.yaml|lefthook\.ya?ml|package\.json)$|^(\.github\/workflows|\.husky|\.githooks|\.semgrep|rules|lint-rules|eslint-rules|tools\/lint)\/|(^|\/)[^/]*(architecture|boundar|layer|rules?|lint|guard)[^/]*\.(test|spec)\.[a-z]+$/i;

const instructionFiles = files.filter((f) => INSTRUCTION.test(f));
const enforcerFiles = files.filter((f) => ENFORCER.test(f) && !INSTRUCTION.test(f));
const enforcers = enforcerFiles.map((f) => ({ f, text: read(f).toLowerCase() }));

const DIRECTIVE = /\b(never|don'?t|do not|must( not)?|always|avoid|only|forbidden|banned|prefer|required?|keep|ensure|make sure|should( not)?|nunca|não (use|faça|importe|chame)|sempre|proibido|evite|apenas|obrigat|mantenha|garanta|deve)/i;
const STOP = new Set(["the", "and", "for", "with", "from", "into", "that", "this", "use", "code", "file", "files", "never", "always", "must", "only", "avoid", "não", "nunca", "sempre", "para", "com", "uma", "que", "dos", "das"]);

function anchorsOf(line) {
  const a = new Set();
  for (const m of line.matchAll(/`([^`]{2,60})`/g)) a.add(m[1].trim());
  for (const m of line.matchAll(/\b([a-z][\w-]*\/[\w./-]+)\b/gi)) a.add(m[1]);                 // paths like src/db
  for (const m of line.matchAll(/\b([A-Za-z_$][\w$]*\.[A-Za-z_$][\w$.]*)\(?/g)) if (!/^(e\.g|i\.e|etc)\b/i.test(m[1])) a.add(m[1]); // dotted.calls
  for (const m of line.matchAll(/\b([a-z]+[A-Z][A-Za-z0-9]+)\b/g)) a.add(m[1]);                 // camelCase identifiers
  for (const m of line.matchAll(/\b([A-Za-z_]\w*)\(\)/g)) a.add(m[1]);                          // fn()
  return [...a].filter((x) => x.length >= 3 && !STOP.has(x.toLowerCase()) && !/^https?:/.test(x));
}

const rules = [];
for (const f of instructionFiles) {
  let inFence = false;
  read(f).split(/\r?\n/).forEach((raw, i) => {
    if (/^\s*```/.test(raw)) { inFence = !inFence; return; }
    if (inFence) return;
    const line = raw.trim();
    if (line.length < 12 || line.startsWith("#") || !(DIRECTIVE.test(line) || /^[-*>\d.)\s]*no\s/i.test(line))) return;
    const anchors = anchorsOf(line);
    const where = [];
    if (/\b(enforced|checked|blocked|guarded|caught) by\b|\bverificad[oa] por\b|\bbloquead[oa] por\b/i.test(line)) {
      for (const a of anchors) {
        const p = a.replace(/^\.\//, "").replace(/\/$/, "");
        if (files.some((x) => x === p || x.startsWith(p + "/")) && !instructionFiles.includes(p)) where.push(p);
      }
    }
    for (const anchor of anchors) {
      const needle = anchor.toLowerCase().replace(/^\.\//, "");
      for (const e of enforcers) if (e.text.includes(needle) && !where.includes(e.f)) where.push(e.f);
    }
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
