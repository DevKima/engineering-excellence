import { readFileSync, writeFileSync } from "node:fs";
const picks = JSON.parse(readFileSync("picks.json", "utf8"));
const out = [1, 2, 3, 4].flatMap((b) => JSON.parse(readFileSync(`judge/out-${b}.json`, "utf8")));
const by = new Map(out.map((o) => [o.id, o]));
const missing = picks.filter((p) => !by.has(p.id)).map((p) => p.id);
const rows = picks.map((p) => ({ ...p, ...by.get(p.id) }));
writeFileSync("judged.json", JSON.stringify(rows, null, 1));
const c = (v) => rows.filter((r) => r.verdict === v).length;
const E = c("ENFORCED"), N = c("NOT_ENFORCED"), J = c("JUDGMENT"), X = c("NOT_A_RULE");
const n = E + N, p = E / n;
// Wilson 95% interval
const z = 1.96, den = 1 + z * z / n, ctr = (p + z * z / (2 * n)) / den, half = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / den;
console.log({ total: rows.length, missing, ENFORCED: E, NOT_ENFORCED: N, JUDGMENT: J, NOT_A_RULE: X, checkableRules: n,
  enforcedPct: +(100 * p).toFixed(1), ci95: [+(100 * (ctr - half)).toFixed(1), +(100 * (ctr + half)).toFixed(1)] });
// tool vs human, on rules that are real and checkable
const real = rows.filter((r) => r.verdict === "ENFORCED" || r.verdict === "NOT_ENFORCED");
const tp = real.filter((r) => r.toolVerdict === "enforced" && r.verdict === "ENFORCED").length;
const fp = real.filter((r) => r.toolVerdict === "enforced" && r.verdict === "NOT_ENFORCED").length;
const fn = real.filter((r) => r.toolVerdict !== "enforced" && r.verdict === "ENFORCED").length;
const tn = real.filter((r) => r.toolVerdict !== "enforced" && r.verdict === "NOT_ENFORCED").length;
const toolSaysEnfOnNonRules = rows.filter((r) => r.toolVerdict === "enforced" && (r.verdict === "JUDGMENT" || r.verdict === "NOT_A_RULE")).length;
console.log({ tool: { tp, fp, fn, tn, agreement: +((tp + tn) / real.length * 100).toFixed(1), toolEnforcedOnNonRules: toolSaysEnfOnNonRules } });
console.log("conf:", ["high", "medium", "low"].map((k) => k + "=" + rows.filter((r) => r.confidence === k).length).join(" "));
for (const r of rows.filter((r) => r.verdict === "ENFORCED")) console.log(`E ${r.id} ${r.repo} [tool:${r.toolVerdict}] ${r.evidence.slice(0, 150)}`);
