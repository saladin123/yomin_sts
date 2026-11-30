'use strict';

/**
 * Builds ./offline - a self-contained demo that runs from a folder with no
 * server and no internet. Open offline/index.html and sign in with
 * company "yomin", user "admin61", password "admin".
 *
 *   node scripts/build-offline.js
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'public');
const OUT = path.join(ROOT, 'offline');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const copy = (from, to) => {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(target, { recursive: true });
      copy(source, target);
    } else if (!entry.name.startsWith('.')) {
      fs.copyFileSync(source, target);
    }
  }
};

copy(SRC, OUT);

// Offline API shim, loaded before the app so it can intercept /api/*.
fs.copyFileSync(path.join(__dirname, 'offline', 'offline-api.js'), path.join(OUT, 'assets', 'offline-api.js'));

// Every page needs the shim; patch the script tags.
const pages = fs.readdirSync(OUT).filter(name => name.endsWith('.html'));
for (const page of pages) {
  const file = path.join(OUT, page);
  let html = fs.readFileSync(file, 'utf8');
  if (!html.includes('offline-api.js')) {
    html = html.replace('<script src="assets/config.js"></script>', '<script src="assets/config.js"></script>\n<script src="assets/offline-api.js"></script>');
  }
  fs.writeFileSync(file, html, 'utf8');
}

// A hint on the login screen so a customer knows what to type.
const indexFile = path.join(OUT, 'index.html');
let index = fs.readFileSync(indexFile, 'utf8');
index = index.replace(
  '<div class="tag">',
  '<div class="tag" style="margin-top:14px"><b>Offline demo</b> - company <b>YOMIN-ELECTRIC2</b>, user <b>Admin317</b>, password <b>123456</b><br>Data stays on this computer.</div>\n<div class="tag">',
);
fs.writeFileSync(indexFile, index, 'utf8');

fs.writeFileSync(path.join(OUT, 'START-HERE.txt'), [
  'YOMIN STS - offline demo',
  '',
  '1. Open index.html in Chrome, Edge or Firefox (double-click is fine).',
  '2. Sign in with the password:  123456',
  '   (company YOMIN-ELECTRIC2 and user Admin317 are already filled in)',
  '3. Nothing is sent over the internet. Everything you add is stored in this',
  '   browser only, on this computer.',
  '',
  'To reset the demo to its starting data, open the site, press F12, then',
  'Console, and run:  localStorage.removeItem("yomin-sts-offline-v1")',
  '',
  'Tokens produced here are demo tokens and will not work in a real meter.',
].join('\r\n'), 'utf8');

console.log(`Offline build written to ${OUT}`);
console.log(`${pages.length} pages, ${fs.readdirSync(path.join(OUT, 'assets')).length} assets`);


