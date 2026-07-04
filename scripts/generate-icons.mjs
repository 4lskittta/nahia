/**
 * One-time PWA icon generator (rerun if the design changes):
 *   node scripts/generate-icons.mjs
 * Renders a simple brand mark (sky-blue rounded square + white building) into
 * the PNG sizes the manifest and iOS need.
 */
import sharp from "sharp";
import { mkdirSync } from "node:fs";

// Simple geometric "kindergarten house" — no text, reads well at 48px.
const svg = (pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${pad ? 0 : 96}" fill="#0ea5e9"/>
  <g transform="translate(256 276)">
    <path d="M -150 -60 L 0 -170 L 150 -60 Z" fill="#ffffff"/>
    <rect x="-120" y="-60" width="240" height="180" fill="#ffffff"/>
    <rect x="-32" y="30" width="64" height="90" rx="8" fill="#0ea5e9"/>
    <circle cx="0" cy="-100" r="22" fill="#0ea5e9"/>
    <rect x="-96" y="-30" width="44" height="44" rx="8" fill="#0ea5e9"/>
    <rect x="52" y="-30" width="44" height="44" rx="8" fill="#0ea5e9"/>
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
