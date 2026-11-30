'use strict';

/**
 * Builds desktop/build/icon.ico from pre-rendered PNGs.
 *
 *   node scripts/make-icon.js
 *
 * Expects .icon-src/icon-<size>.png for 16, 32, 48, 64, 128 and 256 pixels.
 * Each is stored as an ICO entry; Windows accepts PNG-compressed entries and
 * picks the size it needs, so the shortcut stays sharp from 16 to 256.
 */

const fs = require('node:fs');
const path = require('node:path');

const SIZES = [16, 32, 48, 64, 128, 256];
const SRC = path.resolve(__dirname, '..', '.icon-src');
const OUT_DIR = path.resolve(__dirname, '..', 'desktop', 'build');
const OUT = path.join(OUT_DIR, 'icon.ico');

const images = SIZES.map(size => {
  const file = path.join(SRC, `icon-${size}.png`);
  if (!fs.existsSync(file)) throw new Error(`Missing ${file}. Render the sizes first.`);
  return { size, data: fs.readFileSync(file) };
});

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(images.length, 4);

let offset = 6 + 16 * images.length;
const entries = images.map(({ size, data }) => {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size >= 256 ? 0 : size, 0); // 0 means 256
  entry.writeUInt8(size >= 256 ? 0 : size, 1);
  entry.writeUInt8(0, 2); // palette
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // colour planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(data.length, 8);
  entry.writeUInt32LE(offset, 12);
  offset += data.length;
  return entry;
});

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT, Buffer.concat([header, ...entries, ...images.map(image => image.data)]));

console.log(`Wrote ${OUT} (${Math.round(fs.statSync(OUT).size / 1024)} KB) with sizes ${SIZES.join(', ')}`);
