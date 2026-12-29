/* מודול השחמט של העולם התאום — המנוע בלבד (בלי ממשק), כדי ש-node יוכל לבדוק אותו.
 * מקור: המנוע המקורי של "אש 5" (ענף main, esh5/index.html, window.ESH_CHESS) — נכתב מאפס בפרויקט, בלי קוד GPL ובלי קוד צד שלישי.
 * לוח 0x88, Zobrist, חיפוש PVS עם העמקה הדרגתית, חיפוש שקט עם SEE, טבלת מעברים, killers/history, null-move, LMR, futility,
 * הערכה מדורגת עם טבלאות מיקום משלנו + מבנה רגלים, ניידות, בטיחות מלך.
 * שינויים מול המקור (01.12.2026): ENGINE(cfg) מקבל גודל טבלת מעברים; think({analyse:true}) לא מקצר מהלך יחיד (המנטור צריך ניקוד אמיתי);
 * מיוצאים גם attacked/lva/gen לניתוח סטטי של המנטור. חוזק המשחק לא נמדד מול שחקנים מדורגים — אין כאן שום מספר דירוג.
 * בדיקה: integration/tools/test-chess-engine.js (perft מול הערכים הידועים).
 */
(function (root) {
  'use strict';
  function ENGINE(cfg) {
    'use strict';
    const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
    const MAXPLY = 128, INF = 32000, MATE = 31000, MATE_BOUND = 30000;
    const board = new Int8Array(128);
    let side = 0, castle = 0, ep = -1, half = 0, fullmove = 1;
    const kingSq = new Int32Array(2);
    let hLo = 0, hHi = 0;

    /* ---------- Zobrist (xorshift32 עם זרע קבוע) ---------- */
    let seed = 0x2545F491;
    const rnd32 = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
    const ZL = new Int32Array(16 * 128), ZH = new Int32Array(16 * 128);
    for (let i = 0; i < 16 * 128; i++) { ZL[i] = rnd32(); ZH[i] = rnd32(); }
    const ZCL = new Int32Array(16), ZCH = new Int32Array(16); for (let i = 0; i < 16; i++) { ZCL[i] = rnd32(); ZCH[i] = rnd32(); }
    const ZEL = new Int32Array(8), ZEH = new Int32Array(8); for (let i = 0; i < 8; i++) { ZEL[i] = rnd32(); ZEH[i] = rnd32(); }
    const ZSL = rnd32(), ZSH = rnd32();

    const CASTLE_MASK = new Int8Array(128).fill(15);
    CASTLE_MASK[0x00] = 15 ^ 2; CASTLE_MASK[0x07] = 15 ^ 1; CASTLE_MASK[0x04] = 15 ^ 3;
    CASTLE_MASK[0x70] = 15 ^ 8; CASTLE_MASK[0x77] = 15 ^ 4; CASTLE_MASK[0x74] = 15 ^ 12;

    const KN = [33, 31, 18, 14, -33, -31, -18, -14], KG = [1, -1, 16, -16, 15, 17, -15, -17];
    const BD = [15, 17, -15, -17], RD = [1, -1, 16, -16];

    /* ---------- הערכה: ערכים וטבלאות מיקום (נכתבו כאן; מבט הלבן, שורה ראשונה = שורה 8) ---------- */
    const MGV = [0, 85, 330, 350, 480, 1000, 0], EGV = [0, 100, 290, 315, 525, 960, 0];
    const SEEV = [0, 100, 320, 330, 500, 950, 20000];
    const PH = [0, 0, 1, 1, 2, 4, 0];
    const T_ = {
      mgP: [0, 0, 0, 0, 0, 0, 0, 0, 60, 70, 70, 80, 80, 70, 70, 60, 14, 20, 30, 40, 40, 30, 20, 14, 0, 4, 10, 26, 26, 10, 4, 0, -6, 0, 6, 20, 20, 4, 0, -6, -6, 2, 0, 6, 6, -6, 6, -6, -8, 0, -4, -16, -16, 10, 12, -8, 0, 0, 0, 0, 0, 0, 0, 0],
      egP: [0, 0, 0, 0, 0, 0, 0, 0, 120, 115, 110, 105, 105, 110, 115, 120, 70, 68, 62, 58, 58, 62, 68, 70, 34, 30, 26, 22, 22, 26, 30, 34, 14, 12, 8, 6, 6, 8, 12, 14, 4, 4, 0, 0, 0, 0, 4, 4, 0, 2, 4, 4, 4, 4, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      mgN: [-60, -40, -30, -30, -30, -30, -40, -60, -40, -20, 0, 5, 5, 0, -20, -40, -30, 5, 15, 20, 20, 15, 5, -30, -30, 5, 20, 25, 25, 20, 5, -30, -30, 0, 15, 22, 22, 15, 0, -30, -30, 5, 12, 15, 15, 12, 5, -30, -40, -20, 0, 6, 6, 0, -20, -40, -55, -28, -30, -30, -30, -30, -28, -55],
      egN: [-50, -35, -25, -25, -25, -25, -35, -50, -35, -15, -5, 0, 0, -5, -15, -35, -25, -5, 10, 14, 14, 10, -5, -25, -25, 0, 14, 20, 20, 14, 0, -25, -25, 0, 14, 20, 20, 14, 0, -25, -25, -5, 8, 12, 12, 8, -5, -25, -35, -15, -5, 0, 0, -5, -15, -35, -50, -35, -25, -25, -25, -25, -35, -50],
      mgB: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 12, 12, 5, 5, -10, -10, 0, 12, 12, 12, 12, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 12, 0, 4, 4, 0, 12, -10, -20, -10, -14, -10, -10, -14, -10, -20],
      egB: [-15, -10, -8, -6, -6, -8, -10, -15, -10, -4, 0, 2, 2, 0, -4, -10, -8, 0, 4, 6, 6, 4, 0, -8, -6, 2, 6, 10, 10, 6, 2, -6, -6, 2, 6, 10, 10, 6, 2, -6, -8, 0, 4, 6, 6, 4, 0, -8, -10, -4, 0, 2, 2, 0, -4, -10, -15, -10, -8, -6, -6, -8, -10, -15],
      mgR: [5, 8, 8, 10, 10, 8, 8, 5, 18, 22, 22, 24, 24, 22, 22, 18, -4, 0, 0, 2, 2, 0, 0, -4, -6, 0, 0, 0, 0, 0, 0, -6, -6, 0, 0, 0, 0, 0, 0, -6, -6, 0, 0, 0, 0, 0, 0, -6, -10, -2, 0, 2, 2, 0, -2, -10, -4, -2, 2, 8, 8, 6, -2, -4],
      egR: [8, 8, 8, 8, 8, 8, 8, 8, 12, 12, 12, 12, 12, 12, 12, 12, 4, 4, 4, 4, 4, 4, 4, 4, 2, 2, 2, 2, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, -2, -2, -2, -2, -2, -2, -2, -2, -4, -4, -4, -4, -4, -4, -4, -4, -6, -4, -2, 0, 0, -2, -4, -6],
      mgQ: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, -5, 0, 5, 5, 5, 5, 0, -5, -10, 2, 5, 5, 5, 5, 0, -10, -10, 0, 4, 2, 2, 0, 0, -10, -20, -12, -10, -2, -8, -10, -12, -20],
      egQ: [-20, -10, -6, -4, -4, -6, -10, -20, -10, 0, 4, 6, 6, 4, 0, -10, -6, 4, 10, 12, 12, 10, 4, -6, -4, 6, 12, 16, 16, 12, 6, -4, -4, 6, 12, 16, 16, 12, 6, -4, -6, 4, 10, 12, 12, 10, 4, -6, -10, 0, 4, 6, 6, 4, 0, -10, -20, -10, -6, -4, -4, -6, -10, -20],
      mgK: [-60, -60, -60, -70, -70, -60, -60, -60, -50, -50, -55, -65, -65, -55, -50, -50, -45, -45, -50, -60, -60, -50, -45, -45, -40, -40, -45, -55, -55, -45, -40, -40, -35, -35, -40, -50, -50, -40, -35, -35, -20, -25, -30, -40, -40, -30, -25, -20, 10, 10, -10, -25, -25, -10, 12, 10, 20, 32, 12, -15, 0, -10, 35, 22],
      egK: [-50, -35, -25, -20, -20, -25, -35, -50, -30, -12, 0, 6, 6, 0, -12, -30, -25, 0, 14, 22, 22, 14, 0, -25, -22, 4, 22, 30, 30, 22, 4, -22, -22, 4, 20, 28, 28, 20, 4, -22, -25, -4, 10, 16, 16, 10, -4, -25, -35, -16, -6, 0, 0, -6, -16, -35, -55, -38, -28, -22, -22, -28, -38, -55]
    };
    // PST[color][type][sq0x88] = mg/eg כולל ערך חומר
    const PMG = [], PEG = [];
    for (let c = 0; c < 2; c++) {
      PMG[c] = []; PEG[c] = [];
      for (let t = 0; t <= 6; t++) {
        const am = new Int16Array(128), ae = new Int16Array(128);
        if (t) {
          const nm = ['', 'P', 'N', 'B', 'R', 'Q', 'K'][t], mt = T_['mg' + nm], et = T_['eg' + nm];
          for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
            const sq = r * 16 + f, rr = c === 0 ? r : 7 - r, idx = (7 - rr) * 8 + f;
            am[sq] = MGV[t] + mt[idx]; ae[sq] = EGV[t] + et[idx];
          }
        }
        PMG[c][t] = am; PEG[c][t] = ae;
      }
    }
    const mg = new Int32Array(2), eg = new Int32Array(2); let phase = 0;
    const pcount = new Int32Array(16); // מונה כלים לפי קוד

    function addP(sq, pc) {
      board[sq] = pc; const c = pc >> 3, t = pc & 7; mg[c] += PMG[c][t][sq]; eg[c] += PEG[c][t][sq]; phase += PH[t]; pcount[pc]++;
      hLo ^= ZL[pc * 128 + sq]; hHi ^= ZH[pc * 128 + sq];
    }
    function remP(sq) {
      const pc = board[sq]; board[sq] = 0; const c = pc >> 3, t = pc & 7; mg[c] -= PMG[c][t][sq]; eg[c] -= PEG[c][t][sq]; phase -= PH[t]; pcount[pc]--;
      hLo ^= ZL[pc * 128 + sq]; hHi ^= ZH[pc * 128 + sq];
    }

    /* ---------- FEN ---------- */
    function setFen(fen) {
      if (typeof fen !== 'string' || !fen.trim()) fen = START;
      board.fill(0); mg.fill(0); eg.fill(0); phase = 0; pcount.fill(0); hLo = 0; hHi = 0;
      kingSq[0] = -1; kingSq[1] = -1;
      const p = fen.trim().split(/\s+/); let r = 7, f = 0;
      for (const ch of (p[0] || '')) {
        if (ch === '/') { r--; f = 0; continue; }
        if (ch >= '1' && ch <= '8') { f += +ch; continue; }
        const t = 'pnbrqk'.indexOf(ch.toLowerCase()) + 1;
        if (!t || r < 0 || r > 7 || f < 0 || f > 7) { f++; continue; }
        const c = ch === ch.toLowerCase() ? 1 : 0;
        const sq = r * 16 + f; addP(sq, t | (c << 3)); if (t === K) kingSq[c] = sq; f++;
      }
      side = p[1] === 'b' ? 1 : 0; castle = 0;
      if (p[2] && p[2] !== '-') { if (p[2].includes('K')) castle |= 1; if (p[2].includes('Q')) castle |= 2; if (p[2].includes('k')) castle |= 4; if (p[2].includes('q')) castle |= 8; }
      ep = p[3] && p[3] !== '-' ? sqOf(p[3]) : -1;
      const hf = +(p[4] || 0), fm = +(p[5] || 1);
      half = Number.isFinite(hf) && hf >= 0 ? (hf | 0) : 0;
      fullmove = Number.isFinite(fm) && fm >= 1 ? (fm | 0) : 1;
      if (side) { hLo ^= ZSL; hHi ^= ZSH; } hLo ^= ZCL[castle]; hHi ^= ZCH[castle];
      if (ep >= 0 && epCapturable(ep, side)) { hLo ^= ZEL[ep & 7]; hHi ^= ZEH[ep & 7]; }
      gply = 0; sp = 0;
    }
    function getFen() {
      let s = '';
      for (let r = 7; r >= 0; r--) { let e = 0; for (let f = 0; f < 8; f++) { const pc = board[r * 16 + f]; if (!pc) { e++; continue; } if (e) { s += e; e = 0; } const ch = ' pnbrqk'[pc & 7]; s += pc >> 3 ? ch : ch.toUpperCase(); } if (e) s += e; if (r) s += '/'; }
      let c = (castle & 1 ? 'K' : '') + (castle & 2 ? 'Q' : '') + (castle & 4 ? 'k' : '') + (castle & 8 ? 'q' : '');
      return s + ' ' + (side ? 'b' : 'w') + ' ' + (c || '-') + ' ' + (ep >= 0 ? sqName(ep) : '-') + ' ' + half + ' ' + fullmove;
    }
    const sqOf = s => {
      if (typeof s !== 'string' || s.length < 2) return -1;
      const f = s.charCodeAt(0) - 97, r = s.charCodeAt(1) - 49;
      return (f >= 0 && f < 8 && r >= 0 && r < 8) ? r * 16 + f : -1;
    };
    const sqName = sq => (Number.isInteger(sq) && sq >= 0 && !(sq & 0x88)) ? String.fromCharCode(97 + (sq & 7)) + String.fromCharCode(49 + (sq >> 4)) : '';
    // ep נכנס לחתימה רק אם רגלי יריב באמת יכול להכות (כדי שחזרות יזוהו נכון)
    function epCapturable(e, stm) { const pp = P | (stm << 3), d = stm ? 16 : -16; const a = e + d - 1, b = e + d + 1; return (!(a & 0x88) && board[a] === pp) || (!(b & 0x88) && board[b] === pp); }

    /* ---------- התקפות ---------- */
    function attacked(sq, by) {
      if (typeof sq !== 'number' || (sq & 0x88) || sq < 0) return false;
      const cb = by << 3;
      if (by === 0) { if (!((sq - 15) & 0x88) && board[sq - 15] === P) return true; if (!((sq - 17) & 0x88) && board[sq - 17] === P) return true; }
      else { if (!((sq + 15) & 0x88) && board[sq + 15] === (P | 8)) return true; if (!((sq + 17) & 0x88) && board[sq + 17] === (P | 8)) return true; }
      for (let i = 0; i < 8; i++) { const t = sq + KN[i]; if (!(t & 0x88) && board[t] === (N | cb)) return true; }
      for (let i = 0; i < 8; i++) { const t = sq + KG[i]; if (!(t & 0x88) && board[t] === (K | cb)) return true; }
      for (let i = 0; i < 4; i++) { const d = BD[i]; let t = sq + d; while (!(t & 0x88)) { const pc = board[t]; if (pc) { if (pc === (B | cb) || pc === (Q | cb)) return true; break; } t += d; } }
      for (let i = 0; i < 4; i++) { const d = RD[i]; let t = sq + d; while (!(t & 0x88)) { const pc = board[t]; if (pc) { if (pc === (R | cb) || pc === (Q | cb)) return true; break; } t += d; } }
      return false;
    }
    const inCheck = () => attacked(kingSq[side], side ^ 1);

    /* ---------- מהלכים: from | to<<7 | promo<<14 | flag<<17 (1=ep 2=castle 4=double) ---------- */
    const MV = new Int32Array(MAXPLY * 256 + 512), MS = new Int32Array(MAXPLY * 256 + 512);
    const mFrom = m => m & 127, mTo = m => (m >> 7) & 127, mPro = m => (m >> 14) & 7, mFlag = m => (m >> 17) & 7;
    function gen(n, capsOnly) {
      const us = side, cb = us << 3, them = us ^ 1;
      for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
        const sq = r * 16 + f, pc = board[sq]; if (!pc || (pc >> 3) !== us) continue; const t = pc & 7;
        if (t === P) {
          const d = us ? -16 : 16, prR = us ? 1 : 6, stR = us ? 6 : 1, to = sq + d;
          if (!(to & 0x88) && !board[to]) {
            if (r === prR) { MV[n++] = sq | (to << 7) | (Q << 14); if (!capsOnly) { MV[n++] = sq | (to << 7) | (N << 14); MV[n++] = sq | (to << 7) | (R << 14); MV[n++] = sq | (to << 7) | (B << 14); } }
            else if (!capsOnly) { MV[n++] = sq | (to << 7); if (r === stR && !board[to + d]) MV[n++] = sq | ((to + d) << 7) | (4 << 17); }
          }
          for (let k = 0; k < 2; k++) {
            const c = sq + d + (k ? 1 : -1); if (c & 0x88) continue; const v = board[c];
            if (v && (v >> 3) === them) {
              if (r === prR) { MV[n++] = sq | (c << 7) | (Q << 14); MV[n++] = sq | (c << 7) | (N << 14); MV[n++] = sq | (c << 7) | (R << 14); MV[n++] = sq | (c << 7) | (B << 14); }
              else MV[n++] = sq | (c << 7);
            } else if (c === ep) MV[n++] = sq | (c << 7) | (1 << 17);
          }
        } else if (t === N || t === K) {
          const off = t === N ? KN : KG;
          for (let i = 0; i < 8; i++) { const to = sq + off[i]; if (to & 0x88) continue; const v = board[to]; if (v) { if ((v >> 3) === them) MV[n++] = sq | (to << 7); } else if (!capsOnly) MV[n++] = sq | (to << 7); }
          if (t === K && !capsOnly) {
            if (us === 0 && sq === 0x04) {
              if ((castle & 1) && !board[5] && !board[6] && board[7] === R && !attacked(4, 1) && !attacked(5, 1) && !attacked(6, 1)) MV[n++] = 4 | (6 << 7) | (2 << 17);
              if ((castle & 2) && !board[3] && !board[2] && !board[1] && board[0] === R && !attacked(4, 1) && !attacked(3, 1) && !attacked(2, 1)) MV[n++] = 4 | (2 << 7) | (2 << 17);
            } else if (us === 1 && sq === 0x74) {
              if ((castle & 4) && !board[0x75] && !board[0x76] && board[0x77] === (R | 8) && !attacked(0x74, 0) && !attacked(0x75, 0) && !attacked(0x76, 0)) MV[n++] = 0x74 | (0x76 << 7) | (2 << 17);
              if ((castle & 8) && !board[0x73] && !board[0x72] && !board[0x71] && board[0x70] === (R | 8) && !attacked(0x74, 0) && !attacked(0x73, 0) && !attacked(0x72, 0)) MV[n++] = 0x74 | (0x72 << 7) | (2 << 17);
            }
          }
        } else {
          const dirs = t === B ? BD : t === R ? RD : KG;
          for (let i = 0; i < dirs.length; i++) { const d = dirs[i]; let to = sq + d; while (!(to & 0x88)) { const v = board[to]; if (v) { if ((v >> 3) === them) MV[n++] = sq | (to << 7); break; } if (!capsOnly) MV[n++] = sq | (to << 7); to += d; } }
        }
      }
      return n;
    }

    /* ---------- make / unmake ---------- */
    const U_CAP = new Int8Array(1024), U_CAS = new Int8Array(1024), U_EP = new Int16Array(1024), U_HALF = new Int16Array(1024), U_LO = new Int32Array(1024), U_HI = new Int32Array(1024), U_MV = new Int32Array(1024);
    const HL = new Int32Array(2048), HH = new Int32Array(2048);
    let sp = 0, gply = 0;
    function make(m) {
      if (typeof m !== 'number' || !Number.isFinite(m) || !m || sp >= 1023 || gply >= 2047) return false;
      const from = mFrom(m), to = mTo(m), pro = mPro(m), fl = mFlag(m), pc = board[from], us = side;
      if (!pc || from === to || (from & 0x88) || (to & 0x88)) return false;
      U_CAS[sp] = castle; U_EP[sp] = ep; U_HALF[sp] = half; U_LO[sp] = hLo; U_HI[sp] = hHi; U_MV[sp] = m;
      HL[gply] = hLo; HH[gply] = hHi; gply++;
      let cap = 0;
      if (ep >= 0 && epCapturable(ep, us)) { hLo ^= ZEL[ep & 7]; hHi ^= ZEH[ep & 7]; }
      hLo ^= ZCL[castle]; hHi ^= ZCH[castle];
      if (fl === 1) { const cs = to + (us ? 16 : -16); cap = board[cs]; remP(cs); }
      else if (board[to]) { cap = board[to]; remP(to); }
      U_CAP[sp] = cap; sp++;
      remP(from); addP(to, pro ? (pro | (us << 3)) : pc);
      if (fl === 2) { if (to === 6) { remP(7); addP(5, R); } else if (to === 2) { remP(0); addP(3, R); } else if (to === 0x76) { remP(0x77); addP(0x75, R | 8); } else { remP(0x70); addP(0x73, R | 8); } }
      if ((pc & 7) === K) kingSq[us] = to;
      castle &= CASTLE_MASK[from] & CASTLE_MASK[to]; hLo ^= ZCL[castle]; hHi ^= ZCH[castle];
      ep = fl === 4 ? (from + to) >> 1 : -1;
      half = ((pc & 7) === P || cap) ? 0 : half + 1; if (us) fullmove++;
      side ^= 1; hLo ^= ZSL; hHi ^= ZSH;
      if (ep >= 0 && epCapturable(ep, side)) { hLo ^= ZEL[ep & 7]; hHi ^= ZEH[ep & 7]; }
      if (attacked(kingSq[us], side)) { unmake(); return false; }
      return true;
    }
    function unmake() {
      if (sp <= 0) return;
      sp--; gply--; const m = U_MV[sp], from = mFrom(m), to = mTo(m), pro = mPro(m), fl = mFlag(m);
      side ^= 1; const us = side; if (us) fullmove--;
      const moved = board[to];
      remP(to); addP(from, pro ? (P | (us << 3)) : moved);
      if ((moved & 7) === K) kingSq[us] = from;
      const cap = U_CAP[sp];
      if (cap) { if (fl === 1) addP(to + (us ? 16 : -16), cap); else addP(to, cap); }
      if (fl === 2) { if (to === 6) { remP(5); addP(7, R); } else if (to === 2) { remP(3); addP(0, R); } else if (to === 0x76) { remP(0x75); addP(0x77, R | 8); } else { remP(0x73); addP(0x70, R | 8); } }
      castle = U_CAS[sp]; ep = U_EP[sp]; half = U_HALF[sp]; hLo = U_LO[sp]; hHi = U_HI[sp];
    }
    function makeNull() { U_CAS[sp] = castle; U_EP[sp] = ep; U_HALF[sp] = half; U_LO[sp] = hLo; U_HI[sp] = hHi; U_MV[sp] = 0; U_CAP[sp] = 0; sp++; HL[gply] = hLo; HH[gply] = hHi; gply++;
      if (ep >= 0 && epCapturable(ep, side)) { hLo ^= ZEL[ep & 7]; hHi ^= ZEH[ep & 7]; } ep = -1; half++; side ^= 1; hLo ^= ZSL; hHi ^= ZSH; }
    function unmakeNull() { sp--; gply--; side ^= 1; castle = U_CAS[sp]; ep = U_EP[sp]; half = U_HALF[sp]; hLo = U_LO[sp]; hHi = U_HI[sp]; }

    function perft(d) {
      if (!Number.isFinite(d) || d < 0 || d > MAXPLY - 1) return 0;
      d = d | 0;
      if (d === 0) return 1; const base = d * 256, end = gen(base, false); let n = 0;
      for (let i = base; i < end; i++) { if (!make(MV[i])) continue; n += d === 1 ? 1 : perft(d - 1); unmake(); }
      return n;
    }
    function legalMoves() { const base = MAXPLY * 256, end = gen(base, false), out = []; for (let i = base; i < end; i++) { const m = MV[i]; if (make(m)) { unmake(); out.push(m); } } return out; }

    /* ---------- חוקי תיקו ---------- */
    function isRep(times) { // times=1: חזרה אחת (בחיפוש); times=2: חזרה משולשת
      let c = 0; for (let i = gply - 2; i >= 0 && i >= gply - half; i -= 2) if (HL[i] === hLo && HH[i] === hHi) { if (++c >= times) return true; }
      return false;
    }
    function insufficient() {
      if (pcount[P] || pcount[P | 8] || pcount[R] || pcount[R | 8] || pcount[Q] || pcount[Q | 8]) return false;
      const wm = pcount[N] + pcount[B], bm = pcount[N | 8] + pcount[B | 8];
      if (wm + bm <= 1) return true;
      if (!pcount[N] && !pcount[N | 8]) { // רק רצים: כולם על אותו צבע משבצת
        let col = -1; for (let s = 0; s < 128; s++) { if (s & 0x88) continue; const pc = board[s]; if ((pc & 7) === B) { const c = ((s >> 4) + (s & 7)) & 1; if (col < 0) col = c; else if (col !== c) return false; } }
        return true;
      }
      return false;
    }

    /* ---------- הערכה ---------- */
    const PASS_MG = [0, 5, 8, 15, 28, 48, 75, 0], PASS_EG = [0, 10, 16, 30, 55, 90, 140, 0];
    const fileCnt = [new Int8Array(10), new Int8Array(10)];
    const minRank = [new Int8Array(10), new Int8Array(10)], maxRank = [new Int8Array(10), new Int8Array(10)];
    function evaluate() {
      let mgS = mg[0] - mg[1], egS = eg[0] - eg[1];
      const fw = fileCnt[0], fb = fileCnt[1]; fw.fill(0); fb.fill(0);
      minRank[0].fill(9); minRank[1].fill(9); maxRank[0].fill(-1); maxRank[1].fill(-1);
      for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const pc = board[r * 16 + f]; if ((pc & 7) !== P) continue; const c = pc >> 3; fileCnt[c][f + 1]++; if (r < minRank[c][f + 1]) minRank[c][f + 1] = r; if (r > maxRank[c][f + 1]) maxRank[c][f + 1] = r; }
      let mob = [0, 0], mobE = [0, 0];
      for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
        const sq = r * 16 + f, pc = board[sq]; if (!pc) continue; const c = pc >> 3, t = pc & 7, sg = c ? -1 : 1, F = f + 1;
        if (t === P) {
          const own = fileCnt[c], opp = fileCnt[c ^ 1];
          if (own[F] > 1) { mgS -= sg * 6; egS -= sg * 12; }
          if (!own[F - 1] && !own[F + 1]) { mgS -= sg * 10; egS -= sg * 14; }
          // רגלי חופשי: אין רגלי יריב לפניו בטור שלו ובטורים הסמוכים
          let passed = true;
          for (let ff = F - 1; ff <= F + 1 && passed; ff++) { if (!opp[ff]) continue; if (c === 0 ? maxRank[1][ff] > r : minRank[0][ff] < r) passed = false; }
          if (passed) {
            const rr = c ? 7 - r : r; mgS += sg * PASS_MG[rr]; let e = PASS_EG[rr];
            // מלך היריב רחוק מהמשבצת שלפני הרגלי = טוב יותר; מלך שלנו קרוב = טוב
            const fr = sq + (c ? -16 : 16), ek = kingSq[c ^ 1], mk = kingSq[c];
            const dist = (a, b) => Math.max(Math.abs((a >> 4) - (b >> 4)), Math.abs((a & 7) - (b & 7)));
            if (!(fr & 0x88)) e += (dist(ek, fr) * 5 - dist(mk, fr) * 2) * (rr >= 3 ? 1 : 0);
            if (!(fr & 0x88) && board[fr]) e -= e >> 2;
            egS += sg * e;
          }
          continue;
        }
        if (t === N) { let m = 0; for (let i = 0; i < 8; i++) { const to = sq + KN[i]; if (to & 0x88) continue; const v = board[to]; if (!v || (v >> 3) !== c) m++; } mob[c] += (m - 4) * 4; mobE[c] += (m - 4) * 4; continue; }
        if (t === B || t === R || t === Q) {
          const dirs = t === B ? BD : t === R ? RD : KG; let m = 0;
          for (let i = 0; i < dirs.length; i++) { const d = dirs[i]; let to = sq + d; while (!(to & 0x88)) { const v = board[to]; if (v) { if ((v >> 3) !== c) m++; break; } m++; to += d; } }
          if (t === B) { mob[c] += (m - 6) * 5; mobE[c] += (m - 6) * 5; }
          else if (t === R) {
            mob[c] += (m - 7) * 2; mobE[c] += (m - 7) * 4;
            if (!fileCnt[c][F]) { if (!fileCnt[c ^ 1][F]) { mgS += sg * 22; egS += sg * 10; } else { mgS += sg * 10; egS += sg * 5; } }
          } else { mob[c] += (m - 14) * 1; mobE[c] += (m - 14) * 2; }
          continue;
        }
      }
      mgS += mob[0] - mob[1]; egS += mobE[0] - mobE[1];
      if (pcount[B] >= 2) { mgS += 28; egS += 48; } if (pcount[B | 8] >= 2) { mgS -= 28; egS -= 48; }
      // בטיחות מלך (משחק פתיחה/אמצע): מגן רגלים וטורים פתוחים ליד המלך
      for (let c = 0; c < 2; c++) {
        const ks = kingSq[c]; if (ks < 0 || (ks & 0x88)) continue;
        const kf = ks & 7, kr = ks >> 4, sg = c ? -1 : 1, rr = c ? 7 - kr : kr; let pen = 0;
        if (rr <= 1) {
          for (let ff = Math.max(0, kf - 1); ff <= Math.min(7, kf + 1); ff++) {
            const s1 = (kr + (c ? -1 : 1)) * 16 + ff, s2 = (kr + (c ? -2 : 2)) * 16 + ff, pp = P | (c << 3);
            if (board[s1] === pp) { } else if (!(s2 & 0x88) && board[s2] === pp) pen += 8; else pen += 20;
            if (!fileCnt[c][ff + 1]) pen += fileCnt[c ^ 1][ff + 1] ? 6 : 14;
          }
        } else pen += 30;
        // מותאם לכמות חומר התקפי של היריב
        const oq = pcount[Q | ((c ^ 1) << 3)]; mgS -= sg * (pen * (oq ? 1 : 0.5)) | 0;
      }
      const ph = Math.min(phase, 24);
      let s = ((mgS * ph + egS * (24 - ph)) / 24) | 0;
      // מלך מול מלך+חומר: לדחוק את המלך החלש לשוליים ולקרב את המלך החזק
      if (ph <= 6 && !pcount[P] && !pcount[P | 8] && kingSq[0] >= 0 && kingSq[1] >= 0) {
        const strong = s > 0 ? 0 : 1, wk = kingSq[strong ^ 1], sk = kingSq[strong];
        if (Math.abs(s) > 250) {
          const cd = Math.max(3 - (wk >> 4), (wk >> 4) - 4) + Math.max(3 - (wk & 7), (wk & 7) - 4);
          const kd = Math.abs((wk >> 4) - (sk >> 4)) + Math.abs((wk & 7) - (sk & 7));
          const bonus = cd * 12 + (14 - kd) * 5; s += strong ? -bonus : bonus;
        } else { s = (s / 2) | 0; } // בלי רגלים ומעט יתרון — נוטה לתיקו
      }
      s = side ? -s : s;
      return s + 12; // tempo
    }

    /* ---------- SEE ---------- */
    function lva(sq, by) { // משבצת התוקף הזול ביותר, או -1
      if (typeof sq !== 'number' || (sq & 0x88) || sq < 0) return -1;
      const cb = by << 3;
      if (by === 0) { if (!((sq - 15) & 0x88) && board[sq - 15] === P) return sq - 15; if (!((sq - 17) & 0x88) && board[sq - 17] === P) return sq - 17; }
      else { if (!((sq + 15) & 0x88) && board[sq + 15] === (P | 8)) return sq + 15; if (!((sq + 17) & 0x88) && board[sq + 17] === (P | 8)) return sq + 17; }
      for (let i = 0; i < 8; i++) { const t = sq + KN[i]; if (!(t & 0x88) && board[t] === (N | cb)) return t; }
      let bq = -1, rq = -1, qq = -1;
      for (let i = 0; i < 4; i++) { const d = BD[i]; let t = sq + d; while (!(t & 0x88)) { const pc = board[t]; if (pc) { if (pc === (B | cb)) return t; if (pc === (Q | cb) && qq < 0) qq = t; break; } t += d; } }
      for (let i = 0; i < 4; i++) { const d = RD[i]; let t = sq + d; while (!(t & 0x88)) { const pc = board[t]; if (pc) { if (pc === (R | cb) && rq < 0) rq = t; if (pc === (Q | cb) && qq < 0) qq = t; break; } t += d; } }
      if (rq >= 0) return rq; if (qq >= 0) return qq;
      for (let i = 0; i < 8; i++) { const t = sq + KG[i]; if (!(t & 0x88) && board[t] === (K | cb)) return t; }
      return bq;
    }
    const seeSq = new Int16Array(40), seePc = new Int8Array(40), gain = new Int32Array(40);
    function see(m) { // מאזן החלפות על משבצת היעד (מבט הצד שזז)
      if (typeof m !== 'number' || !Number.isFinite(m) || !m) return 0;
      const from = mFrom(m), to = mTo(m); let victim = board[to];
      if (mFlag(m) === 1) victim = P;
      let d = 0, n = 0; gain[0] = SEEV[victim & 7];
      let att = from, attVal = SEEV[board[from] & 7], s = side;
      const saveTo = board[to];
      while (true) {
        d++; gain[d] = attVal - gain[d - 1];
        if (Math.max(-gain[d - 1], gain[d]) < 0) break;
        seeSq[n] = att; seePc[n] = board[att]; n++; board[att] = 0; board[to] = 0;
        s ^= 1; const nx = lva(to, s); if (nx < 0) break;
        att = nx; attVal = SEEV[board[nx] & 7];
      }
      for (let i = n - 1; i >= 0; i--) board[seeSq[i]] = seePc[i];
      board[to] = saveTo;
      while (--d) gain[d - 1] = -Math.max(-gain[d - 1], gain[d]);
      return gain[0];
    }

    /* ---------- טבלת מעברים ---------- */
    let TTBITS = (cfg && Number.isFinite(cfg.ttBits)) ? Math.max(4, Math.min(22, cfg.ttBits | 0)) : 20, TTMASK = (1 << TTBITS) - 1;
    let TK = new Int32Array(1 << TTBITS), TM = new Int32Array(1 << TTBITS), TS = new Int16Array(1 << TTBITS), TD = new Int8Array(1 << TTBITS), TF = new Int8Array(1 << TTBITS);
    function ttSize(bits) { const b = Number.isFinite(bits) ? Math.max(4, Math.min(22, bits | 0)) : 18; TTBITS = b; TTMASK = (1 << b) - 1; TK = new Int32Array(1 << b); TM = new Int32Array(1 << b); TS = new Int16Array(1 << b); TD = new Int8Array(1 << b); TF = new Int8Array(1 << b); }
    function ttClear() { TK.fill(0); TM.fill(0); TS.fill(0); TD.fill(0); TF.fill(0); }
    const EXACT = 1, LOWER = 2, UPPER = 3;
    function ttStore(depth, score, flag, move, ply) {
      const i = hLo & TTMASK;
      if (TF[i] && TK[i] === hHi && TD[i] > depth && flag !== EXACT) return;
      if (score > MATE_BOUND) score += ply; else if (score < -MATE_BOUND) score -= ply;
      const same = TF[i] && TK[i] === hHi; TM[i] = move || (same ? TM[i] : 0); TK[i] = hHi; TS[i] = score; TD[i] = depth; TF[i] = flag;
    }

    /* ---------- חיפוש ---------- */
    let nodes = 0, stopFlag = false, deadline = 0, now = () => Date.now();
    const killers = new Int32Array(MAXPLY * 2), hist = new Int32Array(16 * 128);
    const LMR = []; for (let d = 0; d < 64; d++) { LMR[d] = new Int8Array(64); for (let m = 0; m < 64; m++) LMR[d][m] = d < 3 || m < 3 ? 0 : Math.max(1, Math.floor(0.6 + Math.log(d) * Math.log(m) / 2.3)); }
    const pvTab = new Int32Array(MAXPLY * MAXPLY), pvLen = new Int32Array(MAXPLY);
    function hasNonPawn(c) { const o = c << 3; return pcount[N | o] + pcount[B | o] + pcount[R | o] + pcount[Q | o] > 0; }

    function scoreMoves(base, end, ttMove, ply) {
      for (let i = base; i < end; i++) {
        const m = MV[i], to = mTo(m), victim = board[to], pro = mPro(m);
        if (m === ttMove) MS[i] = 4000000;
        else if (victim || mFlag(m) === 1) { const vv = victim ? SEEV[victim & 7] : 100, av = SEEV[board[mFrom(m)] & 7]; MS[i] = (vv >= av ? 3000000 : (see(m) >= 0 ? 3000000 : 1000000)) + vv * 10 - (av >> 4) + (pro === Q ? 900 : 0); }
        else if (pro) MS[i] = pro === Q ? 2900000 : 0;
        else if (m === killers[ply * 2]) MS[i] = 2000000;
        else if (m === killers[ply * 2 + 1]) MS[i] = 1900000;
        else MS[i] = hist[board[mFrom(m)] * 128 + to];
      }
    }
    function pick(i, end) { let bi = i, bs = MS[i]; for (let j = i + 1; j < end; j++) if (MS[j] > bs) { bs = MS[j]; bi = j; } if (bi !== i) { const tm = MV[i]; MV[i] = MV[bi]; MV[bi] = tm; const ts = MS[i]; MS[i] = MS[bi]; MS[bi] = ts; } return MV[i]; }

    function qs(alpha, beta, ply) {
      if ((++nodes & 2047) === 0 && now() > deadline) stopFlag = true;
      if (stopFlag) return 0;
      pvLen[ply] = 0;
      if (ply >= MAXPLY - 2) return evaluate();
      const stand = evaluate();
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      const base = ply * 256, end = gen(base, true);
      scoreMoves(base, end, 0, ply);
      for (let i = base; i < end; i++) {
        const m = pick(i, end); const victim = board[mTo(m)], pro = mPro(m);
        if (!pro) {
          const vv = victim ? SEEV[victim & 7] : 100;
          if (stand + vv + 200 < alpha) continue; // delta
          if (MS[i] < 3000000) continue; // SEE שלילי
        } else if (pro !== Q) continue;
        if (!make(m)) continue;
        const sc = -qs(-beta, -alpha, ply + 1); unmake();
        if (stopFlag) return 0;
        if (sc > alpha) { alpha = sc; if (sc >= beta) return sc; }
      }
      return alpha;
    }

    function search(depth, alpha, beta, ply, canNull) {
      pvLen[ply] = 0;
      if ((++nodes & 2047) === 0 && now() > deadline) stopFlag = true;
      if (stopFlag) return 0;
      const pvNode = beta - alpha > 1;
      if (ply > 0) {
        if (half >= 100 || isRep(1) || insufficient()) return 0;
        // mate distance pruning
        const ma = Math.max(alpha, -MATE + ply), mb = Math.min(beta, MATE - ply - 1); if (ma >= mb) return ma;
      }
      if (ply >= MAXPLY - 2) return evaluate();
      const chk = inCheck();
      if (chk) depth++;
      if (depth <= 0) return qs(alpha, beta, ply);

      // TT
      const ti = hLo & TTMASK; let ttMove = 0;
      if (TF[ti] && TK[ti] === hHi) {
        ttMove = TM[ti];
        if (TD[ti] >= depth && !pvNode && ply > 0) {
          let s = TS[ti]; if (s > MATE_BOUND) s -= ply; else if (s < -MATE_BOUND) s += ply;
          const fl = TF[ti]; if (fl === EXACT || (fl === LOWER && s >= beta) || (fl === UPPER && s <= alpha)) return s;
        }
      }
      let ev = 0, futile = false;
      if (!chk) {
        ev = evaluate();
        if (!pvNode) {
          if (depth <= 6 && ev - 85 * depth >= beta && Math.abs(beta) < MATE_BOUND) return ev - 85 * depth; // reverse futility
          if (canNull && depth >= 3 && ev >= beta && hasNonPawn(side)) {
            const Rn = 2 + (depth >> 2) + Math.min(2, ((ev - beta) / 250) | 0);
            makeNull(); const s = -search(depth - 1 - Rn, -beta, -beta + 1, ply + 1, false); unmakeNull();
            if (stopFlag) return 0;
            if (s >= beta) return s > MATE_BOUND ? beta : s;
          }
          if (depth <= 3 && ev + [0, 120, 250, 380][depth] <= alpha) futile = true;
        }
      }
      // IID: אם אין מהלך מהטבלה בצומת PV עמוק
      if (!ttMove && pvNode && depth >= 6) { search(depth - 2, alpha, beta, ply, false); if (TF[ti] && TK[ti] === hHi) ttMove = TM[ti]; }

      const base = ply * 256, end = gen(base, false);
      scoreMoves(base, end, ttMove, ply);
      let best = -INF, bestMove = 0, legal = 0, flag = UPPER, quietsTried = 0;
      for (let i = base; i < end; i++) {
        const m = pick(i, end), isCap = board[mTo(m)] !== 0 || mFlag(m) === 1, pro = mPro(m), quiet = !isCap && !pro;
        if (!make(m)) continue;
        legal++;
        const gives = inCheck();
        if (quiet && !pvNode && !chk && !gives && legal > 1 && best > -MATE_BOUND) {
          if (futile) { unmake(); continue; }
          if (depth <= 4 && quietsTried > 3 + depth * depth * 2) { unmake(); continue; } // late move pruning
        }
        if (quiet) quietsTried++;
        let sc;
        if (legal === 1) sc = -search(depth - 1, -beta, -alpha, ply + 1, true);
        else {
          let r = 0;
          if (quiet && !chk && !gives && depth >= 3) { r = LMR[Math.min(depth, 63)][Math.min(legal, 63)]; if (pvNode) r--; if (m === killers[ply * 2] || m === killers[ply * 2 + 1]) r--; if (r < 0) r = 0; if (r > depth - 2) r = depth - 2; }
          sc = -search(depth - 1 - r, -alpha - 1, -alpha, ply + 1, true);
          if (sc > alpha && r > 0) sc = -search(depth - 1, -alpha - 1, -alpha, ply + 1, true);
          if (sc > alpha && sc < beta) sc = -search(depth - 1, -beta, -alpha, ply + 1, true);
        }
        unmake();
        if (stopFlag) return 0;
        if (sc > best) {
          best = sc; bestMove = m;
          if (sc > alpha) {
            alpha = sc; flag = EXACT;
            pvTab[ply * MAXPLY] = m; for (let j = 0; j < pvLen[ply + 1]; j++) pvTab[ply * MAXPLY + 1 + j] = pvTab[(ply + 1) * MAXPLY + j]; pvLen[ply] = pvLen[ply + 1] + 1;
            if (sc >= beta) {
              flag = LOWER;
              if (quiet) {
                if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
                const hi = board[mFrom(m)] * 128 + mTo(m); hist[hi] += depth * depth; if (hist[hi] > 800000) for (let k = 0; k < hist.length; k++) hist[k] >>= 1;
              }
              break;
            }
          }
        }
      }
      if (!legal) return chk ? -MATE + ply : 0;
      ttStore(depth, best, flag, bestMove, ply);
      return best;
    }

    /* ---------- חיפוש שורש עם העמקה הדרגתית ---------- */
    // opt: {time(ms), maxDepth, noise(cp), onInfo(fn)}
    function think(opt) {
      opt = (opt && typeof opt === 'object') ? opt : {};
      const t0 = now(); const time = Number.isFinite(opt.time) && opt.time > 0 ? opt.time : 1000; deadline = t0 + time; stopFlag = false; nodes = 0;
      killers.fill(0); for (let k = 0; k < hist.length; k++) hist[k] >>= 2;
      const maxD = Number.isFinite(opt.maxDepth) && opt.maxDepth >= 1 ? Math.min(64, opt.maxDepth | 0) : 64, noise = Number.isFinite(opt.noise) && opt.noise > 0 ? opt.noise : 0;
      const roots = legalMoves(); if (!roots.length) return { move: 0, score: inCheck() ? -MATE : 0, depth: 0, nodes: 0, pv: [] };
      if (roots.length === 1 && !noise && !opt.analyse) return { move: roots[0], score: 0, depth: 0, nodes: 0, pv: [roots[0]], forced: true };
      let bestMove = roots[0], bestScore = 0, done = 0, pv = [];
      if (noise > 0) {
        // רמות חלשות: כל מהלך שורש נבדק בחלון מלא, מוסיפים רעש אקראי ובוחרים
        const sc = new Array(roots.length).fill(0);
        for (let d = 1; d <= maxD; d++) {
          let ok = true;
          for (let i = 0; i < roots.length; i++) { make(roots[i]); const s = -search(d - 1, -INF, INF, 1, true); unmake(); if (stopFlag) { ok = false; break; } sc[i] = s; }
          if (!ok) break; done = d;
          if (now() - t0 > time * 0.5) break;
        }
        let bi = 0, bv = -INF;
        for (let i = 0; i < roots.length; i++) { const v = sc[i] + (Math.abs(sc[i]) > MATE_BOUND ? 0 : (Math.random() * 2 - 1) * noise); if (v > bv) { bv = v; bi = i; } }
        return { move: roots[bi], score: sc[bi], depth: done, nodes, pv: [roots[bi]] };
      }
      let alpha = -INF, beta = INF;
      for (let d = 1; d <= maxD; d++) {
        let window = 35, sc;
        if (d >= 5) { alpha = bestScore - window; beta = bestScore + window; } else { alpha = -INF; beta = INF; }
        while (true) {
          sc = search(d, alpha, beta, 0, false);
          if (stopFlag) break;
          if (sc <= alpha) { alpha = Math.max(-INF, alpha - window); window *= 2; if (window > 600) alpha = -INF; }
          else if (sc >= beta) { beta = Math.min(INF, beta + window); window *= 2; if (window > 600) beta = INF; }
          else break;
        }
        if (stopFlag) { if (pvLen[0] && pvTab[0] && d > 1) bestMove = pvTab[0]; /* חלקי: מהלך ששיפר את אלפא בעומק הזה, עם תוצאות ילדים שלמות */ break; }
        bestScore = sc; done = d; if (pvLen[0]) { bestMove = pvTab[0]; pv = Array.from(pvTab.subarray(0, pvLen[0])); }
        if (typeof opt.onInfo === 'function') { try { opt.onInfo({ depth: d, score: sc, nodes, ms: now() - t0, pv: pv.map(moveToUci) }); } catch (_) {} }
        if (Math.abs(sc) > MATE_BOUND && d > 4 && MATE - Math.abs(sc) < d) break;
        if (now() - t0 > time * 0.55) break;
      }
      // בדיקת בטיחות: המהלך חייב להיות חוקי
      if (!roots.includes(bestMove)) bestMove = roots[0];
      return { move: bestMove, score: bestScore, depth: done, nodes, pv, ms: now() - t0 };
    }

    /* ---------- UCI / SAN ---------- */
    function moveToUci(m) { if (typeof m !== 'number' || !Number.isFinite(m) || !m) return ''; return sqName(mFrom(m)) + sqName(mTo(m)) + (mPro(m) ? ' pnbrqk'[mPro(m)] : ''); }
    function uciToMove(u) { if (typeof u !== 'string') return 0; const ms = legalMoves(); for (const m of ms) if (moveToUci(m) === u) return m; return 0; }
    function san(m) {
      if (typeof m !== 'number' || !Number.isFinite(m) || !m) return '';
      const from = mFrom(m), to = mTo(m), pc = board[from];
      if (!pc) return '';
      const t = pc & 7, fl = mFlag(m); let s;
      if (fl === 2) s = (to & 7) === 6 ? 'O-O' : 'O-O-O';
      else {
        const cap = board[to] || fl === 1;
        if (t === P) s = (cap ? sqName(from)[0] + 'x' : '') + sqName(to) + (mPro(m) ? '=' + ' PNBRQK'[mPro(m)] : '');
        else {
          let amb = '', sameF = false, sameR = false, any = false;
          for (const o of legalMoves()) { if (o === m || mTo(o) !== to || board[mFrom(o)] !== pc) continue; any = true; if ((mFrom(o) & 7) === (from & 7)) sameF = true; if ((mFrom(o) >> 4) === (from >> 4)) sameR = true; }
          if (any) amb = !sameF ? sqName(from)[0] : !sameR ? sqName(from)[1] : sqName(from);
          s = ' PNBRQK'[t] + amb + (cap ? 'x' : '') + sqName(to);
        }
      }
      if (make(m)) { if (inCheck()) s += legalMoves().length ? '+' : '#'; unmake(); }
      return s;
    }
    // מצב המשחק: 'play' | 'mate' | 'stalemate' | 'fifty' | 'threefold' | 'material'
    function status() {
      const lm = legalMoves().length;
      if (!lm) return inCheck() ? 'mate' : 'stalemate';
      if (insufficient()) return 'material';
      if (half >= 100) return 'fifty';
      if (isRep(2)) return 'threefold';
      return 'play';
    }
    const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    setFen(START);
    return {
      START, setFen, getFen, perft, legalMoves, make, unmake, think, san, status, moveToUci, uciToMove, inCheck, evaluate, see, ttClear, ttSize,
      sqName, sqOf, mFrom, mTo, mPro, mFlag, attacked, lva,
      piece: sq => board[sq], get side() { return side; }, get hash() { return [hLo, hHi]; }, get kingSq() { return kingSq; }, get nodes() { return nodes; }, MATE, MATE_BOUND,
      stop() { stopFlag = true; }
    };
  }

  /* קוד ה-Worker: בונה מנוע משלו. שתי בקשות:
   *   {id, start, moves, opt}                      → חיפוש מהלך למנוע (היריב)
   *   {id, type:'analyse', start, moves, played, depth} → ניתוח המנטור למהלך השחקן, בעומק קבוע (ANALYSE מ-mentor.js) */
  function WORKER_MAIN(E, ANALYSE) {
    E.ttSize(18);
    let lastGameKey = '';
    self.onmessage = ev => {
      const d = (ev && ev.data && typeof ev.data === 'object') ? ev.data : {};
      try {
        if (d.type === 'new') { E.ttClear(); return; }
        E.setFen(d.start || E.START);
        for (const u of Array.isArray(d.moves) ? d.moves : []) { const m = E.uciToMove(u); if (!m) break; E.make(m); }
        if (d.gameKey !== lastGameKey) { E.ttClear(); lastGameKey = d.gameKey; }
        if (d.type === 'analyse') { const t0 = Date.now(), a = ANALYSE(E, d.played, d.depth); a.ms = Date.now() - t0; self.postMessage({ id: d.id, done: true, analysis: a }); return; }
        const r = E.think(Object.assign({}, d.opt || {}));
        self.postMessage({ id: d.id, done: true, move: r.move ? E.moveToUci(r.move) : '', score: r.score, depth: r.depth, nodes: r.nodes, pv: (r.pv || []).map(E.moveToUci), ms: r.ms });
      } catch (e) { self.postMessage({ id: d.id, done: true, error: String(e && e.message || e) }); }
    };
  }

  // רמות היריב: זמן חיפוש, עומק מרבי ורעש אקראי בסנטי-רגלי. שמות בלבד — בלי טענת דירוג.
  const LEVELS = Object.freeze([
    Object.freeze({ id: 'easy', name: 'קל', time: 300, maxDepth: 2, noise: 140 }),
    Object.freeze({ id: 'mid', name: 'בינוני', time: 1000, maxDepth: 4, noise: 35 }),
    Object.freeze({ id: 'strong', name: 'חזק', time: 3000, maxDepth: 64, noise: 0 }),
    Object.freeze({ id: 'champ', name: 'חיפוש ארוך ביותר', time: 6000, maxDepth: 64, noise: 0 })
  ]);

  const api = { ENGINE, WORKER_MAIN, LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else if (root) { try { if (!root.ESH27Chess && !Object.isFrozen(root)) root.ESH27Chess = {}; if (root.ESH27Chess && !Object.isFrozen(root.ESH27Chess)) Object.assign(root.ESH27Chess, api); } catch (_) {} }
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : this);
