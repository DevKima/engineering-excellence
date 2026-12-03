// Builds the README artwork (assets/banner.svg, assets/pyramid.svg) from code, so it can be regenerated.
// Direction: an inspection sheet. Graphite ink on drafting-grid paper, one ink color for the QC stamp,
// because the skill's whole point is proof that a check caught the defect. Animations are CSS keyframes
// inside the SVG (they run when GitHub shows the file as an image) and stop under prefers-reduced-motion.
// Usage: node scripts/build-readme-art.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "assets");
mkdirSync(out, { recursive: true });

const C = { paper: "#ECEEEA", sheet: "#FAFAF7", grid: "#DADFDA", gridBold: "#C9CFC9", ink: "#17191B", ink2: "#565C61", ink3: "#8A9095", stamp: "#C8321B" };
const SANS = "'Helvetica Neue', 'Segoe UI', Arial, sans-serif";
const MONO = "ui-monospace, 'JetBrains Mono', 'Cascadia Code', SFMono-Regular, Consolas, monospace";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const gridDefs = `
    <pattern id="g" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0V16" fill="none" stroke="${C.grid}" stroke-width="1"/></pattern>
    <pattern id="G" width="80" height="80" patternUnits="userSpaceOnUse"><rect width="80" height="80" fill="url(#g)"/><path d="M80 0H0V80" fill="none" stroke="${C.gridBold}" stroke-width="1"/></pattern>
    <filter id="rough" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2"/>
    </filter>
    <filter id="lift" x="-5%" y="-5%" width="110%" height="120%">
      <feDropShadow dx="0" dy="1" stdDeviation="1" flood-color="#111" flood-opacity="0.06"/>
      <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#111" flood-opacity="0.07"/>
    </filter>`;

