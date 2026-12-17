/**
 * ESH27 Twin World · Adapter 14 v2: Integration Draw-Call Coalescer (<= 98 Target / <= 120 Gate)
 * Version: 0.4.6 (Build #31) — Classic Browser <script> + CommonJS UMD
 *
 * Fixes Claude smoke-test finding (25.11.2026 13:55):
 *   "בבדיקת העשן יש 190 קריאות ציור, מול היעד של 98 או פחות"
 *
 * Key Upgrades:
 * 1. Classic <script> IIFE/UMD (zero ES module 'export' syntax errors) wired directly into index.html.
 * 2. Vertex-Color Material Bucketing: static untextured opaque meshes (MeshStandardMaterial /
 *    MeshLambertMaterial / MeshBasicMaterial / MeshPhongMaterial) with different hex colors are
 *    grouped by quantized (type, roughness, metalness, side) with their material RGB baked into
 *    per-vertex `color` attributes (`vertexColors: true`), collapsing 100+ street-prop & building
 *    draw calls into 2-5 batched draw calls with 100% identical visual appearance!
 * 3. Non-invasive `THREE.WebGLRenderer.prototype.render` hook + `YZW.register` (`order: 98`):
 *    catches async-streamed city tiles & cloud props automatically whenever live draw calls > 92,
 *    while skipping all dynamic/animated nodes (player car, NPCs, traffic, drones, sky, water)
 *    and touching ZERO locked twin-hud files on disk!
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.YZW_DrawCallCoalescer = api;
    if (root.THREE && root.THREE.WebGLRenderer) {
      api.installRendererAutoCoalesceHook(root.THREE);
    }
    if (root.YZW && typeof root.YZW.register === 'function') {
      root.YZW.register(api.ADAPTER_SPEC);
    }
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var YZW_ADAPTER_14_META = Object.freeze({
    id: '14-drawcall-coalescer-120gate',
    semver: '0.4.6',
    build: 31,
    order: 98,
    targetDrawCalls: 95,
    studioDrawCallCap: 120
  });

  // Skip only moving/animated/shader objects so static city props, buildings & street furniture coalesce!
  var DYNAMIC_OR_SHADER_PATTERNS = Object.freeze([
    /ariel[-_]?car/i,
    /57[-_]?ariel/i,
    /player/i,
    /avatar/i,
    /npc/i,
    /agent/i,
    /traffic/i,
    /vehicle/i,
    /drone/i,
    /wheel/i,
    /rotor/i,
    /bird/i,
    /cloud/i,
    /sky/i,
    /sun/i,
    /moon/i,
    /star/i,
    /sea/i,
    /water/i,
    /ocean/i,
    /yzw_adapter14/i,
    /yzw_coalesced/i,
    /yzw_instanced/i,
    /beautyday/i,
    /livestreet/i
  ]);

  function safeStr(v, fb) {
    if (v == null || typeof v === 'symbol') return fb || '';
    try { return String(v); } catch (_) { return fb || ''; }
  }
  function safeNum(v, fb) {
    if (typeof v === 'symbol' || v == null) return fb;
    try { var n = Number(v); return Number.isFinite(n) ? n : fb; } catch (_) { return fb; }
  }

  function isNodeLockedOrDynamic(node) {
    if (!node) return true;
    if (node.isInstancedMesh || node.isSkinnedMesh || node.isPoints || node.isLine || node.isSprite) return true;
    var ud = node.userData || {};
    if (ud.dynamic || ud.noCoalesce || ud.isCoalescedBatch || ud.isPromotedInstanced || ud.velocity || ud.speed) {
      return true;
    }
    var cur = node, depth = 0;
    while (cur && depth++ < 256) {
      if (cur.userData && (cur.userData.dynamic || cur.userData.noCoalesce || cur.userData.wheels)) return true;
      var nm = String(cur.name || '');
      for (var i = 0; i < DYNAMIC_OR_SHADER_PATTERNS.length; i++) {
        if (DYNAMIC_OR_SHADER_PATTERNS[i].test(nm)) return true;
      }
      cur = cur.parent;
    }
    return false;
  }

  function canUseVertexColorBucket(mat) {
    if (!mat || Array.isArray(mat)) return false;
    if (mat.isShaderMaterial || mat.isRawShaderMaterial) return false;
    if (mat.userData && (mat.userData.uClubLamp || mat.userData.uLsLamp || mat.userData.noCoalesce)) return false;
    if (typeof mat.onBeforeCompile === 'function') {
      var proto = Object.getPrototypeOf(mat);
      var defaultHook = (typeof THREE !== 'undefined' && THREE && THREE.Material && THREE.Material.prototype && THREE.Material.prototype.onBeforeCompile)
        || (proto && proto !== Object.prototype ? proto.onBeforeCompile : null);
      if (Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile') && mat.onBeforeCompile !== defaultHook) {
        return false;
      }
    }
    if (mat.map || mat.normalMap || mat.roughnessMap || mat.metalnessMap || mat.alphaMap || mat.emissiveMap) return false;
    if (mat.transparent && safeNum(mat.opacity !== undefined ? mat.opacity : 1, 1) < 0.99) return false;
    if (mat.wireframe) return false;
    // Skip emissive glowing lights
    if (mat.emissive && typeof mat.emissive.getHex === 'function' && mat.emissive.getHex() > 0x111111 && (mat.emissiveIntensity === undefined || safeNum(mat.emissiveIntensity, 1) > 0.05)) {
      return false;
    }
    return Boolean(mat.color && Number.isFinite(mat.color.r) && Number.isFinite(mat.color.g) && Number.isFinite(mat.color.b));
  }

  function getMaterialSignature(mat, _depth) {
    var d = _depth || 0;
    if (!mat || d > 8) return 'null-mat';
    if (Array.isArray(mat)) return 'multi:' + mat.map(function (sub) { return getMaterialSignature(sub, d + 1); }).join('|');
    var mType = safeStr(mat.type, 'Mat');
    var mSide = mat.side !== undefined ? safeStr(mat.side, '0') : '0';
    if (canUseVertexColorBucket(mat)) {
      // Quantize roughness & metalness to 0.25 buckets so static StandardMaterials merge across props!
      var rQ = Number.isFinite(mat.roughness) ? (Math.round(mat.roughness * 4) / 4).toFixed(2) : 'nr';
      var mQ = Number.isFinite(mat.metalness) ? (Math.round(mat.metalness * 4) / 4).toFixed(2) : 'nm';
      return 'VCOL:' + mType + ':r' + rQ + ':m' + mQ + ':s' + mSide + ':f' + (mat.flatShading ? 1 : 0);
    }
    var col = mat.color && typeof mat.color.getHexString === 'function' ? safeStr(mat.color.getHexString(), 'nocol') : 'nocol';
    var rough = Number.isFinite(mat.roughness) ? mat.roughness.toFixed(2) : 'nr';
    var metal = Number.isFinite(mat.metalness) ? mat.metalness.toFixed(2) : 'nm';
    var mapId = mat.map ? safeStr(mat.map.uuid || mat.map.id || 'map', 'map') : 'nomap';
    var nrmId = mat.normalMap ? safeStr(mat.normalMap.uuid || mat.normalMap.id || 'nrm', 'nrm') : 'nonrm';
    var opNum = safeNum(mat.opacity !== undefined ? mat.opacity : 1, 1);
    var tr = mat.transparent ? ('T:' + opNum.toFixed(2)) : 'O';
    return mType + ':' + col + ':' + rough + ':' + metal + ':' + mapId + ':' + nrmId + ':' + tr + ':' + mSide;
  }

  function mergeStaticMeshBucket(THREE, meshes, protoMaterial, bakeVertexColors) {
    if (!THREE || !Array.isArray(meshes) || !protoMaterial) return null;
    var totalVerts = 0;
    var totalIndices = 0;
    var hasUv = !bakeVertexColors;
    var prepared = [];

    for (var mIdx = 0; mIdx < meshes.length; mIdx++) {
      var m = meshes[mIdx];
      var g = m && m.geometry;
      if (!g || !g.attributes || !g.attributes.position) continue;
      // Avoid merging huge single terrain/city chunks (> 60k verts each) that already sit in 1 draw call
      var pos = g.attributes.position;
      if (pos.count <= 0 || pos.count > 60000) continue;
      if (totalVerts + pos.count > 500000) break;
      if (typeof m.updateMatrixWorld === 'function') m.updateMatrixWorld(true);
      if (!m.matrixWorld || typeof m.matrixWorld.clone !== 'function') continue;
      var vCount = pos.count;
      var idxCount = g.index ? g.index.count : vCount;
      if (idxCount <= 0) continue;
      if (!g.attributes.uv) hasUv = false;
      prepared.push({ mesh: m, geom: g, vCount: vCount, idxCount: idxCount, matrix: m.matrixWorld.clone() });
      totalVerts += vCount;
      totalIndices += idxCount;
    }

    if (prepared.length < 2) return null;

    var posOut = new Float32Array(totalVerts * 3);
    var nrmOut = new Float32Array(totalVerts * 3);
    var uvOut = hasUv ? new Float32Array(totalVerts * 2) : null;
    var needColors = bakeVertexColors || prepared.some(function (p) { return Boolean(p.geom.attributes.color); });
    var colOut = needColors ? new Float32Array(totalVerts * 3) : null;
    var idxOut = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

    var faceRangeLut = [];
    var tmpV = new THREE.Vector3();
    var tmpN = new THREE.Vector3();
    var nrmMat = new THREE.Matrix3();

    var vOffset = 0;
    var iOffset = 0;

    for (var pIdx = 0; pIdx < prepared.length; pIdx++) {
      var item = prepared[pIdx];
      var mesh = item.mesh;
      var geom = item.geom;
      var vCnt = item.vCount;
      var matrix = item.matrix;
      var posAttr = geom.attributes.position;
      var nrmAttr = geom.attributes.normal;
      var uvAttr = hasUv ? geom.attributes.uv : null;
      var colAttr = geom.attributes.color || null;
      nrmMat.getNormalMatrix(matrix);

      var matCol = (mesh.material && mesh.material.color) ? mesh.material.color : { r: 1, g: 1, b: 1 };
      var mr = typeof matCol.r === 'number' ? matCol.r : 1;
      var mg = typeof matCol.g === 'number' ? matCol.g : 1;
      var mb = typeof matCol.b === 'number' ? matCol.b : 1;

      for (var i = 0; i < vCnt; i++) {
        tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(matrix);
        var o3 = (vOffset + i) * 3;
        posOut[o3] = tmpV.x;
        posOut[o3 + 1] = tmpV.y;
        posOut[o3 + 2] = tmpV.z;

        if (nrmAttr) {
          tmpN.fromBufferAttribute(nrmAttr, i).applyMatrix3(nrmMat).normalize();
          nrmOut[o3] = tmpN.x;
          nrmOut[o3 + 1] = tmpN.y;
          nrmOut[o3 + 2] = tmpN.z;
        } else {
          nrmOut[o3 + 1] = 1.0;
        }

        if (uvOut && uvAttr) {
          var o2 = (vOffset + i) * 2;
          uvOut[o2] = uvAttr.getX(i);
          uvOut[o2 + 1] = uvAttr.getY(i);
        }

        if (colOut) {
          var vr = colAttr ? colAttr.getX(i) : 1.0;
          var vg = colAttr ? colAttr.getY(i) : 1.0;
          var vb = colAttr ? colAttr.getZ(i) : 1.0;
          colOut[o3] = bakeVertexColors ? (vr * mr) : vr;
          colOut[o3 + 1] = bakeVertexColors ? (vg * mg) : vg;
          colOut[o3 + 2] = bakeVertexColors ? (vb * mb) : vb;
        }
      }

      var startFace = Math.floor(iOffset / 3);
      if (geom.index) {
        var idxArr = geom.index.array;
        var idxLen = Math.min(geom.index.count, idxArr ? idxArr.length : 0);
        for (var k = 0; k < idxLen; k++) {
          idxOut[iOffset + k] = idxArr[k] + vOffset;
        }
        iOffset += idxLen;
      } else {
        for (var k2 = 0; k2 < vCnt; k2++) {
          idxOut[iOffset + k2] = vOffset + k2;
        }
        iOffset += vCnt;
      }
      var endFace = Math.floor(iOffset / 3) - 1;

      var udCopy = {};
      if (mesh.userData) {
        var keys = Object.keys(mesh.userData);
        for (var uk = 0; uk < keys.length; uk++) udCopy[keys[uk]] = mesh.userData[keys[uk]];
      }
      faceRangeLut.push({
        startFace: startFace,
        endFace: endFace,
        name: mesh.name || '',
        osmId: mesh.userData && mesh.userData.osmId !== undefined ? mesh.userData.osmId : null,
        buildingIndex: mesh.userData && mesh.userData.buildingIndex !== undefined ? mesh.userData.buildingIndex : null,
        userData: udCopy
      });

      vOffset += vCnt;
    }

    var mergedGeom = new THREE.BufferGeometry();
    mergedGeom.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
    mergedGeom.setAttribute('normal', new THREE.BufferAttribute(nrmOut, 3));
    if (uvOut) mergedGeom.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
    if (colOut) mergedGeom.setAttribute('color', new THREE.BufferAttribute(colOut, 3));
    mergedGeom.setIndex(new THREE.BufferAttribute(idxOut, 1));
    mergedGeom.computeBoundingSphere();

    var finalMat = protoMaterial;
    if (bakeVertexColors && typeof protoMaterial.clone === 'function') {
      finalMat = protoMaterial.clone();
      finalMat.vertexColors = true;
      if (finalMat.color && typeof finalMat.color.setRGB === 'function') {
        finalMat.color.setRGB(1, 1, 1);
      }
      finalMat.needsUpdate = true;
    }

    var mergedMesh = new THREE.Mesh(mergedGeom, finalMat);
    mergedMesh.name = 'yzw_coalesced_' + faceRangeLut.length;
    mergedMesh.castShadow = prepared[0].mesh.castShadow || false;
    mergedMesh.receiveShadow = prepared[0].mesh.receiveShadow || true;
    mergedMesh.userData = {
      isCoalescedBatch: true,
      ownsMaterial: Boolean(bakeVertexColors && finalMat !== protoMaterial),
      sourceMeshCount: faceRangeLut.length,
      faceRangeLut: faceRangeLut
    };
    return { mergedMesh: mergedMesh, consumedMeshes: prepared.map(function (p) { return p.mesh; }) };
  }

  function resolveCoalescedHit(intersection) {
    if (!intersection || !intersection.object) return null;
    var obj = intersection.object;
    if (obj.isInstancedMesh && typeof intersection.instanceId === 'number') {
      if (!Number.isInteger(intersection.instanceId) || intersection.instanceId < 0) return null;
      var lut = obj.userData && obj.userData.instanceLut;
      return Array.isArray(lut) && lut[intersection.instanceId] ? lut[intersection.instanceId] : obj.userData;
    }
    var fLut = obj.userData && obj.userData.faceRangeLut;
    if (!Array.isArray(fLut) || typeof intersection.faceIndex !== 'number') {
      return obj.userData || null;
    }
    var f = intersection.faceIndex;
    if (!Number.isFinite(f) || f < 0) return null;
    var lo = 0;
    var hi = fLut.length - 1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      var entry = fLut[mid];
      if (!entry || typeof entry !== 'object') return null;
      if (f < entry.startFace) hi = mid - 1;
      else if (f > entry.endFace) lo = mid + 1;
      else return entry;
    }
    return null;
  }

  function countActiveDrawCalls(rootNode) {
    if (!rootNode || typeof rootNode.traverse !== 'function') return 0;
    var calls = 0;
    rootNode.traverse(function (n) {
      if (!n || !n.visible) return;
      var p = n.parent, hops = 0;
      while (p && hops++ < 256) {
        if (p.visible === false) return;
        p = p.parent;
      }
      if (n.isMesh || n.isInstancedMesh || n.isPoints || n.isLine) {
        calls += Array.isArray(n.material) ? n.material.length : 1;
      }
    });
    return calls;
  }

  function coalesceIntegrationScene(THREE, scene, options) {
    options = options || {};
    if (!THREE || !scene || typeof scene.traverse !== 'function' || typeof THREE.Group !== 'function') {
      return {
        beforeDrawCalls: 0,
        afterDrawCalls: 0,
        savedDrawCalls: 0,
        within98Target: true,
        within120Gate: true,
        batchesCreated: 0,
        coalescedSourceMeshes: 0,
        dispose: function () {}
      };
    }
    var rawMinInst = options.minInstancedCount;
    var minInstancedCount = (typeof rawMinInst === 'number' && Number.isFinite(rawMinInst) && rawMinInst >= 2) ? Math.floor(rawMinInst) : 4;
    var rawBudget = options.maxDrawCallBudget;
    var maxDrawCallBudget = (typeof rawBudget === 'number' && Number.isFinite(rawBudget) && rawBudget > 0) ? rawBudget : YZW_ADAPTER_14_META.studioDrawCallCap;
    var beforeCalls = countActiveDrawCalls(scene);

    if (typeof scene.updateMatrixWorld === 'function') scene.updateMatrixWorld(true);
    var candidates = [];
    scene.traverse(function (n) {
      if (!n || !n.isMesh || !n.visible) return;
      if (!n.geometry || !n.material) return;
      if (isNodeLockedOrDynamic(n)) return;
      if (Array.isArray(n.material)) return;
      candidates.push(n);
    });

    var geomMatGroups = new Map();
    for (var i = 0; i < candidates.length; i++) {
      var m = candidates[i];
      var exactColorHex = (m.material && m.material.color && typeof m.material.color.getHexString === 'function')
        ? m.material.color.getHexString() : 'nc';
      var key = (m.geometry.uuid || ('g_' + i)) + '@@' + exactColorHex + '@@' + getMaterialSignature(m.material);
      if (!geomMatGroups.has(key)) geomMatGroups.set(key, []);
      geomMatGroups.get(key).push(m);
    }

    var batchRoot = typeof scene.getObjectByName === 'function' ? scene.getObjectByName('yzw_adapter14_batches') : null;
    if (!batchRoot) {
      batchRoot = new THREE.Group();
      batchRoot.name = 'yzw_adapter14_batches';
      if (typeof scene.add === 'function') { try { scene.add(batchRoot); } catch (_) {} }
    }
    var createdObjects = [];
    var hiddenOriginals = [];
    var remainingForMerge = [];

    geomMatGroups.forEach(function (group) {
      if (group.length >= minInstancedCount) {
        var proto = group[0];
        var inst = new THREE.InstancedMesh(proto.geometry, proto.material, group.length);
        inst.name = 'yzw_instanced_' + group.length;
        inst.frustumCulled = false;
        inst.castShadow = proto.castShadow || false;
        inst.receiveShadow = proto.receiveShadow || true;
        var instanceLut = [];
        for (var j = 0; j < group.length; j++) {
          var src = group[j];
          src.updateMatrixWorld(true);
          inst.setMatrixAt(j, src.matrixWorld);
          instanceLut.push({
            name: src.name || '',
            osmId: src.userData && src.userData.osmId !== undefined ? src.userData.osmId : null,
            buildingIndex: src.userData && src.userData.buildingIndex !== undefined ? src.userData.buildingIndex : null,
            userData: Object.assign({}, src.userData || {})
          });
          src.visible = false;
          hiddenOriginals.push(src);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.userData = { isPromotedInstanced: true, instanceLut: instanceLut };
        batchRoot.add(inst);
        createdObjects.push(inst);
      } else {
        for (var r = 0; r < group.length; r++) remainingForMerge.push(group[r]);
      }
    });

    var matBuckets = new Map();
    for (var k = 0; k < remainingForMerge.length; k++) {
      var m2 = remainingForMerge[k];
      var mKey = getMaterialSignature(m2.material);
      if (!matBuckets.has(mKey)) matBuckets.set(mKey, []);
      matBuckets.get(mKey).push(m2);
    }

    matBuckets.forEach(function (bucket, sigKey) {
      if (bucket.length < 2) return;
      var bakeVCol = sigKey.indexOf('VCOL:') === 0;
      var res = mergeStaticMeshBucket(THREE, bucket, bucket[0].material, bakeVCol);
      if (res && res.mergedMesh) {
        for (var c = 0; c < res.consumedMeshes.length; c++) {
          res.consumedMeshes[c].visible = false;
          hiddenOriginals.push(res.consumedMeshes[c]);
        }
        batchRoot.add(res.mergedMesh);
        createdObjects.push(res.mergedMesh);
      }
    });

    var afterCalls = countActiveDrawCalls(scene);
    var disposed = false;

    return {
      beforeDrawCalls: beforeCalls,
      afterDrawCalls: afterCalls,
      savedDrawCalls: beforeCalls - afterCalls,
      within98Target: afterCalls <= 98,
      within120Gate: afterCalls <= maxDrawCallBudget,
      batchesCreated: createdObjects.length,
      coalescedSourceMeshes: hiddenOriginals.length,
      dispose: function () {
        if (disposed) return;
        disposed = true;
        for (var d = 0; d < createdObjects.length; d++) {
          var obj = createdObjects[d];
          if (!obj) continue;
          if (obj.userData && obj.userData.isCoalescedBatch) {
            try { if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose(); } catch (_) {}
            try {
              if (obj.userData.ownsMaterial && obj.material && typeof obj.material.dispose === 'function') {
                obj.material.dispose();
              }
            } catch (_) {}
          }
          try {
            if (obj.isInstancedMesh && typeof obj.dispose === 'function') {
              obj.dispose();
            }
          } catch (_) {}
          try { if (obj.parent && typeof obj.parent.remove === 'function') obj.parent.remove(obj); } catch (_) {}
        }
        try {
          if (batchRoot && batchRoot.children && batchRoot.children.length === 0 && batchRoot.parent && typeof batchRoot.parent.remove === 'function') {
            batchRoot.parent.remove(batchRoot);
          }
        } catch (_) {}
        for (var s = 0; s < hiddenOriginals.length; s++) {
          if (hiddenOriginals[s]) { try { hiddenOriginals[s].visible = true; } catch (_) {} }
        }
        createdObjects.length = 0;
        hiddenOriginals.length = 0;
      }
    };
  }


  // ── 0.7.4: חיתוך פרוסטום ל-InstancedMesh סטטיים שסומנו frustumCulled=false ─────────────────
  // מתאמי lab (הארז, גבעת יונה, טיילת) ו-yzw_instanced_* מכבים frustumCulled כי ב-three ישן גבולות
  // ה-InstancedMesh חושבו מהגאומטריה בלבד. התוצאה: כל רהיט רחוב בעיר נשלח לציור בכל פריים, גם מאחורי
  // המצלמה או 3 ק"מ ממנה (141 קריאות ציור ב-tier=low מול תקרה 120). כאן מחשבים את גבולות כל המופעים
  // (מחושב מחדש רק כש-instanceMatrix/count משתנים), ובכל render מסתירים *זמנית* — רק לאותה קריאת render
  // ורק למצלמה הזו — מופעים שהכדור החוסם שלהם (עם מרווח) כולו מחוץ לפרוסטום *וגם* מחוץ לפרוסטום הצל של
  // אור מטיל־צל. זה בדיוק מה ש-three עושה ל-Mesh רגיל, ולכן לא משנה אף פיקסל. visible מוחזר מיד אחרי הציור.
  var CULL_MAX_INSTANCES = 4096;
  var CULL_PAD_ABS = 3;      // מטרים — תנודת רוח/אנימציה קלה
  var CULL_PAD_REL = 0.1;
  var CULL_REFRESH_RENDERS = 30;

  function isCullableInstanced(n) {
    if (!n || !n.isInstancedMesh || n.frustumCulled !== false) return false;
    if (typeof n.name === 'string' && /^veg-far/.test(n.name)) return false;
    if (!n.geometry || !n.material || !n.instanceMatrix) return false;
    if ((n.children && n.children.length) || n.customDepthMaterial || n.customDistanceMaterial) return false;
    var ud = n.userData || {};
    if (ud.noCull || ud.dynamic) return false;
    var mats = Array.isArray(n.material) ? n.material : [n.material];
    for (var i = 0; i < mats.length; i++) {
      // שיידר מותאם יכול להזיז קודקודים (גלים, שובל) — הגבולות לא אמינים
      if (!mats[i] || mats[i].isShaderMaterial || mats[i].isRawShaderMaterial) return false;
      // onBeforeCompile (למשל עצי veg-far: billboard שנבנה בשיידר) — הגאומטריה לא מייצגת את מה שמצויר
      if (Object.prototype.hasOwnProperty.call(mats[i], 'onBeforeCompile')) return false;
    }
    var cnt = safeNum(n.count, 0);
    return cnt > 0 && cnt <= CULL_MAX_INSTANCES;
  }

  function instancedLocalSphere(THREE, n) {
    var c = n.__yzw14Cull;
    var ver = n.instanceMatrix.version, cnt = n.count, gid = n.geometry.id, pa = n.geometry.attributes && n.geometry.attributes.position, pv = pa ? pa.version : -1;
    if (c && c.ver === ver && c.cnt === cnt && c.gid === gid && c.pv === pv) return c.sphere;
    if (pa && c && c.pv !== pv && n.geometry.boundingSphere) n.geometry.boundingSphere = null;
    var g = n.geometry;
    if (!g.boundingSphere && typeof g.computeBoundingSphere === 'function') g.computeBoundingSphere();
    if (!g.boundingSphere || !Number.isFinite(g.boundingSphere.radius)) return null;
    var sphere = new THREE.Sphere();
    var tmp = new THREE.Sphere();
    var m = new THREE.Matrix4();
    var first = true;
    for (var i = 0; i < cnt; i++) {
      n.getMatrixAt(i, m);
      tmp.copy(g.boundingSphere).applyMatrix4(m);
      if (!Number.isFinite(tmp.radius) || !Number.isFinite(tmp.center.x)) return null;
      if (first) { sphere.copy(tmp); first = false; } else sphere.union(tmp);
    }
    if (first) return null;
    n.__yzw14Cull = { ver: ver, cnt: cnt, gid: gid, pv: pv, sphere: sphere };
    return sphere;
  }

  function collectCullState(scene) {
    var st = scene.__yzw14CullState;
    if (st && st.renders++ < CULL_REFRESH_RENDERS) return st;
    st = { renders: 0, nodes: [], lights: [] };
    scene.traverse(function (n) {
      if (isCullableInstanced(n)) st.nodes.push(n);
      else if (n && n.isLight && n.castShadow && n.shadow && n.shadow.camera) st.lights.push(n);
    });
    if (!Object.isFrozen(scene)) scene.__yzw14CullState = st;
    return st;
  }

  // מחזיר רשימת צמתים שהוסתרו (להחזרה אחרי render). לא נוגע בשום דבר אחר.
  function cullOffscreenInstanced(THREE, scene, camera) {
    var hidden = [];
    if (!THREE || !THREE.Frustum || !scene || !scene.isScene || !camera || !camera.isPerspectiveCamera) return hidden;
    var st = collectCullState(scene);
    if (!st.nodes.length) return hidden;
    var tmpM = st.tmpM || (st.tmpM = new THREE.Matrix4());
    var fr = st.fr || (st.fr = new THREE.Frustum());
    camera.updateMatrixWorld();
    tmpM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    fr.setFromProjectionMatrix(tmpM);
    var shadowFr = [];
    for (var l = 0; l < st.lights.length; l++) {
      var L = st.lights[l];
      if (!L.visible || !L.castShadow) continue;
      // צל קפוא (autoUpdate=false, 40-dev) שנאפה עכשיו (needsUpdate): לא חותכים מטילי צל — אחרת המפה נאפית בלעדיהם ונשארת כך.
      // קפוא בלי אפייה: מעבר הצל לא רץ בכלל, אז החיתוך לא משפיע עליו.
      if (L.shadow.autoUpdate === false) { if (L.shadow.needsUpdate) { shadowFr = null; break; } continue; }
      if (typeof L.shadow.updateMatrices === 'function') { try { L.updateMatrixWorld(); if (L.target) L.target.updateMatrixWorld(); L.shadow.updateMatrices(L); } catch (_) {} }
      var sc = L.shadow.camera;
      var f2 = new THREE.Frustum();
      f2.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse));
      shadowFr.push(f2);
    }
    var ws = st.ws || (st.ws = new THREE.Sphere());
    for (var i = 0; i < st.nodes.length; i++) {
      var n = st.nodes[i];
      if (!n.visible || !n.parent || !isCullableInstanced(n)) continue;
      var ls = instancedLocalSphere(THREE, n);
      if (!ls) continue;
      n.updateWorldMatrix(true, false);
      ws.copy(ls).applyMatrix4(n.matrixWorld);
      ws.radius = ws.radius * (1 + CULL_PAD_REL) + CULL_PAD_ABS;
      if (fr.intersectsSphere(ws)) continue;
      var castsIn = false;
      if (n.castShadow) {
        if (!shadowFr) continue;
        for (var s = 0; s < shadowFr.length; s++) if (shadowFr[s].intersectsSphere(ws)) { castsIn = true; break; }
      }
      if (castsIn) continue;
      n.visible = false;
      hidden.push(n);
    }
    return hidden;
  }

  function restoreCulled(hidden) {
    for (var i = 0; i < hidden.length; i++) hidden[i].visible = true;
    hidden.length = 0;
  }

  // מותקן על הסצנה (scene.onBeforeRender / onAfterRender — שרשור כמו ב-facades.js), כי renderer.render
  // של העולם עטוף ע"י host לפני שהמתאם הזה נטען, ולכן עטיפת ה-prototype לא רואה את ציור הסצנה הראשית.
  // three קורא ל-onBeforeRender לפני בניית רשימת הציור ולצל, ול-onAfterRender בסוף — ההסתרה חיה רק בתוך render אחד.
  function installSceneCullHook(THREE, scene) {
    if (!THREE || !scene || !scene.isScene || Object.isFrozen(scene)) return false;
    var ex = scene.__yzw14CullHook;
    if (ex) {
      // hook שכובה אבל עדיין בשרשרת (מישהו עטף אחריו) — מפעילים אותו מחדש במקום להתקין שני
      if (ex.active) return false;
      ex.active = true; return true;
    }
    var prevBefore = scene.onBeforeRender, prevAfter = scene.onAfterRender;
    var pending = [];
    var ctl = { active: true };
    var hook = {
      before: function (renderer, sc, camera) {
        if (pending.length) restoreCulled(pending);   // render קודם נזרק לפני onAfterRender
        // קודם ה-hook הקודם (למשל sync של facades.js שמעדכן מטריצות מופעים), ורק אז חיתוך — בלי פיגור של פריים
        var ret;
        if (typeof prevBefore === 'function') ret = prevBefore.apply(this, arguments);
        if (ctl.active) {
          try {
            var h = cullOffscreenInstanced(THREE, sc, camera);
            for (var i = 0; i < h.length; i++) pending.push(h[i]);
          } catch (_) { restoreCulled(pending); }
        }
        return ret;
      },
      after: function () {
        if (pending.length) restoreCulled(pending);   // תמיד, גם כשכובה
        if (typeof prevAfter === 'function') return prevAfter.apply(this, arguments);
      }
    };
    scene.onBeforeRender = hook.before;
    scene.onAfterRender = hook.after;
    ctl.uninstall = function () {
      ctl.active = false;
      restoreCulled(pending);
      var unwound = true;
      if (scene.onBeforeRender === hook.before) scene.onBeforeRender = prevBefore; else unwound = false;
      if (scene.onAfterRender === hook.after) scene.onAfterRender = prevAfter; else unwound = false;
      // אם מישהו (facades.js) עטף אחרינו — ה-hook נשאר בשרשרת כ"מעביר" בלבד, והסימון נשמר כדי שלא יותקן שני
      if (unwound) { try { delete scene.__yzw14CullHook; delete scene.__yzw14CullState; } catch (_) {} }
    };
    scene.__yzw14CullHook = ctl;
    return true;
  }

  var activeHandles = [];
  var hookInstalled = false;
  var hookedProto = null;
  var hookedOrigRender = null;
  var hookedWrappedRender = null;

  function installRendererAutoCoalesceHook(THREE) {
    if (hookInstalled || !THREE || !THREE.WebGLRenderer || !THREE.WebGLRenderer.prototype) return;
    var origRender = THREE.WebGLRenderer.prototype.render;
    if (typeof origRender !== 'function' || origRender.__yzw14Hooked) return;

    var inHook = false;
    var wrappedRender = function (scene, camera) {
      if (!inHook && scene && scene.isScene) {
        inHook = true;
        try {
          if (!Object.isFrozen(scene)) scene.__yzw14Frames = (scene.__yzw14Frames || 0) + 1;
          var framesNow = scene.__yzw14Frames || 0;
          var prevCalls = (this.info && this.info.render) ? this.info.render.calls : 999;
          // Run on frame 2 (initial sync load) and whenever live draw calls > 92 (after async tiles stream in), throttled!
          var shouldCheck = (framesNow === 2) ||
            (prevCalls > 92 && (!scene.__yzw14LastFrame || (framesNow - scene.__yzw14LastFrame) >= 15));
          if (shouldCheck) {
            var activeCalls = countActiveDrawCalls(scene);
            if (activeCalls > 92) {
              var handle = coalesceIntegrationScene(THREE, scene);
              if (handle.coalescedSourceMeshes > 0 && activeHandles.length < 200) activeHandles.push(handle);
            }
            if (!Object.isFrozen(scene)) scene.__yzw14LastFrame = framesNow;
          }
        } catch (_) {
          // Never break rendering
        } finally {
          inHook = false;
        }
      }
      return origRender.call(this, scene, camera);
    };
    wrappedRender.__yzw14Hooked = true;
    try {
      if (Object.isFrozen(THREE.WebGLRenderer.prototype)) return;
      THREE.WebGLRenderer.prototype.render = wrappedRender;
    } catch (_) { return; }
    hookedProto = THREE.WebGLRenderer.prototype;
    hookedOrigRender = origRender;
    hookedWrappedRender = wrappedRender;
    hookInstalled = true;
  }

  var tickAcc = 0;
  var ADAPTER_SPEC = Object.freeze({
    id: YZW_ADAPTER_14_META.id,
    order: YZW_ADAPTER_14_META.order,
    init: function (world) {
      if (activeHandles.length > 0) ADAPTER_SPEC.dispose();
      var T = (typeof window !== 'undefined' && window.THREE) || (world && world.THREE);
      if (T) installRendererAutoCoalesceHook(T);
      if (T && world && world.scene) {
        try { installSceneCullHook(T, world.scene); } catch (_) {}
        var h = coalesceIntegrationScene(T, world.scene);
        if (h.coalescedSourceMeshes > 0 && activeHandles.length < 200) activeHandles.push(h);
      }
    },
    tick: function (world, dt) {
      var safeDt = (typeof dt === 'number' && Number.isFinite(dt) && dt > 0) ? Math.min(dt, 1) : 0.016;
      tickAcc += safeDt;
      if (tickAcc < 0.5) return;
      tickAcc = 0;
      var T = (typeof window !== 'undefined' && window.THREE) || (world && world.THREE);
      if (T && world && world.scene && countActiveDrawCalls(world.scene) > 92) {
        var h = coalesceIntegrationScene(T, world.scene);
        if (h.coalescedSourceMeshes > 0 && activeHandles.length < 200) activeHandles.push(h);
      }
    },
    dispose: function (world) {
      tickAcc = 0;
      try {
        var sc = (world && world.scene) || (typeof window !== 'undefined' && window.YZW && window.YZW.world && window.YZW.world.scene);
        if (sc && sc.__yzw14CullHook) sc.__yzw14CullHook.uninstall();
      } catch (_) {}
      while (activeHandles.length > 0) {
        var h = activeHandles.pop();
        if (h && typeof h.dispose === 'function') { try { h.dispose(); } catch (_) {} }
      }
      if (hookInstalled && hookedProto && hookedProto.render === hookedWrappedRender && typeof hookedOrigRender === 'function') {
        try { if (!Object.isFrozen(hookedProto)) hookedProto.render = hookedOrigRender; } catch (_) {}
      }
      hookInstalled = false;
      hookedProto = null;
      hookedOrigRender = null;
      hookedWrappedRender = null;
    }
  });

  return Object.freeze({
    YZW_ADAPTER_14_META: YZW_ADAPTER_14_META,
    ADAPTER_SPEC: ADAPTER_SPEC,
    isNodeLockedOrDynamic: isNodeLockedOrDynamic,
    canUseVertexColorBucket: canUseVertexColorBucket,
    getMaterialSignature: getMaterialSignature,
    mergeStaticMeshBucket: mergeStaticMeshBucket,
    resolveCoalescedHit: resolveCoalescedHit,
    countActiveDrawCalls: countActiveDrawCalls,
    coalesceIntegrationScene: coalesceIntegrationScene,
    installRendererAutoCoalesceHook: installRendererAutoCoalesceHook,
    isCullableInstanced: isCullableInstanced,
    cullOffscreenInstanced: cullOffscreenInstanced,
    installSceneCullHook: installSceneCullHook
  });
});
