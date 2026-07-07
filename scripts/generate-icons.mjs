/**
 * One-time PWA icon generator (rerun if the design changes):
 *   node scripts/generate-icons.mjs
 * Renders a simple brand mark (sky-blue rounded square + white building) into
 * the PNG sizes the manifest and iOS need.
 */
import sharp from "sharp";
import { mkdirSync } from "node:fs";

// "Нахиа" = sprout/bud. A simple white sprout on warm orange — reads at 48px.
const svg = (pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${pad ? 0 : 96}" fill="#f97316"/>
  <g transform="translate(256 264)" fill="#ffffff">
    <!-- stem -->
    <path d="M -14 150 C -14 40 -14 -10 0 -70 C 14 -10 14 40 14 150 Z"/>
    <!-- left leaf -->
    <path d="M -6 20 C -120 20 -150 -60 -140 -120 C -60 -120 0 -60 -6 20 Z"/>
    <!-- right leaf -->
    <path d="M 6 -20 C 120 -20 150 -100 140 -160 C 60 -160 0 -100 6 -20 Z"/>
  </g>
</svg>`;

mkdirSync("public/icons", { recursive: true });

const jobs = [
  { file: "public/icons/icon-192.png", size: 192, pad: false },
  { file: "public/icons/icon-512.png", size: 512, pad: false },
  // maskable: full-bleed square, the OS applies its own mask
  { file: "public/icons/maskable-512.png", size: 512, pad: true },
  { file: "public/icons/apple-touch-icon.png", size: 180, pad: true },
];

for (const j of jobs) {
  await sharp(Buffer.from(svg(j.pad))).resize(j.size, j.size).png().toFile(j.file);
  console.log("✓", j.file);
}
