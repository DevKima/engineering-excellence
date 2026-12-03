// Builds the README artwork (assets/banner.svg, assets/pyramid.svg) from code, so it can be regenerated.
// Palette: deep-space near-black + amber phosphor, the color the bundled tools print in a terminal and the
// same family as the maintainer's profile. Usage: node scripts/build-readme-art.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "assets");
mkdirSync(out, { recursive: true });

const C = { void: "#06080C", panel: "#0C1016", line: "#FFB000", amber: "#FFB000", text: "#F2E6CC", muted: "#8F8878", dim: "#5E594E", ice: "#CFE0E6" };
const MONO = "ui-monospace, 'JetBrains Mono', 'Cascadia Code', SFMono-Regular, Consolas, monospace";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

let seed = 21;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const stars = (w, h, n) => Array.from({ length: n }, () => {
  const r = rnd() < 0.92 ? 0.4 + rnd() * 0.6 : 1.2;
  return `<circle cx="${(rnd() * w).toFixed(1)}" cy="${(rnd() * h).toFixed(1)}" r="${r.toFixed(2)}" fill="${C.ice}" fill-opacity="${(0.15 + rnd() * 0.45).toFixed(2)}"/>`;
}).join("");

// ---------- banner ----------
{
  const W = 1280, H = 440;
  // Real output of scripts/trust-audit.mjs on the test fixture used in the evals (trimmed).
  const term = [
    ["$ node trust-audit.mjs .", C.muted],
    ["", C.text],
    ["Trust level 1/4|Checked by hand", C.text, 700],
    ["Guardrail score 17/100", C.amber],
    ["", C.text],
    ["[~] Automated tests|only 1 test file", C.text],
    ["[ ] CI runs checks|no CI config found", C.muted],
    ["[ ] Module boundaries|not enforced", C.muted],
    ["", C.text],
    ["Weeds agents will copy", C.text, 700],
    ["1  timer used as a fix|notify.js", C.amber],
    ["1  swallowed error|notify.js", C.amber],
    ["", C.text],
    ["Prose debt: 4 rules nobody enforces", C.text],
  ];
  const tx = 700, ty = 54, tw = 530, th = 336;
  const lines = term.map(([t, col, wt], i) => t.split("|").map((part, k) => `<text x="${tx + 26 + k * 236}" y="${ty + 58 + i * 19.5}" fill="${col}"${wt ? ` font-weight="${wt}"` : ""}>${esc(part)}</text>`).join("")).join("\n      ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="engineering-excellence: every mistake your agent makes becomes a check it cannot repeat. Shows real output of the trust audit tool.">
  <defs>
    <radialGradient id="warm" cx="${W - 40}" cy="-30" r="520" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#FFB24A" stop-opacity="0.30"/>
      <stop offset="0.35" stop-color="#FF7A1A" stop-opacity="0.10"/>
      <stop offset="1" stop-color="#FF7A1A" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="f"><rect width="${W}" height="${H}" rx="16"/></clipPath>
  </defs>
  <g clip-path="url(#f)">
    <rect width="${W}" height="${H}" fill="${C.void}"/>
    ${stars(W, H, 160)}
    <rect width="${W}" height="${H}" fill="url(#warm)"/>
    <g font-family="${MONO}">
      <text x="64" y="118" font-size="15" fill="${C.amber}" letter-spacing="1.5">SKILL FOR AI CODING AGENTS</text>
      <text x="62" y="176" font-size="50" font-weight="700" fill="${C.text}" letter-spacing="-1.5">engineering-</text>
      <text x="62" y="232" font-size="50" font-weight="700" fill="${C.text}" letter-spacing="-1.5">excellence</text>
      <text x="64" y="286" font-size="19" fill="${C.text}" fill-opacity="0.9">Every mistake your agent makes becomes</text>
      <text x="64" y="312" font-size="19" fill="${C.text}" fill-opacity="0.9">a check it can never repeat.</text>
      <text x="64" y="366" font-size="14" fill="${C.muted}">4 tools  ·  any language  ·  Claude Code, Codex, Cursor</text>
    </g>
    <g>
      <rect x="${tx}" y="${ty}" width="${tw}" height="${th}" rx="12" fill="${C.panel}" fill-opacity="0.92" stroke="${C.line}" stroke-opacity="0.28"/>
      <line x1="${tx}" y1="${ty + 34}" x2="${tx + tw}" y2="${ty + 34}" stroke="${C.line}" stroke-opacity="0.18"/>
      <text x="${tx + 18}" y="${ty + 22}" font-family="${MONO}" font-size="12" fill="${C.dim}">~/orders-api</text>
      <g font-family="${MONO}" font-size="14">
      ${lines}
      </g>
    </g>
  </g>
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="16" fill="none" stroke="${C.line}" stroke-opacity="0.18"/>
</svg>
`;
  writeFileSync(join(out, "banner.svg"), svg);
}

// ---------- pyramid ----------
{
  const W = 1280, H = 470;
  const layers = [
    ["1", "Codebase", "APIs that cannot be misused, boundaries in folder names", 0.9],
    ["2", "Static analysis", "types, lint rules that name the fix, constraints, CI", 0.68],
    ["3", "Verification", "the agent drives the real app, property tests", 0.46],
    ["4", "Prose", "a few lines of judgment in AGENTS.md", 0.24],
    ["5", "Human review", "evidence and intent", 0],
  ];
  const cx = 300, top = 56, h = 64, gap = 10, maxW = 480, minW = 130;
  const shapes = layers.map(([n, name, note, op], i) => {
    const y = top + i * (h + gap);
    const w0 = maxW - ((maxW - minW) * i) / layers.length;
    const w1 = maxW - ((maxW - minW) * (i + 1)) / layers.length;
    const path = `M${cx - w0 / 2} ${y} H${cx + w0 / 2} L${cx + w1 / 2} ${y + h} H${cx - w1 / 2} Z`;
    const fill = op ? `fill="${C.amber}" fill-opacity="${op}"` : `fill="none" stroke="${C.amber}" stroke-opacity="0.7" stroke-dasharray="4 5"`;
    const textCol = op >= 0.46 ? C.void : C.text;
    return `<path d="${path}" ${fill}/>
    <text x="${cx}" y="${y + h / 2 + 6}" text-anchor="middle" font-size="19" font-weight="700" fill="${textCol}">${n}  ${esc(name)}</text>
    <line x1="${cx + w0 / 2 + 18}" y1="${y + h / 2}" x2="${cx + maxW / 2 + 54}" y2="${y + h / 2}" stroke="${C.amber}" stroke-opacity="0.25"/>
    <text x="${cx + maxW / 2 + 66}" y="${y + h / 2 + 5}" font-size="15" fill="${C.text}" fill-opacity="0.88">${esc(note)}</text>`;
  }).join("\n    ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="The trust pyramid: 1 codebase, 2 static analysis, 3 verification, 4 prose, 5 human review. Fix every mistake at the highest layer that can hold it.">
  <defs><clipPath id="f"><rect width="${W}" height="${H}" rx="16"/></clipPath></defs>
  <g clip-path="url(#f)" font-family="${MONO}">
    <rect width="${W}" height="${H}" fill="${C.void}"/>
    ${stars(W, H, 90)}
    ${shapes}
    <text x="${cx - maxW / 2}" y="${top + 5 * (h + gap) + 34}" font-size="14" fill="${C.muted}">cheap, deterministic, runs on every change  ↑      expensive, human, last resort  ↓</text>
  </g>
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="16" fill="none" stroke="${C.line}" stroke-opacity="0.18"/>
</svg>
`;
  writeFileSync(join(out, "pyramid.svg"), svg);
}
console.log("wrote assets/banner.svg and assets/pyramid.svg");
