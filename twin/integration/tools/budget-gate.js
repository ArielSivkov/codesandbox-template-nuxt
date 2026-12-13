#!/usr/bin/env node
/**
 * budget-gate.js — שער תקציב רינדור קנוני לעולם התאום (משימה 6 בתור: 250k משולשים / 120 קריאות ציור)
 *
 * מקור התקרות: twin/VERSION.json (`budgets.scene_max_triangles`, `budgets.scene_max_draw_calls`).
 * נכשל על חריגה במשולשים (>250,000), חריגה בקריאות ציור (>120), או דגימה שבורה (<=0 / NaN).
 */
'use strict';

const fs = require('fs');
const path = require('path');

const TWIN_DIR = path.resolve(__dirname, '../..');
const VERSION_JSON_PATH = path.join(TWIN_DIR, 'VERSION.json');

const HARD_MAX_TRIANGLES = 250000;
const HARD_MAX_DRAW_CALLS = 120;

function loadBudgetCaps(versionJsonPath) {
  const p = versionJsonPath || VERSION_JSON_PATH;
  const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  const b = (raw && raw.budgets) || {};
  const maxTris = Number(b.scene_max_triangles);
  const maxCalls = Number(b.scene_max_draw_calls);
  if (!Number.isFinite(maxTris) || maxTris <= 0 || maxTris > HARD_MAX_TRIANGLES) {
    throw new Error(`תקרת משולשים לא תקינה ב-VERSION.json: ${b.scene_max_triangles} (חייבת להיות <= ${HARD_MAX_TRIANGLES})`);
  }
  if (!Number.isFinite(maxCalls) || maxCalls <= 0 || maxCalls > HARD_MAX_DRAW_CALLS) {
    throw new Error(`תקרת קריאות ציור לא תקינה ב-VERSION.json: ${b.scene_max_draw_calls} (חייבת להיות <= ${HARD_MAX_DRAW_CALLS})`);
  }
  return { maxTris, maxCalls };
}

function median(values) {
  const nums = (values || []).filter(v => Number.isFinite(v)).sort((a, b) => a - b);
  if (!nums.length) return NaN;
  const mid = nums.length >> 1;
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

function evaluateBudget(sample, caps) {
  const c = caps || { maxTris: HARD_MAX_TRIANGLES, maxCalls: HARD_MAX_DRAW_CALLS };
  const tris = Number(sample && sample.tris);
  const calls = Number(sample && sample.calls);
  const maxTris = Number(c.maxTris);
  const maxCalls = Number(c.maxCalls);
  const violations = [];

  if (!Number.isFinite(tris) || tris <= 0) {
    violations.push({ metric: 'triangles', code: 'invalid_sample', actual: tris, limit: maxTris, message: `דגימת משולשים לא תקינה (${tris})` });
  } else if (tris > maxTris) {
    violations.push({
      metric: 'triangles',
      code: 'over_budget',
      actual: tris,
      limit: maxTris,
      excess: tris - maxTris,
      message: `חריגת משולשים: ${tris.toLocaleString('en-US')} > ${maxTris.toLocaleString('en-US')} (+${(tris - maxTris).toLocaleString('en-US')})`
    });
  }

  if (!Number.isFinite(calls) || calls <= 0) {
    violations.push({ metric: 'drawCalls', code: 'invalid_sample', actual: calls, limit: maxCalls, message: `דגימת קריאות ציור לא תקינה (${calls})` });
  } else if (calls > maxCalls) {
    violations.push({
      metric: 'drawCalls',
      code: 'over_budget',
      actual: calls,
      limit: maxCalls,
      excess: calls - maxCalls,
      message: `חריגת קריאות ציור: ${calls} > ${maxCalls} (+${calls - maxCalls})`
    });
  }

  return {
    ok: violations.length === 0,
    tris,
    calls,
    maxTris,
    maxCalls,
    triPct: Number.isFinite(tris) && maxTris > 0 ? +((tris / maxTris) * 100).toFixed(1) : null,
    callPct: Number.isFinite(calls) && maxCalls > 0 ? +((calls / maxCalls) * 100).toFixed(1) : null,
    violations
  };
}

function formatBudgetReport(res, label) {
  const prefix = label ? `[${label}] ` : '';
  const summary = `${prefix}משולשים ${res.tris.toLocaleString('en-US')}/${res.maxTris.toLocaleString('en-US')} (${res.triPct}%) · קריאות ציור ${res.calls}/${res.maxCalls} (${res.callPct}%)`;
  if (res.ok) return 'ok   ' + summary;
  return 'FAIL ' + summary + ' — ' + res.violations.map(v => v.message).join(' | ');
}

module.exports = {
  HARD_MAX_TRIANGLES,
  HARD_MAX_DRAW_CALLS,
  loadBudgetCaps,
  median,
  evaluateBudget,
  formatBudgetReport
};
