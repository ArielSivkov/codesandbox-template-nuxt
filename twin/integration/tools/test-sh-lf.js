#!/usr/bin/env node
// כל קובץ .sh במעקב חייב להישמר עם LF: ב-Linux ‏CRLF שובר את bash (‏$'\r': command not found).
// סבב 1 ביומן RECURSIVE-100: ci.sh נשמר ב-CRLF מאז deb79c5.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const root = execSync('git rev-parse --show-toplevel', { encoding: 'utf8' }).trim();
const files = execSync('git ls-files -z "*.sh"', { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
let bad = [];
for (const f of files) {
  const buf = fs.readFileSync(path.join(root, f));
  if (buf.includes(13)) bad.push(f);
}
if (!files.length) { console.log('נכשל: לא נמצאו קבצי .sh'); process.exit(1); }
if (bad.length) { console.log('נכשל: CRLF ב-' + bad.join(', ')); process.exit(1); }
console.log('עבר: ' + files.length + ' קבצי .sh עם LF');
