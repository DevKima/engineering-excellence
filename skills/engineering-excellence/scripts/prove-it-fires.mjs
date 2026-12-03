#!/usr/bin/env node
// Prove a safeguard fires: inject the defect, watch the check fail, restore, watch it pass.
// A check you never saw fail is unproven. No dependencies. Node 18+.
//
// Probe mode (new file that violates the rule):
//   node prove-it-fires.mjs --run "npx eslint src" --probe src/__probe__.ts --content "import x from '../db/store'" [--expect "routes -> db"]
// Mutation mode (temporarily undo a fix in an existing file):
//   node prove-it-fires.mjs --run "npm test" --mutate src/pricing.js --find "Math.max(0, total)" --replace "total" [--expect "negative"]
//
// The original file is always restored (also on Ctrl+C). Exit 0 = proven, 1 = not proven, 2 = usage error.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const run = opt("run");
const expect = opt("expect");
const probe = opt("probe");
const mutate = opt("mutate");

function usage(msg) {
  console.log(`${msg}\nusage: prove-it-fires.mjs --run "<check command>" (--probe <new file> --content <text> | --content-file <file> | --mutate <file> --find <text> --replace <text>) [--expect <text in failure output>]`);
  process.exit(2);
}
if (!run) usage("missing --run");
if (!probe === !mutate) usage("use exactly one of --probe or --mutate");

const exec = () => {
  const r = spawnSync(run, { shell: true, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  return { code: r.status ?? 1, output: `${r.stdout ?? ""}${r.stderr ?? ""}` };
};

let restore = () => {};
const cleanupAndExit = (code) => { restore(); process.exit(code); };
process.on("SIGINT", () => cleanupAndExit(130));
process.on("SIGTERM", () => cleanupAndExit(143));

let label;
if (probe) {
  const path = resolve(probe);
  if (existsSync(path)) usage(`refusing to overwrite existing file ${probe}`);
  const contentFile = opt("content-file");
  const content = contentFile ? readFileSync(contentFile, "utf8") : opt("content");
  if (content === undefined) usage("probe mode needs --content or --content-file");
  const createdDir = !existsSync(dirname(path));
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  restore = () => {
    rmSync(path, { force: true });
    if (createdDir) rmSync(dirname(path), { recursive: true, force: true });
    restore = () => {};
  };
  label = `probe file ${probe}`;
} else {
  const path = resolve(mutate);
  const find = opt("find");
  const replace = opt("replace");
  if (find === undefined || replace === undefined) usage("mutate mode needs --find and --replace");
  if (!existsSync(path)) usage(`file not found: ${mutate}`);
  const original = readFileSync(path);
  const text = original.toString("utf8");
  const n = text.split(find).length - 1;
  if (n !== 1) usage(`--find must match exactly once in ${mutate} (found ${n})`);
  writeFileSync(path, text.replace(find, replace));
  restore = () => { writeFileSync(path, original); restore = () => {}; };
  label = `mutation of ${mutate}`;
}

let broken;
try {
  broken = exec();
} finally {
  restore();
}
const clean = exec();

const firedOnDefect = broken.code !== 0;
const messageOk = expect === undefined || broken.output.includes(expect);
const proven = firedOnDefect && messageOk && clean.code === 0;
const tail = (s) => s.trim().split(/\r?\n/).slice(-8).map((l) => `    ${l}`).join("\n");

console.log(`With the defect (${label}): exit ${broken.code} ${firedOnDefect ? "(check fired)" : "(CHECK DID NOT FIRE)"}`);
if (expect !== undefined) console.log(`  expected message "${expect}": ${messageOk ? "found" : "NOT FOUND"}`);
console.log(tail(broken.output));
console.log(`After restoring: exit ${clean.code} ${clean.code === 0 ? "(clean)" : "(still failing: fix this first, the proof is inconclusive)"}`);
if (clean.code !== 0) console.log(tail(clean.output));
console.log(proven ? "\nPROVEN: the safeguard catches this defect." : "\nNOT PROVEN: see above.");
process.exit(proven ? 0 : 1);
