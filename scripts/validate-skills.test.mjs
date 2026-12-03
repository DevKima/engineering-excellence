// Proves each check in validate-skills.mjs fires on the defect it exists for.
// Run: node --test scripts/
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validate } from "./validate-skills.mjs";

const GOOD_SKILL = ["---", "name: demo-skill", "description: Does a demo thing. Use when testing the validator.", "---", "", "# Demo", "", "See [ref](references/a.md).", ""].join("\n");

function makeRepo(files) {
  const root = mkdtempSync(join(tmpdir(), "skills-validator-"));
  for (const [path, content] of Object.entries(files)) {
    const full = join(root, path);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content);
  }
  return root;
}

function problemsFor(files) {
  const root = makeRepo(files);
  try {
    return validate(root).problems.join("\n");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const base = { "skills/demo-skill/SKILL.md": GOOD_SKILL, "skills/demo-skill/references/a.md": "# A\n" };

test("a well-formed skill passes", () => {
  assert.equal(problemsFor(base), "");
});

test("name must match the folder", () => {
  assert.match(problemsFor({ ...base, "skills/demo-skill/SKILL.md": GOOD_SKILL.replace("name: demo-skill", "name: other") }), /differs from folder/);
});

test("description with colon-space is rejected", () => {
  assert.match(problemsFor({ ...base, "skills/demo-skill/SKILL.md": GOOD_SKILL.replace("Does a demo thing.", "Does this: a demo.") }), /contains ': '/);
});

test("broken relative link is rejected", () => {
  assert.match(problemsFor({ ...base, "skills/demo-skill/references/a.md": "see [x](missing.md)\n" }), /broken link missing\.md/);
});

test("reference not linked from SKILL.md is rejected", () => {
  assert.match(problemsFor({ ...base, "skills/demo-skill/references/orphan.md": "# O\n" }), /orphan\.md: not linked/);
});

test("em dash in markdown is rejected", () => {
  assert.match(problemsFor({ ...base, "README.md": "Fast \u2014 and safe\n" }), /em or en dash/);
});

test("tokens and keys are rejected", () => {
  const fakeGithub = "gh" + "p_" + "a".repeat(36);
  const fakeAnthropic = "sk-" + "ant-" + "b".repeat(30);
  const fakeKeyBlock = "-----BEGIN " + "RSA PRIVATE KEY-----";
  const out = problemsFor({ ...base, "notes.txt": `${fakeGithub}\n${fakeAnthropic}\n${fakeKeyBlock}\n` });
  assert.match(out, /GitHub token/);
  assert.match(out, /Anthropic key/);
  assert.match(out, /Private key block/);
});

test("personal email is rejected, example and noreply are allowed", () => {
  const personal = "someone" + "@" + "gmail.com";
  assert.match(problemsFor({ ...base, "README.md": `contact ${personal}\n` }), /email address/);
  assert.equal(problemsFor({ ...base, "README.md": "demo@example.com and 1+bot@users.noreply.github.com\n" }), "");
});

test("personal home path is rejected, placeholders are allowed", () => {
  const real = "C:" + "\\Users\\" + "maria\\.claude";
  assert.match(problemsFor({ ...base, "README.md": `path ${real}\n` }), /personal home path/);
  assert.equal(problemsFor({ ...base, "README.md": "path %USERPROFILE%\\.claude and ~/.claude and C:\\Users\\<you>\\.claude\n" }), "");
});

test("files inside .overclock-app are never scanned or published", () => {
  const fakeGithub = "gh" + "p_" + "c".repeat(36);
  assert.equal(problemsFor({ ...base, ".overclock-app/state.json": fakeGithub }), "");
});
