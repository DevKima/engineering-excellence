import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const TOOL = fileURLToPath(new URL("../../../skills/engineering-excellence/scripts/rules-audit.mjs", import.meta.url));
const sample = JSON.parse(readFileSync("sample.json", "utf8"));
const rows = [];
for (const r of sample) {
  const d = `repos/${r.full.replace("/", "__")}`;
  if (!existsSync(`${d}/.done`)) { rows.push({ repo: r.full, stars: r.stars, error: "clone failed" }); continue; }
  const rep = JSON.parse(execFileSync(process.execPath, [TOOL, d, "--json"], { encoding: "utf8", maxBuffer: 256 << 20 }));
  rows.push({ repo: r.full, stars: r.stars, sha: readFileSync(`${d}/.sha`, "utf8").trim(), instructionFiles: rep.instructionFiles.length, enforcerFiles: rep.enforcerFiles, rules: rep.rules, checkable: rep.checkable, enforced: rep.enforced, coverage: rep.checkable ? rep.coverage : null, items: rep.items });
}
writeFileSync("results.json", JSON.stringify(rows, null, 1));
const ok = rows.filter((r) => !r.error);
const withCheckable = ok.filter((r) => r.checkable > 0);
const cov = withCheckable.map((r) => r.coverage).sort((a, b) => a - b);
const med = cov.length % 2 ? cov[(cov.length - 1) / 2] : (cov[cov.length / 2 - 1] + cov[cov.length / 2]) / 2;
const sum = (k) => ok.reduce((s, r) => s + r[k], 0);
console.log({ audited: ok.length, failed: rows.length - ok.length, withCheckable: withCheckable.length,
  directiveLines: sum("rules"), checkable: sum("checkable"), enforced: sum("enforced"),
  pooledCoverage: Math.round(100 * sum("enforced") / sum("checkable")), medianCoverage: med,
  zeroCoverage: cov.filter((c) => c === 0).length, under25: cov.filter((c) => c < 25).length, atLeast75: cov.filter((c) => c >= 75).length });
