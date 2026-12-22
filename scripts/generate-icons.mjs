// Generates every site icon from the reference artwork in docs/assets/icon.png.
// Usage: pnpm icons
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "docs/assets/icon.png");
const appDir = path.join(root, "frontend/src/app");
const publicIconsDir = path.join(root, "frontend/public/icons");

// Matches the site's dark background (bg-neutral-950) so opaque icons blend in.
const BG = { r: 10, g: 10, b: 10, alpha: 1 };

const png = (size, { opaque = false, inset = 0 } = {}) => {
  const inner = Math.round(size * (1 - inset * 2));
  let img = sharp(src)
    .resize(inner, inner, { fit: "contain", kernel: "lanczos3", background: { ...BG, alpha: 0 } })
    .extend({
      top: Math.round((size - inner) / 2),
      bottom: size - inner - Math.round((size - inner) / 2),
      left: Math.round((size - inner) / 2),
      right: size - inner - Math.round((size - inner) / 2),
      background: opaque ? BG : { ...BG, alpha: 0 },
    });
  // flatten() must only be called for opaque variants: calling it with no
  // argument still composites onto a background and destroys transparency.
  if (opaque) img = img.flatten({ background: BG });
  return img
    // ICO/PNG consumers (Next's image loader) require explicit RGBA, not RGB.
    .ensureAlpha()
    .png({ compressionLevel: 9 })
    .toBuffer();
};

// ICO container with PNG-compressed entries (supported by all modern browsers).
const ico = (entries) => {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(entries.length, 4);
  let offset = 6 + entries.length * 16;
  const dir = [];
  for (const { size, data } of entries) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2); // palette colors
    e.writeUInt8(0, 3); // reserved
    e.writeUInt16LE(1, 4); // planes
    e.writeUInt16LE(32, 6); // bits per pixel
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    dir.push(e);
  }
  return Buffer.concat([header, ...dir, ...entries.map((e) => e.data)]);
};

await mkdir(publicIconsDir, { recursive: true });

const icoSizes = [16, 32, 48];
const icoEntries = await Promise.all(
  icoSizes.map(async (size) => ({ size, data: await png(size) })),
);
await writeFile(path.join(appDir, "favicon.ico"), ico(icoEntries));

// Next.js App Router file conventions (auto-injected into <head>).
await writeFile(path.join(appDir, "icon.png"), await png(64));
await writeFile(path.join(appDir, "apple-icon.png"), await png(180, { opaque: true }));

// PWA / manifest icons.
await writeFile(path.join(publicIconsDir, "icon-192.png"), await png(192));
await writeFile(path.join(publicIconsDir, "icon-512.png"), await png(512));
// Maskable: content kept inside the 80% safe zone on an opaque background.
await writeFile(path.join(publicIconsDir, "maskable-512.png"), await png(512, { opaque: true, inset: 0.1 }));

// Sanity check: all outputs exist and are non-empty.
const outputs = [
  "frontend/src/app/favicon.ico",
  "frontend/src/app/icon.png",
  "frontend/src/app/apple-icon.png",
  "frontend/public/icons/icon-192.png",
  "frontend/public/icons/icon-512.png",
  "frontend/public/icons/maskable-512.png",
];
for (const rel of outputs) {
  const data = await readFile(path.join(root, rel));
  console.log(`${rel} (${data.length} bytes)`);
}
