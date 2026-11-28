/* ==========================================================================
   GIẢI 3D — Tiện ích WebGL, PRNG định danh, Adaptive DPR & Giải phóng GPU (utils.js)
   - Seeded PRNG (mulberry32) đảm bảo mọi khung hình & replay tái lập 100%
   - Hàm nội suy Bezier bậc 2 không cấp phát bộ nhớ (0 GC trong vòng lặp 60fps)
   - Adaptive DPR Guard tự hạ DPR nếu thiết bị tải nặng (<35fps)
   - Giải phóng đệ quy toàn bộ GPU resources không rò rỉ VRAM
   ========================================================================== */
import * as THREE from "three";

export const TAU = Math.PI * 2;
export const DEG2RAD = Math.PI / 180;

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(x) {
  const t = clamp(x, 0, 1);
  return 1 - Math.pow(1 - t, 3);
}

export function easeInOutCubic(x) {
  const t = clamp(x, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeInOutSine(x) {
  const t = clamp(x, 0, 1);
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

export function easeOutBack(x) {
  const t = clamp(x, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/* Nội suy đường cong Bezier bậc 2 thuần toán học — 0 object allocation mỗi frame */
export function evalQuadBezier3(p0, p1, p2, u, out) {
  const t = clamp(u, 0, 1);
  const inv = 1 - t;
  const a = inv * inv;
  const b = 2 * inv * t;
  const c = t * t;
  out.set(
    a * p0.x + b * p1.x + c * p2.x,
    a * p0.y + b * p1.y + c * p2.y,
    a * p0.z + b * p1.z + c * p2.z
  );
  return out;
}

/* Seeded PRNG (Mulberry32) */
export function createRng(seed = 20261215) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randRange(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

export function supportsWebGL() {
  try {
    const c = document.createElement("canvas");
    const gl =
      c.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
      c.getContext("webgl", { failIfMajorPerformanceCaveat: false }) ||
      c.getContext("experimental-webgl");
    if (!gl) return false;
    const ext = gl.getExtension("WEBGL_lose_context");
    if (ext) ext.loseContext();
    return true;
  } catch (_) {
    return false;
  }
}

/* Phân tầng chất lượng tinh gọn: giảm 6-8x overdraw mà hạt chấm nhỏ vẫn mịn sắc nét */
export function getQualityProfile(width = window.innerWidth) {
  const coarse = Boolean(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  const reduceMotion = Boolean(
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const isCompact = width < 820 || coarse;
  const cores = typeof navigator !== "undefined" && navigator.hardwareConcurrency
    ? navigator.hardwareConcurrency
    : 4;
  const lowEnd = isCompact && cores <= 4;

  if (lowEnd) {
    return {
      isCompact: true,
      reduceMotion,
      dprCap: 1.15,
      morphCount: 5800,
      sparkCount: 500,
      ambientCount: 140,
      petalCount: 22,
      pointScale: 0.92,
      antialias: false,
    };
  }
  if (isCompact) {
    return {
      isCompact: true,
      reduceMotion,
      dprCap: 1.25,
      morphCount: 7400,
      sparkCount: 650,
      ambientCount: 180,
      petalCount: 28,
      pointScale: 0.95,
      antialias: true,
    };
  }
  return {
    isCompact: false,
    reduceMotion,
    dprCap: 1.5,
    morphCount: 13500,
    sparkCount: 1200,
    ambientCount: 240,
    petalCount: 36,
    pointScale: 0.92,
    antialias: true,
  };
}

/* Bộ giám sát FPS tự động hạ DPR nhẹ nếu GPU tích hợp khung hình > 28ms */
export function createAdaptiveDprGuard(initialDpr, onApplyDpr) {
  let curDpr = initialDpr;
  let sampleCount = 0;
  let accumMs = 0;
  let adjusted = false;

  return {
    reset(nextDpr) {
      curDpr = nextDpr;
      sampleCount = 0;
      accumMs = 0;
      adjusted = false;
    },
    tick(dtSec) {
      if (adjusted || curDpr <= 1.02) return;
      const ms = dtSec * 1000;
      if (ms < 4 || ms > 120) return; // bỏ qua frame đầu / tab blur
      accumMs += ms;
      sampleCount++;
      if (sampleCount >= 14) {
        const avg = accumMs / sampleCount;
        sampleCount = 0;
        accumMs = 0;
        if (avg > 28) {
          curDpr = Math.max(1.0, Number((curDpr - 0.25).toFixed(2)));
          adjusted = curDpr <= 1.02;
          onApplyDpr(curDpr);
        } else {
          // Mượt >= 35fps -> khóa ổn định không can thiệp nữa
          adjusted = true;
        }
      }
    },
  };
}

/* ==========================================================================
   Giải phóng tài nguyên GPU toàn diện (references/resource-disposal.md)
   ========================================================================== */
const TEXTURE_KEYS = [
  "map", "alphaMap", "aoMap", "bumpMap", "displacementMap", "emissiveMap",
  "envMap", "lightMap", "metalnessMap", "normalMap", "roughnessMap",
  "clearcoatMap", "clearcoatNormalMap", "clearcoatRoughnessMap",
  "sheenColorMap", "sheenRoughnessMap", "specularMap", "specularColorMap",
  "specularIntensityMap", "transmissionMap", "thicknessMap", "iridescenceMap",
  "iridescenceThicknessMap", "gradientMap", "matcap",
];

export function disposeTexturesOf(material, disposedSet = new Set()) {
  if (!material) return;
  for (const key of TEXTURE_KEYS) {
    const tex = material[key];
    if (tex && tex.isTexture && !disposedSet.has(tex)) {
      disposedSet.add(tex);
      tex.dispose();
    }
    if (tex && tex.isTexture) material[key] = null;
  }
  for (const key of Object.keys(material)) {
    const v = material[key];
    if (v && v.isTexture && !disposedSet.has(v)) {
      disposedSet.add(v);
      v.dispose();
    }
  }
  if (material.uniforms) {
    for (const u of Object.values(material.uniforms)) {
      if (u && u.value && u.value.isTexture && !disposedSet.has(u.value)) {
        disposedSet.add(u.value);
        u.value.dispose();
      }
    }
  }
}

export function disposeMaterial(material, disposedSet = new Set()) {
  if (!material || disposedSet.has(material)) return;
  disposedSet.add(material);
  disposeTexturesOf(material, disposedSet);
  material.dispose();
}

export function disposeObject(root, disposedSet = new Set()) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry && !disposedSet.has(obj.geometry)) {
      disposedSet.add(obj.geometry);
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) disposeMaterial(m, disposedSet);
    }
    if (obj.skeleton && obj.skeleton.boneTexture && !disposedSet.has(obj.skeleton.boneTexture)) {
      disposedSet.add(obj.skeleton.boneTexture);
      obj.skeleton.boneTexture.dispose();
    }
    if (obj.shadow && obj.shadow.map && !disposedSet.has(obj.shadow.map)) {
      disposedSet.add(obj.shadow.map);
      obj.shadow.map.dispose();
    }
  });
  if (root.parent) root.parent.remove(root);
}

export function teardownRenderer(renderer, scene, extraDisposables = []) {
  const disposedSet = new Set();
  if (renderer) renderer.setAnimationLoop(null);
  for (const item of extraDisposables) {
    if (!item || disposedSet.has(item)) continue;
    disposedSet.add(item);
    if (typeof item.dispose === "function") item.dispose();
  }
  if (scene) {
    if (scene.environment && scene.environment.isTexture && !disposedSet.has(scene.environment)) {
      disposedSet.add(scene.environment);
      scene.environment.dispose();
      scene.environment = null;
    }
    if (scene.background && scene.background.isTexture && !disposedSet.has(scene.background)) {
      disposedSet.add(scene.background);
      scene.background.dispose();
      scene.background = null;
    }
    disposeObject(scene, disposedSet);
  }
  if (renderer) {
    const dom = renderer.domElement;
    renderer.dispose();
    if (typeof renderer.forceContextLoss === "function") {
      try { renderer.forceContextLoss(); } catch (_) {}
    }
    if (dom && dom.parentNode) dom.parentNode.removeChild(dom);
  }
}

/* Môi trường phản quang phòng đọc PMREM 6 tấm — tôn góc bo thiếc đen nhám, men sơn nắp & chrome gương */
export function createReadingRoomEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x111011);

  const panels = [
    // Softbox chính diện dịu phía trước-trên: chiếu thẳng vào mặt chốt chrome gương, 2 đinh tán vòm & thành đen phía trước!
    { pos: [0.3, 1.6, 7.8], rot: [0, Math.PI, 0], size: [11.5, 6.2], color: 0xfff8f0, intensity: 2.10 },
    // Softbox trần phía trước-trên: tạo ánh bóng men mịn trên nắp Hoa Hạnh Nhân
    { pos: [0.5, 6.4, 3.8], rot: [Math.PI * 0.38, 0, 0], size: [10.0, 5.8], color: 0xfff5e6, intensity: 2.45 },
    // Dải softbox đứng bên phải-trước: tạo dải bóng dọc mềm đặc trưng trên góc bo thiếc đen mặt phải
    { pos: [6.0, 1.5, 4.4], rot: [0, -Math.PI * 0.30, 0], size: [3.8, 7.8], color: 0xfffaf4, intensity: 2.60 },
    // Dải hắt mát bên trái-trước: tách khối mép trái rương đen và tôn sắc hồng phấn ổ khóa
    { pos: [-6.4, 2.0, 4.0], rot: [0, Math.PI * 0.34, 0], size: [5.0, 6.8], color: 0xeaf4fa, intensity: 2.15 },
    // Viền rim sau-phải & sau-trái: tách sắc nét đường viền rương đen khỏi nền phòng đọc tối
    { pos: [5.8, 3.8, -4.5], rot: [0, -Math.PI * 0.68, 0], size: [6.5, 5.2], color: 0xc8eaf4, intensity: 1.95 },
    { pos: [-5.6, 3.6, -4.2], rot: [0, Math.PI * 0.68, 0], size: [6.5, 5.2], color: 0xdcf2f8, intensity: 1.85 },
    // Hắt sàn gỗ sồi ấm nhẹ dưới đáy: tạo ánh phản chiếu ấm tinh tế dưới gờ rương đen & đáy ổ khóa
    { pos: [0, -4.8, 1.8], rot: [-Math.PI * 0.5, 0, 0], size: [12, 10], color: 0x94704a, intensity: 1.35 },
  ];

  const tempGeos = [];
  const tempMats = [];
  for (const p of panels) {
    const g = new THREE.PlaneGeometry(p.size[0], p.size[1]);
    const c = new THREE.Color(p.color).multiplyScalar(p.intensity);
    const m = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    mesh.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
    envScene.add(mesh);
    tempGeos.push(g);
    tempMats.push(m);
  }

  const rt = pmrem.fromScene(envScene, 0.04);
  tempGeos.forEach((g) => g.dispose());
  tempMats.forEach((m) => m.dispose());
  pmrem.dispose();

  return rt;
}
