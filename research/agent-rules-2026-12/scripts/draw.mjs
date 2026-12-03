import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const rows = JSON.parse(readFileSync("results.json", "utf8"));
let s = 777; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const picks = [];
for (const r of rows) {
  const pool = r.items.filter((i) => i.status !== "judgment");
  if (!pool.length) continue;
  const it = pool[Math.floor(rnd() * pool.length)];
  const dir = `repos/${r.repo.replace("/", "__")}`;
  const [file, ln] = [it.at.slice(0, it.at.lastIndexOf(":")), +it.at.slice(it.at.lastIndexOf(":") + 1)];
  const lines = readFileSync(`${dir}/${file}`, "utf8").split(/\r?\n/);
  picks.push({ id: `R${String(picks.length + 1).padStart(2, "0")}`, repo: r.repo, sha: r.sha, clone: `${process.cwd().split("\\").join("/")}/${dir}`, at: it.at,
    rule: lines[ln - 1].trim(), context: lines.slice(Math.max(0, ln - 3), ln + 2).join("\n"), toolVerdict: it.status, toolBy: it.enforcedBy });
}
writeFileSync("picks.json", JSON.stringify(picks, null, 1));
mkdirSync("judge", { recursive: true });
const n = 4, size = Math.ceil(picks.length / n);
for (let b = 0; b < n; b++) {
  const batch = picks.slice(b * size, (b + 1) * size).map(({ toolVerdict, toolBy, ...rest }) => rest);
  writeFileSync(`judge/batch-${b + 1}.json`, JSON.stringify(batch, null, 1));
}
console.log(picks.length, "rules;", picks.filter((p) => p.toolVerdict === "enforced").length, "tool says enforced");
