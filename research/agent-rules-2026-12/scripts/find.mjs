// Top GitHub repos by stars (active), then which have agent instruction files at the root.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const gh = (args) => JSON.parse(execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 << 20 }));
const repos = [];
for (let page = 1; page <= 10; page++) {
  const r = gh(["api", "-X", "GET", "search/repositories", "-f", "q=stars:>15000 pushed:>2026-10-01", "-f", "sort=stars", "-f", "order=desc", "-f", "per_page=100", "-f", `page=${page}`]);
  for (const it of r.items) repos.push({ full: it.full_name, stars: it.stargazers_count, lang: it.language, archived: it.archived });
  if (r.items.length < 100) break;
}
console.error("candidates", repos.length);
const FILES = { agents: "AGENTS.md", claude: "CLAUDE.md", copilot: ".github/copilot-instructions.md", cursor: ".cursorrules", gemini: "GEMINI.md" };
const out = [];
for (let i = 0; i < repos.length; i += 40) {
  const chunk = repos.slice(i, i + 40);
  const q = "query{" + chunk.map((r, j) => {
    const [o, n] = r.full.split("/");
    return `r${j}: repository(owner:${JSON.stringify(o)}, name:${JSON.stringify(n)}){ ` + Object.entries(FILES).map(([k, f]) => `${k}: object(expression:${JSON.stringify("HEAD:" + f)}){ ... on Blob { byteSize } }`).join(" ") + " }";
  }).join(" ") + "}";
  const d = gh(["api", "graphql", "-f", `query=${q}`]).data;
  chunk.forEach((r, j) => {
    const x = d[`r${j}`]; if (!x) return;
    const has = Object.keys(FILES).filter((k) => x[k]);
    out.push({ ...r, has });
  });
}
writeFileSync("candidates.json", JSON.stringify(out, null, 1));
const withAgent = out.filter((r) => r.has.includes("agents") || r.has.includes("claude"));
console.log("total", out.length, "| with AGENTS.md or CLAUDE.md:", withAgent.length, "| any instruction file:", out.filter((r) => r.has.length).length);
// The study sample: the 100 most-starred of those, no hand filtering.
writeFileSync("sample.json", JSON.stringify(withAgent.sort((a, b) => b.stars - a.stars).slice(0, 100), null, 1));
