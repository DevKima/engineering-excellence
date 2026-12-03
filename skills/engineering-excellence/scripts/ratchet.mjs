#!/usr/bin/env node
// Ratchet: block new occurrences of a bad pattern today, let the old ones only go down.
// Works for any language: a rule is a regex counted over tracked files. No dependencies. Node 18+.
//
//   node ratchet.mjs init --name no-timer-fix --pattern "setTimeout\(.*,\s*0\)" --paths src --message "Fix the ordering bug instead of deferring with a timer."
//   node ratchet.mjs check            # CI: fails when a count goes above its baseline
//   node ratchet.mjs update           # after cleanup: lowers baselines to the current counts (never raises)
//
// Options: --config <file> (default .ratchet.json in the current directory), --root <dir> (default: current directory)
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";

const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback;
};
const root = resolve(opt("root", "."));
const configPath = resolve(root, opt("config", ".ratchet.json"));
const SKIP = new Set([".git", "node_modules", "dist", "build", ".next", "coverage", "vendor", ".venv", "target"]);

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

function count(rule, files) {
  const re = new RegExp(rule.pattern, rule.flags ?? "");
  const paths = (rule.paths ?? [""]).map((p) => p.replace(/\\/g, "/").replace(/\/$/, ""));
  const exts = rule.extensions;
  const hits = [];
  for (const f of files) {
    if (!paths.some((p) => p === "" || f === p || f.startsWith(`${p}/`))) continue;
    if (exts && !exts.includes(extname(f))) continue;
    const full = join(root, f);
    let text;
    try {
      if (statSync(full).size > 1024 * 1024) continue;
      text = readFileSync(full, "utf8");
    } catch { continue; }
    text.split(/\r?\n/).forEach((line, i) => { if (re.test(line)) hits.push(`${f}:${i + 1}`); });
  }
  return hits;
}

const load = () => (existsSync(configPath) ? JSON.parse(readFileSync(configPath, "utf8")) : { rules: [] });
const save = (cfg) => writeFileSync(configPath, `${JSON.stringify(cfg, null, 2)}\n`);

function main() {
  if (!["init", "check", "update"].includes(cmd)) {
    console.log("usage: ratchet.mjs init|check|update [--config .ratchet.json] [--root .]");
    return 2;
  }
  const cfg = load();
  const files = listFiles();

  if (cmd === "init") {
    const name = opt("name");
    const pattern = opt("pattern");
    const message = opt("message");
    if (!name || !pattern || !message) {
      console.log("init needs --name, --pattern and --message (the message tells the next agent what to do instead)");
      return 2;
    }
    if (cfg.rules.some((r) => r.name === name)) {
      console.log(`rule '${name}' already exists in ${configPath}`);
      return 2;
    }
    const rule = { name, pattern, paths: opt("paths", "").split(",").filter(Boolean), message };
    const exts = opt("extensions");
    if (exts) rule.extensions = exts.split(",");
    rule.max = count(rule, files).length;
    cfg.rules.push(rule);
    save(cfg);
    console.log(`added '${name}' with baseline ${rule.max} (new occurrences now fail 'check')`);
    return 0;
  }

  let failed = 0;
  for (const rule of cfg.rules) {
    const hits = count(rule, files);
    const max = rule.max ?? hits.length;
    if (cmd === "update") {
      const next = Math.min(max, hits.length);
      if (next < max) console.log(`${rule.name}: baseline ${max} -> ${next}`);
      rule.max = next;
      continue;
    }
    if (hits.length > max) {
      failed++;
      console.log(`FAIL ${rule.name}: ${hits.length} occurrences, baseline is ${max}.`);
      console.log(`     ${rule.message}`);
      for (const h of hits.slice(0, 10)) console.log(`     ${h}`);
      if (hits.length > 10) console.log(`     ... ${hits.length - 10} more`);
    } else if (hits.length < max) {
      console.log(`ok   ${rule.name}: ${hits.length}/${max}. Progress. Run 'ratchet.mjs update' to lock it in.`);
    } else {
      console.log(`ok   ${rule.name}: ${hits.length}/${max}`);
    }
  }
  if (cmd === "update") {
    save(cfg);
    console.log("baselines updated");
    return 0;
  }
  return failed ? 1 : 0;
}

process.exitCode = main();