// ---------- banner: the loop, animated ----------
{
  const W = 1280, H = 440, T = 9; // seconds per loop
  const sx = 690, sy = 46, sw = 536, sh = 348;
  const code = [
    ["1", "export function notifyLater(fn) {"],
    ["2", "  setTimeout(() => fn(), 0);"],
    ["3", "}"],
  ];
  const codeSvg = code.map(([n, t], i) => `<text x="${sx + 28}" y="${sy + 76 + i * 24}" fill="${C.ink3}">${n}</text><text x="${sx + 56}" y="${sy + 76 + i * 24}" fill="${C.ink}" xml:space="preserve">${esc(t)}</text>`).join("");
  const outLines = [
    ["$ npm test", C.ink2, 0],
    ["✗ no-zero-timer   notify.js:2", C.stamp, 1],
    ["  A zero-delay timer hides an ordering bug.", C.ink2, 2],
    ["  Fix the order in the caller.", C.ink2, 3],
  ];
  const outSvg = outLines.map(([t, col, k], i) => `<text class="o o${k}" x="${sx + 28}" y="${sy + 192 + i * 24}" fill="${col}" xml:space="preserve"${k === 1 ? ' font-weight="700"' : ""}>${esc(t)}</text>`).join("");
  const pct = (s) => `${((s / T) * 100).toFixed(2)}%`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="engineering-excellence. Every mistake becomes a check. Animation: a zero-delay timer hack appears in the code, the test fails naming the fix, and a PROVEN stamp lands.">
  <title>engineering-excellence: every mistake becomes a check</title>
  <defs>${gridDefs}
    <clipPath id="f"><rect width="${W}" height="${H}" rx="14"/></clipPath>
  </defs>
  <style>
    .hl { opacity: 0; animation: hl ${T}s infinite; }
    .o { opacity: 0; animation: o ${T}s infinite; }
    .o1 { animation-delay: .35s; } .o2 { animation-delay: .6s; } .o3 { animation-delay: .8s; }
    .stamp { opacity: 0; transform-box: fill-box; transform-origin: center; animation: st ${T}s infinite; }
    .cursor { animation: blink 1.1s steps(1) infinite; }
    @keyframes hl { 0%, ${pct(0.5)} { opacity: 0 } ${pct(0.9)}, ${pct(8.2)} { opacity: 1 } ${pct(8.7)}, 100% { opacity: 0 } }
    @keyframes o { 0%, ${pct(1.6)} { opacity: 0; transform: translateX(-6px) } ${pct(2.0)}, ${pct(8.2)} { opacity: 1; transform: none } ${pct(8.7)}, 100% { opacity: 0 } }
    @keyframes st {
      0%, ${pct(3.5)} { opacity: 0; transform: scale(1.45) }
      ${pct(3.68)} { opacity: 1; transform: scale(0.96) }
      ${pct(3.85)}, ${pct(8.2)} { opacity: 1; transform: scale(1) }
      ${pct(8.7)}, 100% { opacity: 0; transform: scale(1) }
    }
    @keyframes blink { 50% { opacity: 0 } }
    @media (prefers-reduced-motion: reduce) {
      .hl, .o, .stamp { animation: none; opacity: 1; transform: none }
      .cursor { animation: none }
    }
  </style>
  <g clip-path="url(#f)">
    <rect width="${W}" height="${H}" fill="${C.paper}"/>
    <rect width="${W}" height="${H}" fill="url(#G)"/>
    <g font-family="${MONO}" font-size="13" fill="${C.ink2}" letter-spacing="1.2">
      <text x="64" y="92">AGENT SKILL</text>
      <text x="196" y="92" fill="${C.ink3}">/ CLAUDE CODE · CODEX · CURSOR</text>
    </g>
    <g font-family="${SANS}" font-weight="700" fill="${C.ink}" letter-spacing="-1.6">
      <text x="60" y="164" font-size="56">Every mistake</text>
      <text x="60" y="226" font-size="56">becomes a check.</text>
    </g>
    <g font-family="${SANS}" font-size="19" fill="${C.ink2}">
      <text x="64" y="282">Your agent turns each correction into a test, lint rule</text>
      <text x="64" y="308">or constraint, and proves it fires before saying done.</text>
    </g>
    <g font-family="${MONO}" font-size="14" fill="${C.ink}">
      <rect x="64" y="340" width="264" height="34" rx="6" fill="${C.sheet}" stroke="${C.gridBold}"/>
      <text x="80" y="362">engineering-excellence<tspan class="cursor" fill="${C.stamp}">_</tspan></text>
    </g>
    <g filter="url(#lift)">
      <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="10" fill="${C.sheet}" stroke="${C.gridBold}"/>
    </g>
    <g font-family="${MONO}" font-size="14" style="font-variant-ligatures:none">
      <text x="${sx + 28}" y="${sy + 34}" font-size="12" fill="${C.ink3}" letter-spacing=".6">src/services/notify.js</text>
      <line x1="${sx}" y1="${sy + 48}" x2="${sx + sw}" y2="${sy + 48}" stroke="${C.grid}"/>
      <rect class="hl" x="${sx + 1}" y="${sy + 82}" width="${sw - 2}" height="24" fill="${C.stamp}" fill-opacity=".1"/>
      <rect class="hl" x="${sx + 1}" y="${sy + 82}" width="3" height="24" fill="${C.stamp}"/>
      ${codeSvg}
      <line x1="${sx}" y1="${sy + 160}" x2="${sx + sw}" y2="${sy + 160}" stroke="${C.grid}"/>
      ${outSvg}
    </g>
    <g transform="translate(${sx + sw - 184} ${sy + sh - 80}) rotate(-6)">
      <g class="stamp" filter="url(#rough)">
        <rect x="0" y="0" width="150" height="60" rx="6" fill="none" stroke="${C.stamp}" stroke-width="3.5"/>
        <rect x="7" y="7" width="136" height="46" rx="3" fill="none" stroke="${C.stamp}" stroke-width="1.5"/>
        <text x="75" y="39" text-anchor="middle" font-family="${MONO}" font-size="24" font-weight="700" fill="${C.stamp}" letter-spacing="3">PROVEN</text>
      </g>
    </g>
  </g>
  <rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="14" fill="none" stroke="${C.gridBold}"/>
</svg>
`;
  writeFileSync(join(out, "banner.svg"), svg);
}

// ---------- pyramid: a defect falls and is caught at the highest layer that can hold it ----------
{
  const W = 1280, H = 500, T = 6;
  const layers = [
    ["1", "Codebase", "APIs that cannot be misused, layers in folder names"],
    ["2", "Static analysis", "types, lint rules that name the fix, DB constraints"],
    ["3", "Verification", "the agent runs the real app and attaches evidence"],
    ["4", "Prose", "a few lines of judgment in AGENTS.md"],
    ["5", "Human review", "intent, taste, the final call"],
  ];
  const fills = ["url(#h0)", "url(#h1)", "url(#h2)", "url(#h3)", "none"];
  const cx = 330, top = 92, h = 58, gap = 12, maxW = 500, minW = 140;
  const shapes = layers.map(([n, name, note], i) => {
    const y = top + i * (h + gap);
    const w0 = maxW - ((maxW - minW) * i) / layers.length;
    const w1 = maxW - ((maxW - minW) * (i + 1)) / layers.length;
    const d = `M${cx - w0 / 2} ${y} H${cx + w0 / 2} L${cx + w1 / 2} ${y + h} H${cx - w1 / 2} Z`;
    const dash = i === 4 ? ' stroke-dasharray="5 5"' : "";
    const labelFill = i === 0 ? C.sheet : C.ink;
    const plate = i === 0 ? "" : `<rect x="${cx - name.length * 6 - 34}" y="${y + h / 2 - 14}" width="${name.length * 12 + 68}" height="28" rx="4" fill="${C.sheet}"/>`;
    return `<g class="L" style="animation-delay:${(i * 0.09).toFixed(2)}s">
      <path d="${d}" fill="${fills[i]}" stroke="${C.ink}" stroke-width="1.5"${dash}/>
      ${plate}
      <text x="${cx}" y="${y + h / 2 + 6}" text-anchor="middle" font-family="${SANS}" font-size="17" font-weight="700" fill="${labelFill}">${n}  ${esc(name)}</text>
      <line x1="${cx + w0 / 2 + 14}" y1="${y + h / 2}" x2="${cx + maxW / 2 + 46}" y2="${y + h / 2}" stroke="${C.ink3}" stroke-dasharray="2 4"/>
      <text x="${cx + maxW / 2 + 60}" y="${y + h / 2 + 5}" font-family="${SANS}" font-size="16" fill="${C.ink}">${esc(note)}</text>
    </g>`;
  }).join("\n    ");
  const hatch = (id, gapPx, w) => `<pattern id="${id}" width="${gapPx}" height="${gapPx}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${gapPx}" height="${gapPx}" fill="${C.sheet}"/><line x1="0" y1="0" x2="0" y2="${gapPx}" stroke="${C.ink}" stroke-width="${w}"/></pattern>`;
  const pct = (s) => `${((s / T) * 100).toFixed(2)}%`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="The trust pyramid, widest and most trusted first: 1 codebase, 2 static analysis, 3 verification, 4 prose, 5 human review. A defect falls and is caught by the codebase layer.">
  <title>Fix every mistake at the highest layer that can hold it</title>
  <defs>${gridDefs}
    <clipPath id="f"><rect width="${W}" height="${H}" rx="14"/></clipPath>
    <pattern id="h0" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="${C.ink}"/></pattern>
    ${hatch("h1", 5, 2.2)}
    ${hatch("h2", 8, 1.4)}
    ${hatch("h3", 13, 1)}
  </defs>
  <style>
    .L { opacity: 0; animation: in .5s cubic-bezier(.23,1,.32,1) forwards; }
    @keyframes in { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
    .drop { animation: drop ${T}s cubic-bezier(.55,0,1,.45) infinite; }
    .ring { opacity: 0; transform-box: fill-box; transform-origin: center; animation: ring ${T}s infinite; }
    .tag { opacity: 0; animation: tag ${T}s infinite; }
    @keyframes drop { 0%, ${pct(0.6)} { transform: translateY(-80px); opacity: 0 } ${pct(0.8)} { opacity: 1 } ${pct(1.5)} { transform: translateY(0); opacity: 1 } ${pct(4.8)} { transform: translateY(0); opacity: 1 } ${pct(5.3)}, 100% { transform: translateY(0); opacity: 0 } }
    @keyframes ring { 0%, ${pct(1.5)} { opacity: 0; transform: scale(.4) } ${pct(1.6)} { opacity: .9 } ${pct(2.4)}, 100% { opacity: 0; transform: scale(2.4) } }
    @keyframes tag { 0%, ${pct(1.7)} { opacity: 0 } ${pct(2.1)}, ${pct(4.8)} { opacity: 1 } ${pct(5.3)}, 100% { opacity: 0 } }
    @media (prefers-reduced-motion: reduce) { .L, .drop, .tag { animation: none; opacity: 1; transform: none } .ring { display: none } }
  </style>
  <g clip-path="url(#f)">
    <rect width="${W}" height="${H}" fill="${C.paper}"/>
    <rect width="${W}" height="${H}" fill="url(#G)"/>
    <text x="${cx - maxW / 2}" y="52" font-family="${MONO}" font-size="13" fill="${C.ink2}" letter-spacing="1.2">FIX EVERY MISTAKE AT THE HIGHEST LAYER THAT CAN HOLD IT</text>
    ${shapes}
    <g class="drop">
      <circle cx="${cx + 60}" cy="${top - 11}" r="9" fill="${C.stamp}"/>
      <path d="M${cx + 56} ${top - 15} l8 8 M${cx + 64} ${top - 15} l-8 8" stroke="${C.sheet}" stroke-width="2" stroke-linecap="round"/>
    </g>
    <circle class="ring" cx="${cx + 60}" cy="${top - 2}" r="10" fill="none" stroke="${C.stamp}" stroke-width="2"/>
    <g class="tag" font-family="${MONO}" font-size="13" fill="${C.stamp}" font-weight="700">
      <path d="M${cx + 76} ${top - 12} h40" stroke="${C.stamp}" stroke-width="1.5"/>
      <text x="${cx + 124}" y="${top - 7}">caught here, before any prose</text>
    </g>
    <g font-family="${MONO}" font-size="13" fill="${C.ink3}"><text x="${cx - maxW / 2}" y="${top + 5 * (h + gap) + 30}">top: cheap, deterministic, runs on every change</text><text x="${cx + maxW / 2 + 60}" y="${top + 5 * (h + gap) + 30}">bottom: slow, human, last resort</text></g>
  </g>
  <rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="14" fill="none" stroke="${C.gridBold}"/>
</svg>
`;
  writeFileSync(join(out, "pyramid.svg"), svg);
}
console.log("wrote assets/banner.svg and assets/pyramid.svg");
