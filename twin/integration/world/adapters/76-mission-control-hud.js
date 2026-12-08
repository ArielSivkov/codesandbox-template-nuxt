/**
 * בס"ד
 * ESH27 Twin World & Game — SpaceX / Starlink-Grade Engineering Sprint
 * Stage HR-06 (11:00): 76-mission-control-hud.js
 *
 * First-Principles Dragon / Starship Flight Director Vector Mission Control HUD:
 * 1. 3D Quaternion FDAI Navball Orthographic Projection (Horizon, Pitch Ladder, Prograde & G-FOLD Director)
 * 2. Specific Proper Acceleration G-Load Meter (n_G = ||a_kin - g|| / g_0)
 * 3. Ku-Band SNR & Shannon-Hartley Spectral Efficiency Waterfall (log2(1 + SNR) bps/Hz)
 * 4. 600-Frame Zero-GC TypedArray Black-Box Flight Data Recorder (FDR) with IEEE 802.3 CRC-32 & Time-Scrubbing Replay
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else if (root) {
    if (!Object.isFrozen(root)) { try { root.TwinMissionControlHud = factory(); } catch (_) {} }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const HR06_HUD_CONSTANTS = Object.freeze({
    GRAVITY_MPS2: 9.80665,
    KU_CHANNEL_BW_MHZ: 240.0,
    FDR_CAPACITY_FRAMES: 600,
    FDR_CHANNELS_PER_FRAME: 16,
    WATERFALL_HISTORY_LEN: 60,
    CRC32_POLY: 0xedb88320
  });

  // Precompute IEEE 802.3 CRC-32 lookup table
  const CRC32_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (HR06_HUD_CONSTANTS.CRC32_POLY ^ (c >>> 1)) : (c >>> 1);
    }
    CRC32_TABLE[i] = c >>> 0;
  }

  /**
   * Computes IEEE 802.3 CRC-32 checksum over a Float64Array or Uint8Array buffer view.
   */
  function computeCrc32(floatArraySlice) {
    if (!floatArraySlice || !floatArraySlice.buffer) return 0;
    const isRealBuf = floatArraySlice.buffer instanceof ArrayBuffer
      || (typeof SharedArrayBuffer !== 'undefined' && floatArraySlice.buffer instanceof SharedArrayBuffer);
    if (!isRealBuf) return 0;
    const off = floatArraySlice.byteOffset || 0;
    const len = floatArraySlice.byteLength;
    const bufLen = floatArraySlice.buffer.byteLength;
    if (!Number.isInteger(off) || !Number.isInteger(len) || off < 0 || len < 0 || off + len > bufLen) return 0;
    const bytes = new Uint8Array(floatArraySlice.buffer, off, len);
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      const idx = (crc ^ bytes[i]) & 0xff;
      crc = (CRC32_TABLE[idx] ^ (crc >>> 8)) >>> 0;
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function formatCrc32Hex(crcUint32) {
    const v = (typeof crcUint32 === 'number' && Number.isFinite(crcUint32)) ? (crcUint32 >>> 0) : 0;
    return '0x' + v.toString(16).toUpperCase().padStart(8, '0');
  }

  /**
   * Computes dimensionless Proper G-Load Factor n_G = ||a_kin - g_vec||_2 / g_0
   * and Shannon-Hartley Spectral Efficiency eta = log2(1 + 10^(SNR_dB/10)) [bps/Hz].
   */
  function evaluateTelemetryInvariants(velPrev, velCurr, dtSec, snrDb) {
    const g0 = HR06_HUD_CONSTANTS.GRAVITY_MPS2;
    const fin = (v, fb = 0.0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
    const vp = Array.isArray(velPrev) ? velPrev : [0, 0, 0];
    const vc = Array.isArray(velCurr) ? velCurr : [0, 0, 0];
    const dt = Math.max(1e-4, fin(dtSec, 0.1));
    const ax = (fin(vc[0]) - fin(vp[0])) / dt;
    const ay = (fin(vc[1]) - fin(vp[1])) / dt;
    const az = (fin(vc[2]) - fin(vp[2])) / dt;
    // Specific force f = a_kinematic - [0, 0, -g0]
    const fx = ax;
    const fy = ay;
    const fz = az + g0;
    const rawG = Math.hypot(fx, fy, fz) / g0;
    const properGLoad = Number.isFinite(rawG) ? Math.min(1e6, rawG) : 1.0;

    const snrLin = Math.pow(10.0, Math.max(-15.0, Math.min(35.0, fin(snrDb, 0.0))) / 10.0);
    const shannonEfficiencyBpsHz = Math.log2(1.0 + snrLin);
    const shannonCapacityMbps = HR06_HUD_CONSTANTS.KU_CHANNEL_BW_MHZ * shannonEfficiencyBpsHz;

    return {
      properGLoad,
      shannonEfficiencyBpsHz,
      shannonCapacityMbps
    };
  }

  /**
   * Projects 3D unit attitude quaternion q = [qw, qx, qy, qz], relative velocity vRel,
   * and G-FOLD command vector uCmd onto 2D orthographic FDAI Navball coordinates in [-1, +1]^2.
   */
  function projectQuaternionNavball(quat, vRel = [5, 0, 0], uCmd = [0, 0, 9.81]) {
    const fin = (v, fb = 0.0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
    const qIn = Array.isArray(quat) ? quat : [1, 0, 0, 0];
    const q0 = fin(qIn[0], 1.0), q1 = fin(qIn[1], 0.0), q2 = fin(qIn[2], 0.0), q3 = fin(qIn[3], 0.0);
    const qMax = Math.max(Math.abs(q0), Math.abs(q1), Math.abs(q2), Math.abs(q3));
    const qs0 = qMax > 1e100 ? q0 / qMax : q0, qs1 = qMax > 1e100 ? q1 / qMax : q1, qs2 = qMax > 1e100 ? q2 / qMax : q2, qs3 = qMax > 1e100 ? q3 / qMax : q3;
    const nq = Math.hypot(qs0, qs1, qs2, qs3) || 1.0;
    const qw = qs0 / nq, qx = qs1 / nq, qy = qs2 / nq, qz = qs3 / nq;

    // Exact Euler extraction for horizon line & pitch ladder rendering, while markers use full rotation matrix R^T
    const sinr_cosp = 2 * (qw * qx + qy * qz);
    const cosr_cosp = 1 - 2 * (qx * qx + qy * qy);
    const rollRad = Math.atan2(sinr_cosp, cosr_cosp);

    const sinp = 2 * (qw * qy - qz * qx);
    const pitchRad = Math.abs(sinp) >= 1 ? Math.sign(sinp) * (Math.PI / 2) : Math.asin(sinp);

    const siny_cosp = 2 * (qw * qz + qx * qy);
    const cosy_cosp = 1 - 2 * (qy * qy + qz * qz);
    const yawRad = Math.atan2(siny_cosp, cosy_cosp);

    // Rotation matrix Body-to-ENU R
    const R00 = 1 - 2 * (qy * qy + qz * qz);
    const R01 = 2 * (qx * qy - qw * qz);
    const R02 = 2 * (qx * qz + qw * qy);
    const R10 = 2 * (qx * qy + qw * qz);
    const R11 = 1 - 2 * (qx * qx + qz * qz);
    const R12 = 2 * (qy * qz - qw * qx);
    const R20 = 2 * (qx * qz - qw * qy);
    const R21 = 2 * (qy * qz + qw * qx);
    const R22 = 1 - 2 * (qx * qx + qy * qy);

    function projectEnuVecToNavball(vec) {
      if (!Array.isArray(vec)) return { x: 0.0, y: 0.0, visible: true };
      const vx = fin(vec[0], 0.0), vy = fin(vec[1], 0.0), vz = fin(vec[2], 0.0);
      const vMax = Math.max(Math.abs(vx), Math.abs(vy), Math.abs(vz));
      const sx = vMax > 1e100 ? vx / vMax : vx, sy = vMax > 1e100 ? vy / vMax : vy, sz = vMax > 1e100 ? vz / vMax : vz;
      const nv = Math.hypot(sx, sy, sz);
      if (nv < 1e-6) return { x: 0.0, y: 0.0, visible: true };
      const ux = sx / nv, uy = sy / nv, uz = sz / nv;
      // Transform into body frame: v_B = R^T * u_ENU
      const bx = R00 * ux + R10 * uy + R20 * uz;
      const by = R01 * ux + R11 * uy + R21 * uz;
      const bz = R02 * ux + R12 * uy + R22 * uz;
      return {
        x: Math.max(-0.92, Math.min(0.92, by)),
        y: Math.max(-0.92, Math.min(0.92, bz - 0.55 * bx)),
        visible: bx >= -0.35
      };
    }

    return {
      rollRad,
      pitchRad,
      yawRad,
      rollDeg: (rollRad * 180.0) / Math.PI,
      pitchDeg: (pitchRad * 180.0) / Math.PI,
      yawDeg: ((yawRad * 180.0) / Math.PI + 360.0) % 360.0,
      horizonOffsetNorm: Math.max(-0.88, Math.min(0.88, Math.sin(pitchRad))),
      progradeMarker: projectEnuVecToNavball(vRel),
      gfoldDirectorMarker: projectEnuVecToNavball(uCmd)
    };
  }

  /**
   * Creates a deterministic Zero-GC 600-Frame Black-Box Flight Data Recorder (FDR) Ring Buffer
   * with per-frame CRC-32 integrity hashing and instant time-scrubbing replay.
   */
  function createBlackBoxFdrRecorder(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const rawCap = opts.capacity ?? HR06_HUD_CONSTANTS.FDR_CAPACITY_FRAMES;
    const capacity = Number.isFinite(rawCap) ? Math.max(1, Math.min(100000, Math.floor(rawCap))) : HR06_HUD_CONSTANTS.FDR_CAPACITY_FRAMES;
    const stride = HR06_HUD_CONSTANTS.FDR_CHANNELS_PER_FRAME;
    const dataBuffer = new Float64Array(capacity * stride);
    const crcBuffer = new Uint32Array(capacity);

    let writeHead = 0;
    let frameCount = 0;
    let replayMode = false;
    let scrubNormalized = 1.0; // 1.0 = latest frame, 0.0 = oldest frame in buffer

    // Rolling 60-sample SNR & Shannon capacity waterfall buffers
    const wfLen = HR06_HUD_CONSTANTS.WATERFALL_HISTORY_LEN;
    const wfSnrDb = new Float32Array(wfLen);
    const wfShannonEff = new Float32Array(wfLen);
    const wfEkfErrM = new Float32Array(wfLen);
    let wfHead = 0;

    function recordFrame(telemetry) {
      const tel = telemetry && typeof telemetry === 'object' ? telemetry : {};
      const fin = (v, fb) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
      const base = writeHead * stride;
      const snrDb = fin(tel.snrDb, 18.4);
      const shannonEff = fin(tel.shannonEfficiencyBpsHz, 6.12);
      const ekfErrM = fin(tel.ekfErrM, 0.79);
      dataBuffer[base + 0] = fin(tel.tSec, 0.0);
      dataBuffer[base + 1] = fin(tel.p?.[0], 0.0);
      dataBuffer[base + 2] = fin(tel.p?.[1], 0.0);
      dataBuffer[base + 3] = fin(tel.p?.[2], 0.0);
      dataBuffer[base + 4] = fin(tel.v?.[0], 0.0);
      dataBuffer[base + 5] = fin(tel.v?.[1], 0.0);
      dataBuffer[base + 6] = fin(tel.v?.[2], 0.0);
      dataBuffer[base + 7] = fin(tel.q?.[0], 1.0);
      dataBuffer[base + 8] = fin(tel.q?.[1], 0.0);
      dataBuffer[base + 9] = fin(tel.q?.[2], 0.0);
      dataBuffer[base + 10] = fin(tel.q?.[3], 0.0);
      dataBuffer[base + 11] = fin(tel.properGLoad, 1.0);
      dataBuffer[base + 12] = snrDb;
      dataBuffer[base + 13] = shannonEff;
      dataBuffer[base + 14] = ekfErrM;
      dataBuffer[base + 15] = fin(tel.pa12cfTempC, 69.2);

      const slice = dataBuffer.subarray(base, base + stride);
      const crc = computeCrc32(slice);
      crcBuffer[writeHead] = crc;

      writeHead = (writeHead + 1) % capacity;
      if (frameCount < capacity) frameCount++;

      // Push into waterfall ring
      wfSnrDb[wfHead] = snrDb;
      wfShannonEff[wfHead] = shannonEff;
      wfEkfErrM[wfHead] = ekfErrM;
      wfHead = (wfHead + 1) % wfLen;

      return {
        frameIndex: (writeHead + capacity - 1) % capacity,
        storedFrames: frameCount,
        crc32: crc,
        crc32Hex: formatCrc32Hex(crc)
      };
    }

    function readFrameByNormalizedScrub(norm01 = scrubNormalized) {
      if (frameCount === 0) return null;
      const safeNorm = (typeof norm01 === 'number' && Number.isFinite(norm01)) ? norm01 : scrubNormalized;
      const clamped = Math.max(0.0, Math.min(1.0, Number.isFinite(safeNorm) ? safeNorm : 1.0));
      const oldestIdx = frameCount < capacity ? 0 : writeHead;
      const offset = Math.min(frameCount - 1, Math.floor(clamped * (frameCount - 1)));
      const idx = (oldestIdx + offset) % capacity;
      const base = idx * stride;
      const slice = dataBuffer.subarray(base, base + stride);
      const storedCrc = crcBuffer[idx];
      const verifiedCrc = computeCrc32(slice);

      return {
        frameIndex: idx,
        storedFrames: frameCount,
        crcValid: storedCrc === verifiedCrc,
        crc32: storedCrc,
        crc32Hex: formatCrc32Hex(storedCrc),
        tSec: dataBuffer[base + 0],
        p: [dataBuffer[base + 1], dataBuffer[base + 2], dataBuffer[base + 3]],
        v: [dataBuffer[base + 4], dataBuffer[base + 5], dataBuffer[base + 6]],
        q: [dataBuffer[base + 7], dataBuffer[base + 8], dataBuffer[base + 9], dataBuffer[base + 10]],
        properGLoad: dataBuffer[base + 11],
        snrDb: dataBuffer[base + 12],
        shannonEfficiencyBpsHz: dataBuffer[base + 13],
        ekfErrM: dataBuffer[base + 14],
        pa12cfTempC: dataBuffer[base + 15]
      };
    }

    function setReplayState(isReplay, normScrub = scrubNormalized) {
      replayMode = Boolean(isReplay);
      if (typeof normScrub === 'number' && Number.isFinite(normScrub)) {
        scrubNormalized = Math.max(0.0, Math.min(1.0, normScrub));
      }
    }

    return {
      capacity,
      dataBuffer,
      crcBuffer,
      wfSnrDb,
      wfShannonEff,
      wfEkfErrM,
      getWfHead: () => wfHead,
      getStoredFrames: () => frameCount,
      isReplayMode: () => replayMode,
      getScrubNormalized: () => scrubNormalized,
      setReplayState,
      recordFrame,
      readFrameByNormalizedScrub
    };
  }

  /**
   * Renders the Dragon / Starship Vector FDAI Navball and Ku-Band SNR Waterfall onto a 2D HTML5 Canvas
   * in 60 FPS with zero WebGL Draw Call overhead and zero CSS blur.
   */
  function renderVectorHudCanvas(canvasEl, navballProj, fdrRecorder, liveMetrics = {}) {
    if (!canvasEl || typeof canvasEl.getContext !== 'function') return;
    const w = canvasEl.width;
    const h = canvasEl.height;
    if (!(Number.isFinite(w) && Number.isFinite(h) && w > 32 && h > 32)) return;
    if (!navballProj || !fdrRecorder || !fdrRecorder.wfSnrDb || typeof fdrRecorder.getWfHead !== 'function') return;
    const metrics = liveMetrics && typeof liveMetrics === 'object' ? liveMetrics : {};
    let ctx = null;
    try { ctx = canvasEl.getContext('2d'); } catch (_) { return; }
    if (!ctx) return;

    try {
      ctx.clearRect(0, 0, w, h);

      // Background grid
      ctx.fillStyle = '#070D19';
      ctx.fillRect(0, 0, w, h);

      // --- Left Half: Ku-Band SNR & Shannon Spectral Efficiency Waterfall ---
      const wfX = 8;
      const wfY = 16;
      const wfW = Math.max(8, Math.floor(w * 0.54) - 14);
      const wfH = Math.max(8, h - 24);

      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 1;
      ctx.strokeRect(wfX, wfY, wfW, wfH);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillText('SNR & SHANNON WATERFALL (11.7GHz)', wfX + 2, 12);

      const wfLen = HR06_HUD_CONSTANTS.WATERFALL_HISTORY_LEN;
      let rawHead = 0;
      try { rawHead = fdrRecorder.getWfHead(); } catch (_) { rawHead = 0; }
      const head = Number.isFinite(rawHead) ? ((Math.floor(rawHead) % wfLen) + wfLen) % wfLen : 0;
      const snrBuf = fdrRecorder.wfSnrDb;
      const barW = Math.max(1.5, wfW / wfLen);

      ctx.beginPath();
      for (let i = 0; i < wfLen; i++) {
        const idx = (head + i) % wfLen;
        const snr = Number.isFinite(snrBuf[idx]) ? snrBuf[idx] : 0;
        const norm = Math.max(0.05, Math.min(1.0, (snr + 5.0) / 30.0));
        const bx = wfX + i * barW;
        const bh = norm * (wfH - 6);
        const by = wfY + wfH - bh;

        ctx.fillStyle = snr >= 12.0 ? 'rgba(16, 185, 129, 0.45)' : snr >= 3.0 ? 'rgba(56, 189, 248, 0.45)' : 'rgba(244, 63, 94, 0.55)';
        ctx.fillRect(bx, by, Math.max(1, barW - 0.6), bh);

        if (i === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      }
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // --- Right Half: Dragon/Starship Vector FDAI Navball ---
      const cx = Math.floor(w * 0.77);
      const cy = Math.floor(h * 0.52);
      const r = Math.max(4, Math.min(Math.floor(h * 0.40), Math.floor(w * 0.20)));

      ctx.save();
      try {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.clip();

        // Rotate artificial horizon by -rollRad and shift by horizonOffsetNorm
        ctx.translate(cx, cy);
        ctx.rotate(-(Number.isFinite(navballProj.rollRad) ? navballProj.rollRad : 0));
        const pitchPx = (Number.isFinite(navballProj.horizonOffsetNorm) ? navballProj.horizonOffsetNorm : 0) * r * 0.85;

        // Sky hemisphere
        ctx.fillStyle = '#0C4A6E';
        ctx.fillRect(-r * 1.5, -r * 1.5 + pitchPx, r * 3, r * 1.5);
        // Ground hemisphere
        ctx.fillStyle = '#3B2314';
        ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 1.5);
        // Horizon line
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-r, pitchPx);
        ctx.lineTo(r, pitchPx);
        ctx.stroke();

        // Pitch ladder rungs (+-15 deg, +-30 deg)
        ctx.strokeStyle = 'rgba(241, 245, 249, 0.65)';
        ctx.lineWidth = 1;
        for (const deg of [-30, -15, 15, 30]) {
          const py = pitchPx - (deg / 45.0) * (r * 0.65);
          const lw = Math.abs(deg) === 30 ? r * 0.36 : r * 0.22;
          ctx.beginPath();
          ctx.moveTo(-lw, py);
          ctx.lineTo(lw, py);
          ctx.stroke();
        }
      } finally {
        try { ctx.restore(); } catch (_) {}
      }

      // Prograde Velocity Marker (emerald circle)
      const pm = navballProj.progradeMarker || { x: 0, y: 0 };
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx + (Number.isFinite(pm.x) ? pm.x : 0) * r * 0.72, cy - (Number.isFinite(pm.y) ? pm.y : 0) * r * 0.72, 4.2, 0, Math.PI * 2);
      ctx.stroke();

      // G-FOLD Flight Director Reticle (amber crosshair)
      const dm = navballProj.gfoldDirectorMarker || { x: 0, y: 0 };
      const dx = cx + (Number.isFinite(dm.x) ? dm.x : 0) * r * 0.72;
      const dy = cy - (Number.isFinite(dm.y) ? dm.y : 0) * r * 0.72;
      ctx.strokeStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(dx - 5, dy);
      ctx.lineTo(dx + 5, dy);
      ctx.moveTo(dx, dy - 5);
      ctx.lineTo(dx, dy + 5);
      ctx.stroke();

      // Fixed Aircraft Reference Wings & Outer Bezel
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy);
      ctx.lineTo(cx - 3, cy);
      ctx.moveTo(cx + 3, cy);
      ctx.lineTo(cx + 10, cy);
      ctx.stroke();

      ctx.strokeStyle = metrics.isReplay ? '#F59E0B' : '#38BDF8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } catch (_) {}
  }

  return Object.freeze({
    HR06_HUD_CONSTANTS,
    computeCrc32,
    formatCrc32Hex,
    evaluateTelemetryInvariants,
    projectQuaternionNavball,
    createBlackBoxFdrRecorder,
    renderVectorHudCanvas
  });
});
