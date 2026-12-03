#!/usr/bin/env node
// Validates every skill in skills/ and scans publishable files for secrets and personal data.
// Usage: node scripts/validate-skills.mjs [repoRoot]
// Exit code 0 = clean, 1 = problems found. No dependencies.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_NAME = 64;
const MAX_DESCRIPTION = 1024;
const WARN_DESCRIPTION = 600;
const MAX_SKILL_LINES = 500;
const TEXT_EXT = new Set([".md", ".mjs", ".js", ".cjs", ".ts", ".json", ".yml", ".yaml", ".toml", ".txt", ".ps1", ".sh", ".py", ""]);
const SKIP_DIRS = new Set([".git", "node_modules", ".overclock-app", ".overclock"]);

// Built from parts so this file never matches its own patterns.
const SECRET_PATTERNS = [
  ["GitHub token", new RegExp("\\b(gh" + "[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})")],
  ["Anthropic key", new RegExp("\\bsk-" + "ant-[A-Za-z0-9_-]{20,}")],
  ["OpenAI-style key", new RegExp("\\bsk-" + "(proj-)?[A-Za-z0-9]{32,}")],
  ["AWS access key", new RegExp("\\bAK" + "IA[0-9A-Z]{16}\\b")],
  ["Google API key", new RegExp("\\bAI" + "za[0-9A-Za-z_-]{35}\\b")],
  ["Slack token", new RegExp("\\bxox" + "[abprs]-[A-Za-z0-9-]{10,}")],
  ["Stripe key", new RegExp("\\b(sk|rk)_" + "live_[A-Za-z0-9]{16,}")],
  ["Private key block", new RegExp("-----BEGIN " + "[A-Z ]*PRIVATE KEY-----")],
  ["Generic assigned secret", new RegExp("\\b(api[_-]?key|secret|token|password)\\s*[:=]\\s*['\"][A-Za-z0-9_\\-]{20,}['\"]", "i")],
];
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const ALLOWED_EMAIL = /(@example\.(com|org|net)$|noreply)/i;
const HOME_PATH_RE = /(?:[A-Za-z]:[\\/]{1,2}Users[\\/]{1,2}|\/Users\/|\/home\/)([^\\/\s"'`<>)]+)/g;
const ALLOWED_HOME = /^(<[^>]*>?|%[^%]*%?|\$\{?[A-Za-z_]+\}?|you|your-?user(name)?|user(name)?|me|runner|Public|Default|\.\.\.)$/i;
const DASH_RE = /[–—]/;

export function validate(root) {
  const problems = [];
  const warnings = [];
  const add = (file, msg) => problems.push(`${file}: ${msg}`);

  const skillsDir = join(root, "skills");
  if (!existsSync(skillsDir)) add("skills/", "folder missing");
  else {
    for (const name of readdirSync(skillsDir)) {
      const dir = join(skillsDir, name);
      if (!statSync(dir).isDirectory()) continue;
      checkSkill(root, dir, name, add, warnings);
    }
  }

  for (const file of publishableFiles(root)) {
    const rel = relative(root, file).split(sep).join("/");
    const ext = rel.includes(".") ? rel.slice(rel.lastIndexOf(".")) : "";
    if (!TEXT_EXT.has(ext)) continue;
    const text = readFileSync(file, "utf8");
    scanText(rel, text, add);
  }
  return { problems, warnings };
}

function checkSkill(root, dir, folder, add, warnings) {
  const rel = (p) => relative(root, p).split(sep).join("/");
  const skillFile = join(dir, "SKILL.md");
  if (!existsSync(skillFile)) return add(rel(dir), "SKILL.md missing");

  const raw = readFileSync(skillFile);
  if (raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) add(rel(skillFile), "starts with a UTF-8 BOM");
  const text = raw.toString("utf8");
  const lines = text.split(/\r?\n/);
  if (lines[0] !== "---") return add(rel(skillFile), "first line must be ---");
  const end = lines.indexOf("---", 1);
  if (end < 0) return add(rel(skillFile), "frontmatter is not closed");

  const fm = {};
  for (const line of lines.slice(1, end)) {
    const m = line.match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (m) fm[m[1]] = m[2];
    else if (line.trim()) add(rel(skillFile), `frontmatter line not in 'key: value' form: ${line.slice(0, 40)}`);
  }
  const name = fm.name ?? "";
  if (!name) add(rel(skillFile), "name missing");
  else {
    if (name !== folder) add(rel(skillFile), `name '${name}' differs from folder '${folder}'`);
    if (!NAME_RE.test(name) || name.length > MAX_NAME) add(rel(skillFile), `name '${name}' must be lowercase words joined by single hyphens, max ${MAX_NAME}`);
  }
  const desc = fm.description ?? "";
  if (!desc) add(rel(skillFile), "description missing");
  else {
    if (/^["']/.test(desc)) add(rel(skillFile), "description starts with a quote (breaks plain YAML scalar)");
    if (desc.includes(": ")) add(rel(skillFile), "description contains ': ' (breaks plain YAML scalar)");
    if (desc.includes(" #")) add(rel(skillFile), "description contains ' #' (YAML comment)");
    if (desc.length > MAX_DESCRIPTION) add(rel(skillFile), `description is ${desc.length} chars (max ${MAX_DESCRIPTION})`);
    else if (desc.length > WARN_DESCRIPTION) warnings.push(`${rel(skillFile)}: description is ${desc.length} chars (aim for <= ${WARN_DESCRIPTION})`);
  }
  if (lines.length > MAX_SKILL_LINES) add(rel(skillFile), `${lines.length} lines (max ${MAX_SKILL_LINES}); move detail to references/`);

  const mdFiles = walk(dir).filter((f) => f.endsWith(".md"));
  for (const md of mdFiles) {
    const body = readFileSync(md, "utf8");
    for (const m of body.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = m[1].split("#")[0];
      if (!target || /^[a-z]+:/i.test(target)) continue;
      if (!existsSync(resolve(dirname(md), target))) add(rel(md), `broken link ${m[1]}`);
    }
  }
  const refDir = join(dir, "references");
  if (existsSync(refDir)) {
    for (const f of readdirSync(refDir)) {
      if (!text.includes(`references/${f}`)) add(rel(join(refDir, f)), "not linked from SKILL.md (agents will never find it)");
    }
  }
}

function scanText(rel, text, add) {
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    const at = `${rel}:${i + 1}`;
    for (const [label, re] of SECRET_PATTERNS) if (re.test(line)) add(at, `possible secret (${label}); remove it and rotate the key if it was ever real`);
    for (const m of line.matchAll(EMAIL_RE)) if (!ALLOWED_EMAIL.test(m[0])) add(at, `email address '${m[0]}' (personal data); use name@example.com`);
    for (const m of line.matchAll(HOME_PATH_RE)) if (!ALLOWED_HOME.test(m[1])) add(at, `personal home path with user '${m[1]}'; use ~ or %USERPROFILE%`);
    if (rel.endsWith(".md") && DASH_RE.test(line)) add(at, "em or en dash; use a comma, colon, period or parentheses");
  });
}

function publishableFiles(root) {
  try {
    const out = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const top = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (resolve(top) === resolve(root)) {
      return out.split("\0").filter(Boolean).map((f) => join(root, f)).filter((f) => existsSync(f));
    }
  } catch {
    // Not a git repository (or git missing): fall back to walking the tree.
  }
  return walk(root);
}

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (entry.isFile()) files.push(full);
  }
  return files;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), ".."));
  const { problems, warnings } = validate(root);
  for (const w of warnings) console.log(`warn  ${w}`);
  for (const p of problems) console.log(`FAIL  ${p}`);
  console.log(problems.length ? `\n${problems.length} problem(s) found.` : "All skills valid. No secrets or personal data found.");
  process.exit(problems.length ? 1 : 0);
}
