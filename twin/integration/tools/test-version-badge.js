// תג הגרסה: הקומיט נקרא מכתובת githack, והתג משתנה בין עדכונים (בקשת אריאל 04.12.2026).
'use strict';
const a = require('assert');
const v = require('../world/adapters/01-version-hud.js');
const sha = '4ec075f2261724db161efd21a6d05c225553ea3f';
a.equal(v.commitFromUrl(`https://raw.githack.com/ArielSivkov/codesandbox-template-nuxt/${sha}/twin/integration/world/index.html?auto`), sha);
a.equal(v.commitFromUrl('https://world.esh27.com/'), '');
a.equal(v.formatBadgeLabel({ semver: '0.6.1', build_number: 36, commit: sha }), 'v0.6.1 · #36 · 4ec075f');
a.ok(v.isValidSemVer(v.DEFAULT_VERSION_INFO.semver));
console.log('תג גרסה: עבר');
