#!/usr/bin/env node
// Regenerates the HarmonyOS launcher/start icons for the Legatum HAP from the
// game's brand mark (app/public/favicon.svg: dark lambda + red star on parchment).
//
// Usage: node tools/harmonyos/make-icons.mjs
// Requires sharp — resolved from app/node_modules; the HAP build itself never
// runs this script, the generated PNGs are committed to the tree.
//
// Outputs (both copies, AppScope and entry):
//   background.png  1024x1024  parchment field, full bleed (no transparency)
//   foreground.png  1024x1024  emblem inside the ~2/3 center safe zone
//   startIcon.png    144x144   opaque start-window icon (full emblem on parchment)

import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(path.join(repo, "app", "package.json"));
const sharp = require("sharp");

const INK = "#2b2419";
const PARCHMENT = "#f2ead8";
const PARCHMENT_DEEP = "#e6dcc4";
const RED = "#9a3322";

// The brand mark: circle badge, lambda, four-point star (from favicon.svg).
// viewBox 0 0 1024 1024.
function emblemSvg({ size = 620, ring = true, parchment = true }) {
  const cx = 512;
  const cy = 512;
  const r = size / 2;
  // Lambda path from the 32x32 favicon, scaled by s = size/31.02 (diameter 30.2 -> r).
  // 0.82 keeps the lambda's bottom corners (the widest points) inside the ring.
  const s = ((r * 2) / 30.2) * 0.82;
  const lambda = "M6.2 25L14.49 5.94L17.51 5.94L25.8 25L22.2 25L16 10.74L9.8 25Z";
  // Four-point star as in the favicon (y 15.6..24.2, radius 4.3), centered below the lambda.
  const star = "M0 -4.3L1.02 -1.02L4.3 0L1.02 1.02L0 4.3L-1.02 1.02L-4.3 0L-1.02 -1.02Z";
  // Transform favicon-space (center y 15.5 = visual center of lambda + star) onto the badge.
  const to = (x, y) => [cx + (x - 16) * s, cy + (y - 15.5) * s];
  const lambdaTransformed = transformPath(lambda, to);
  const starTransformed = transformPath(star, (x, y) => to(16 + x, 19.9 + y));
  const parts = [];
  if (parchment) {
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${PARCHMENT}"/>`);
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${PARCHMENT_DEEP}" stroke-width="${r * 0.06}"/>`);
  }
  if (ring) {
    parts.push(
      `<circle cx="${cx}" cy="${cy}" r="${r * 0.82}" fill="none" stroke="${INK}" stroke-width="${r * 0.085}"/>`,
    );
  }
  parts.push(`<path d="${lambdaTransformed}" fill="${INK}"/>`);
  parts.push(`<path d="${starTransformed}" fill="${RED}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${parts.join("")}</svg>`;
}

// Minimal M/L/Z path transformer (all favicon paths are polygonal).
function transformPath(d, fn) {
  const tokens = d.match(/[MLZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  let out = "";
  let i = 0;
  while (i < tokens.length) {
    const cmd = tokens[i].toUpperCase();
    if (cmd === "Z") {
      out += "Z";
      i += 1;
      continue;
    }
    const x = Number(tokens[i + 1]);
    const y = Number(tokens[i + 2]);
    const [nx, ny] = fn(x, y);
    out += `${out ? " " : ""}${cmd}${round(nx)} ${round(ny)}`;
    i += 3;
  }
  return out;
}

const round = (n) => Math.round(n * 100) / 100;

// Layered-icon layers. Background must be opaque and full-bleed; the launcher
// applies the circular mask. Foreground keeps the emblem inside the center
// ~2/3 safe zone (620px emblem on a 1024px canvas).
const backgroundSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" fill="${PARCHMENT}"/>
  <rect width="1024" height="1024" fill="none" stroke="${PARCHMENT_DEEP}" stroke-width="56"/>
</svg>`;

const foregroundSvg = emblemSvg({ size: 560, ring: true, parchment: false });

// Start-window icon: fully opaque, self-contained small icon (1024 space,
// parchment field + large emblem; sharp downscales to 144x144).
const startIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" fill="${PARCHMENT}"/>
  ${emblemSvg({ size: 780, ring: true, parchment: false })}
</svg>`;

const targets = [
  ["background.png", backgroundSvg, 1024],
  ["foreground.png", foregroundSvg, 1024],
  ["startIcon.png", startIconSvg, 144],
];

const dirs = [
  path.join(repo, "harmony", "AppScope", "resources", "base", "media"),
  path.join(repo, "harmony", "entry", "src", "main", "resources", "base", "media"),
];

for (const [name, svg, px] of targets) {
  for (const dir of dirs) {
    await sharp(Buffer.from(svg), { density: 96 })
      .resize(px, px)
      .png()
      .toFile(path.join(dir, name));
    console.log(`wrote ${path.relative(repo, path.join(dir, name))} (${px}x${px})`);
  }
}
