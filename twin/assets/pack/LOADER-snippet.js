/* ESH27 asset pack – loader snippet for the engine/game teams (three.js r186).
 * Tested in /home/claude/swarm/assets/viewer.html (Chrome, 360x800). Two variants: pick the one that matches your build.
 *
 * ── Variant A: classic scripts with window.THREE (what twin/game and twin/engine use today) ──
 *   <script src="vendor/three.min.js"></script>                       // your r186 build
 *   <script src="ASSETS/vendor/esh-assets-loaders.js"></script>       // exposes window.ESH_ASSETS
 */
function _eshRoot() {
  if (typeof window !== 'undefined' && window) return window;
  if (typeof globalThis !== 'undefined' && globalThis) return globalThis;
  return null;
}
function _eshBase(ASSETS) {
  const s = (typeof ASSETS === 'string' && ASSETS.trim()) ? ASSETS.trim() : 'assets/pack/';
  return s.endsWith('/') ? s : s + '/';
}
const _ESH_ASSET_NAME_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function eshCreateLoaders(renderer, ASSETS = 'assets/pack/') {
  const root = _eshRoot();
  const A = root && root.ESH_ASSETS;
  if (!A || typeof A.KTX2Loader !== 'function' || typeof A.GLTFLoader !== 'function' || typeof A.HDRLoader !== 'function') {
    throw new Error('ESH_ASSETS is not loaded');
  }
  const base = _eshBase(ASSETS);
  const ktx2 = new A.KTX2Loader()
    .setTranscoderPath(base + 'vendor/basis/')   // basis_transcoder.js + .wasm (Apache-2.0)
    .detectSupport(renderer);                       // picks ASTC / ETC2 / BC7 / … per device
  const gltf = new A.GLTFLoader()
    .setMeshoptDecoder(A.MeshoptDecoder)            // models are EXT_meshopt_compression + quantized
    .setKTX2Loader(ktx2);                           // for GLBs with KHR_texture_basisu
  const hdr = new A.HDRLoader();
  let disposed = false;
  return {
    ktx2, gltf, hdr,
    dispose() {
      if (disposed) return;
      disposed = true;
      try { if (ktx2 && typeof ktx2.dispose === 'function') ktx2.dispose(); } catch (_) {}
    },
  };
}

/* Material from pack/textures (9 materials, see textures/materials.json: tile_m = metres per repeat)
 * ORM = R:AO, G:roughness, B:metalness  (glTF convention) */
async function eshMaterial(L, name, { size = 512, ktx = true, ASSETS = 'assets/pack/' } = {}) {
  const root = _eshRoot();
  const T = root && root.THREE;
  if (!T || !L || typeof name !== 'string' || !_ESH_ASSET_NAME_RE.test(name)) {
    throw new Error('eshMaterial: invalid THREE, loaders, or asset name');
  }
  if (!Number.isInteger(size) || size < 64 || size > 4096) {
    throw new Error('eshMaterial: invalid texture size');
  }
  if (ktx && (!L.ktx2 || typeof L.ktx2.loadAsync !== 'function')) {
    throw new Error('eshMaterial: missing ktx2 loader');
  }
  const base = _eshBase(ASSETS);
  const load = (map, srgb) => (ktx ? L.ktx2.loadAsync(`${base}textures/${name}_${map}_${size}.ktx2`)
                                  : new T.TextureLoader().loadAsync(`${base}textures/${name}_${map}_${size}.webp`))
    .then(t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 4; return t; });
  const [map, normalMap, orm] = await Promise.all([load('albedo', true), load('normal'), load('orm')]);
  // NB: KTX2 at 1024 exists only with `node tools/optimize.mjs --hi-ktx2`; default 1024 tier is WebP.
  if (name === 'glass') return new T.MeshStandardMaterial({ map, normalMap, aoMap: null, roughness: 0.05, metalness: 0.6, envMapIntensity: 2.2, color: 0xb8d0dc }); // opaque reflective window
  return new T.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, metalnessMap: orm, aoMap: orm, roughness: 1, metalness: 1 }); // factors × ORM channels
  // set texture.repeat = (surface metres / tile_m) per mesh; aoMap uses uv (r151+ no uv2 needed when aoMap.channel = 0)
}

/* Sky / image-based light (Poly Haven CC0, 512x256 RGBE, ~0.5MB, ~0.3MB gzip) */
async function eshSky(L, renderer, scene, name = 'quarry_01', ASSETS = 'assets/pack/') {
  const root = _eshRoot();
  const T = root && root.THREE;
  if (!T || !L || !L.hdr || typeof L.hdr.loadAsync !== 'function' || !renderer || !scene) {
    throw new Error('eshSky: missing dependencies');
  }
  if (typeof name !== 'string' || !_ESH_ASSET_NAME_RE.test(name)) {
    throw new Error('eshSky: invalid sky name');
  }
  const base = _eshBase(ASSETS);
  const tex = await L.hdr.loadAsync(`${base}sky/${name}_512.hdr`);
  tex.mapping = T.EquirectangularReflectionMapping;
  const pmrem = new T.PMREMGenerator(renderer);
  const pmremRT = pmrem.fromEquirectangular(tex);
  try { pmrem.dispose(); } catch (_) {}
  try { if (scene.userData && scene.userData._eshSkyRT && typeof scene.userData._eshSkyRT.dispose === 'function') scene.userData._eshSkyRT.dispose(); } catch (_) {}
  try { if (scene.userData && scene.userData._eshSkyTex && typeof scene.userData._eshSkyTex.dispose === 'function') scene.userData._eshSkyTex.dispose(); } catch (_) {}
  if (scene.userData && !Object.isFrozen(scene.userData)) {
    try { scene.userData._eshSkyRT = pmremRT; scene.userData._eshSkyTex = tex; } catch (_) {}
  }
  try { scene.environment = pmremRT.texture; } catch (_) {}
  try { scene.background = tex; } catch (_) {}               // or keep the engine's Sky shader and use the HDR only for lighting
  try { scene.environmentIntensity = 0.6; } catch (_) {}     // the sun DirectionalLight does the direct light (+ shadows)
  let disposed = false;
  return {
    tex, pmremRT,
    dispose() {
      if (disposed) return;
      disposed = true;
      try { if (pmremRT && typeof pmremRT.dispose === 'function') pmremRT.dispose(); } catch (_) {}
      try { if (tex && typeof tex.dispose === 'function') tex.dispose(); } catch (_) {}
    },
  };
}

/* Spinning parts in the procedural models (node names):
 *   helicopter: rotor_main (rotate Y), rotor_tail (rotate X)
 *   drone_quad: prop_0..prop_3 (rotate Y, alternate direction)
 *   car_*: wheel_FL, wheel_FR, wheel_RL, wheel_RR (rotate X; front wheels steer around Y)
 *   jetpack: nozzle_L, nozzle_R (attach flame/particles, pointing −Y)
 * Vehicles face +Z, units are metres, +Y up.
 *
 * ── Variant B: ES modules (bundler / importmap) ──
 * import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
 * import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
 * import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
 * import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
 * const ktx2 = new KTX2Loader().setTranscoderPath('/assets/pack/vendor/basis/').detectSupport(renderer);
 * const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2);
 *
 * Instancing (budget: ≤150 draw calls): load a prop once, then
 *   const src = (await gltf.loadAsync('…/street_light.glb')).scene;
 *   src.traverse(o => { if (o.isMesh) { const im = new THREE.InstancedMesh(o.geometry, o.material, N); … im.setMatrixAt(i, m); scene.add(im); } });
 *   (apply the node's world matrix × each instance matrix; one InstancedMesh per material)
 */
