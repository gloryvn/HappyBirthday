/* ==========================================================================
   GIẢI 3D — Sân khấu Cao trào WebGL / Three.js Điện Ảnh One-Take (finaleStage.js)
   Kịch bản 7 hồi liền mạch từ 1 nguồn đồng hồ duy nhất (t tính bằng giây, tổng ~23.0s):
     Hồi 0   (0.00s – 5.20s): Bàn giao 1:1 sách bìa cứng 3D đóng (Bìa Sau) -> Nâng không trọng lực
                              -> Camera bay 2 vòng đầy đủ (900°) khoe gáy nhũ vàng & xấp giấy
                              -> Hãm tốc đáp chính diện Bìa Trước "Giải" & bừng sáng viền vàng
     Hồi I   (5.20s – 8.05s): Bìa Trước tan chảy mượt như lụa (v(0)=0) thành 13.5k hạt chấm mịn
     Hồi II  (7.15s – 10.15s): Hai dải lụa hạt hội tụ ghép thành chiếc rương Hoa Hạnh Nhân 3D
     Hồi III (9.75s – 12.58s): Luồng chấm hồng-lam ghép thành ổ khóa hồng "tree" trên khoen dọc chrome
     Hồi IV  (12.60s – 20.40s): Xoay số hồi hộp 3·3·3 (suýt lố 3.42) -> bấm cò xanh -> 0.16s im bặt
                                -> bật gập cổng xanh carabiner -36.7° -> tháo đặt bàn & lật chốt mây
     Hồi V   (20.40s – 23.00s): Hé sáng khe nắp 0.78s (~8.5°), rồi bung nắp Hoa Hạnh Nhân 45° + cánh hoa 3D
     Hồi VI  (23.00s+): Epilogue cân đối cùng thẻ lưu chiểu + thị sai chuột nhẹ (tắt hoàn toàn morphPoints)
   ========================================================================== */
import * as THREE from "three";
import {
  clamp,
  lerp,
  smoothstep,
  easeOutCubic,
  easeInOutCubic,
  easeInOutSine,
  easeOutBack,
  damp,
  evalQuadBezier3,
  createRng,
  supportsWebGL,
  getQualityProfile,
  createAdaptiveDprGuard,
  createReadingRoomEnvMap,
  teardownRenderer,
} from "./utils.js";
import {
  buildClosedBookTextures,
  buildAlmondLidTexture,
  buildLidSkirtTexture,
  buildLidBumpTexture,
  buildAntiqueTinTextures,
  buildPadlockFaceTexture,
  buildDialWheelTexture,
  buildFloorShadowTexture,
} from "./textures.js?v=20261128e";
import {
  CHEST_DIMS,
  createClosedBook3D,
  createChestAssembly,
  createPadlockAssembly,
  createInstancedAlmondPetals,
  buildFinaleParticleSystems,
} from "./models.js?v=20261128h";
import {
  createMorphParticleMaterial,
  createAmbientDustMaterial,
  createSparkParticleMaterial,
} from "./shaders.js?v=20261128h";

function esc(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

const preloadedImages = { top: null, skirt: null, bump: null, coverFront: null, coverBack: null };

export function setPreloadedImages(imgs = {}) {
  if (imgs.top) preloadedImages.top = imgs.top;
  if (imgs.skirt) preloadedImages.skirt = imgs.skirt;
  if (imgs.bump) preloadedImages.bump = imgs.bump;
  if (imgs.coverFront) preloadedImages.coverFront = imgs.coverFront;
  if (imgs.coverBack) preloadedImages.coverBack = imgs.coverBack;
}

export function isSupported() {
  return supportsWebGL();
}

/* ==========================================================================
   Tiền dựng & tiền biên dịch WebGL theo từng khung rảnh (Time-Sliced Standby)
   Chạy âm thầm khi người dùng đang đọc Trang 20–21 -> khi bấm nút / kéo gập
   trang cuối, toàn bộ GPU context, PMREM, 13.5k hạt & PSO đã sẵn sàng (<1.5ms!),
   xóa sổ 100% khựng giật ngay khoảnh khắc đóng sách & bước vào cắt cảnh!
   ========================================================================== */
let standbyState = null; // { ready, disposed, bundle, promise }

const nextAnimFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

function buildCoreSceneParts(W, H, CFG) {
  const profile = getQualityProfile(W);
  const dpr = Math.min(window.devicePixelRatio || 1, profile.dprCap);

  const renderer = new THREE.WebGLRenderer({
    antialias: profile.antialias,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.domElement.className = "finale-webgl-canvas";

  const scene = new THREE.Scene();
  const envRT = createReadingRoomEnvMap(renderer);
  scene.environment = envRT.texture;

  const FOV = 36;
  const camera = new THREE.PerspectiveCamera(FOV, Math.max(0.2, W / Math.max(1, H)), 0.1, 60);

  const hemiLight = new THREE.HemisphereLight(0xfff6ea, 0x342a22, 0.90);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1de, 2.55);
  keyLight.position.set(3.2, 5.6, 5.2);
  scene.add(keyLight);

  const posFrontFill = new THREE.Vector3(-2.1, 0.85, 5.0);
  const dynamicLight = new THREE.PointLight(0xf6f6fc, 2.15, 17, 1.40);
  dynamicLight.position.copy(posFrontFill);
  scene.add(dynamicLight);

  return { W, H, profile, dpr, FOV, renderer, scene, envRT, camera, hemiLight, keyLight, dynamicLight };
}

function buildStageTexturesA(CFG) {
  return {
    closedBook: buildClosedBookTextures(preloadedImages.coverFront, preloadedImages.coverBack, CFG),
    almondLid: buildAlmondLidTexture(preloadedImages.top),
    lidSkirt: buildLidSkirtTexture(preloadedImages.skirt),
    lidBump: buildLidBumpTexture(preloadedImages.bump),
  };
}

function buildStageTexturesB(textures) {
  textures.tin = buildAntiqueTinTextures();
  textures.padlockFace = buildPadlockFaceTexture();
  textures.dialWheel = buildDialWheelTexture();
  textures.floorShadow = buildFloorShadowTexture();
  return textures;
}

function buildStageAssemblies(core, textures) {
  const { scene, profile } = core;
  const chest = createChestAssembly(textures);
  const padlock = createPadlockAssembly(textures);
  chest.root.add(padlock.pendulumPivot);
  chest.root.add(padlock.tableShadowMesh);
  scene.add(chest.root);
  for (let i = 0; i < 3; i++) padlock.setDigit(i, 0);

  const petalRng = createRng(991215);
  const petals = createInstancedAlmondPetals(profile.petalCount, petalRng);
  chest.root.add(petals.mesh);

  const bookW = 2.32;
  const bookH = bookW * 1.418;
  const bookT = 0.28;
  const BOOK_HERO_Y = 0.14;
  const BOOK_HERO_RX = -0.04;

  const closedBook = createClosedBook3D(textures.closedBook, bookW, bookH, bookT);
  closedBook.group.position.set(0, BOOK_HERO_Y, 0);
  closedBook.group.rotation.set(BOOK_HERO_RX, 0, 0);
  closedBook.group.updateMatrixWorld(true);
  const bookDissolveMatrix = closedBook.group.matrixWorld.clone();

  closedBook.group.position.set(0, 0, 0);
  closedBook.group.rotation.set(0, 0, 0);
  closedBook.group.updateMatrixWorld(true);
  scene.add(closedBook.group);

  return { chest, padlock, petals, closedBook, bookW, bookH, bookT, BOOK_HERO_Y, BOOK_HERO_RX, bookDissolveMatrix };
}

function buildStageParticles(core, textures, asm) {
  const { profile, dpr } = core;
  const { chest, padlock, bookW, bookH, bookT, bookDissolveMatrix } = asm;

  const { morphGeo, sparkGeo, ambientGeo } = buildFinaleParticleSystems({
    morphCount: profile.morphCount,
    sparkCount: profile.sparkCount,
    ambientCount: profile.ambientCount,
    bookMatrixWorld: bookDissolveMatrix,
    bookW,
    bookH,
    bookT,
    bookTextures: textures.closedBook,
    chest,
    padlock,
    seed: 20261215,
  });

  const morphMat = createMorphParticleMaterial({ pixelRatio: dpr, pointScale: profile.pointScale });
  const morphPoints = new THREE.Points(morphGeo, morphMat);
  morphPoints.frustumCulled = false;
  morphPoints.renderOrder = 3;
  chest.root.add(morphPoints);

  const ambientMat = createAmbientDustMaterial({ pixelRatio: dpr, pointScale: profile.pointScale });
  const ambientPoints = new THREE.Points(ambientGeo, ambientMat);
  ambientPoints.frustumCulled = false;
  ambientPoints.renderOrder = 4;
  chest.root.add(ambientPoints);

  const sparkMat = createSparkParticleMaterial({ pixelRatio: dpr, pointScale: profile.pointScale });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  sparkPoints.renderOrder = 4;
  chest.root.add(sparkPoints);

  return { morphGeo, morphMat, morphPoints, ambientGeo, ambientMat, ambientPoints, sparkGeo, sparkMat, sparkPoints };
}

function warmupAndResetBundle(core, asm, pts) {
  const { renderer, scene, camera } = core;
  const { closedBook, chest, padlock, petals } = asm;
  const { ambientMat, morphPoints, sparkPoints } = pts;

  camera.position.set(0, 0, -9.5);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);

  // Tiền biên dịch shader + vẽ ấm 1 khung hình GPU PSO -> xóa sổ 100% khựng khi mở cắt cảnh & hóa rắn rương!
  closedBook.setDissolve(0.5, 0.5, 0.5, 1.0);
  chest.setSolidOpacity(0.5);
  padlock.setSolidOpacity(0.5);
  chest.innerGlowMat.uniforms.u_intensity.value = 0.5;
  chest.plumeMat.uniforms.u_intensity.value = 0.5;
  petals.update(0.5, 0.5);
  padlock.pressCueMesh.visible = true;
  padlock.pressCueMat.opacity = 0.5;
  padlock.alignGlintMesh.visible = true;
  padlock.alignGlintMat.opacity = 0.5;
  padlock.tableShadowMesh.visible = true;
  padlock.tableShadowMat.opacity = 0.5;
  ambientMat.uniforms.u_opacity.value = 0.5;
  morphPoints.visible = true;
  sparkPoints.visible = true;

  renderer.compile(scene, camera);
  renderer.render(scene, camera);

  // Trả sạch về trạng thái Frame 0 (Bìa Sau nguyên bản sRGB 1:1 DOM)
  closedBook.setDissolve(0, 0, 0, 0);
  chest.setSolidOpacity(0);
  padlock.setSolidOpacity(0);
  chest.innerGlowMat.uniforms.u_intensity.value = 0;
  chest.plumeMat.uniforms.u_intensity.value = 0;
  petals.update(0, 0);
  padlock.pressCueMesh.visible = false;
  padlock.pressCueMat.opacity = 0;
  padlock.alignGlintMesh.visible = false;
  padlock.alignGlintMat.opacity = 0;
  padlock.tableShadowMesh.visible = false;
  padlock.tableShadowMat.opacity = 0;
  ambientMat.uniforms.u_opacity.value = 0;
  renderer.render(scene, camera);
}

function disposeBundleResources(bundle) {
  if (!bundle) return;
  const { core, textures, pts } = bundle;
  const extras = [];
  if (core?.envRT) extras.push(core.envRT);
  if (textures) {
    if (textures.closedBook) {
      extras.push(
        textures.closedBook.front?.texture,
        textures.closedBook.back?.texture,
        textures.closedBook.spine?.texture,
        textures.closedBook.pageFore?.texture,
        textures.closedBook.pageTop?.texture,
        textures.closedBook.cloth?.texture
      );
    }
    extras.push(
      textures.almondLid?.texture,
      textures.lidSkirt?.texture,
      textures.lidBump,
      textures.tin?.map,
      textures.tin?.roughnessMap,
      textures.padlockFace?.texture,
      textures.dialWheel?.texture,
      textures.floorShadow
    );
  }
  if (pts) {
    extras.push(pts.morphGeo, pts.morphMat, pts.ambientGeo, pts.ambientMat, pts.sparkGeo, pts.sparkMat);
  }
  if (core?.renderer) {
    teardownRenderer(core.renderer, core.scene, extras.filter(Boolean));
  }
}

export function isStandbyReady() {
  return Boolean(standbyState && standbyState.ready && !standbyState.disposed && standbyState.bundle);
}

export function disposeStandby() {
  if (!standbyState) return;
  standbyState.disposed = true;
  if (standbyState.bundle) {
    disposeBundleResources(standbyState.bundle);
    standbyState.bundle = null;
  }
  standbyState = null;
}

export function prepareStandby({ width, height } = {}) {
  if (!supportsWebGL()) return Promise.resolve(false);
  if (standbyState && !standbyState.disposed) return standbyState.promise;

  const CFG = window.GIAI_CONFIG || {};
  const st = { ready: false, disposed: false, bundle: null, promise: null };
  standbyState = st;

  st.promise = (async () => {
    try {
      const W = Math.max(1, width || window.innerWidth);
      const H = Math.max(1, height || window.innerHeight);

      // Chia 6 nhịp nhẹ qua rAF để trang đọc 20–21 luôn mượt 60fps tuyệt đối trong lúc chuẩn bị ngầm
      await nextAnimFrame();
      if (st.disposed) return false;
      const core = buildCoreSceneParts(W, H, CFG);
      st.bundle = { core, textures: null, asm: null, pts: null };

      await nextAnimFrame();
      if (st.disposed) { disposeBundleResources(st.bundle); st.bundle = null; return false; }
      const textures = buildStageTexturesA(CFG);
      st.bundle.textures = textures;

      await nextAnimFrame();
      if (st.disposed) { disposeBundleResources(st.bundle); st.bundle = null; return false; }
      buildStageTexturesB(textures);

      await nextAnimFrame();
      if (st.disposed) { disposeBundleResources(st.bundle); st.bundle = null; return false; }
      const asm = buildStageAssemblies(core, textures);
      st.bundle.asm = asm;

      await nextAnimFrame();
      if (st.disposed) { disposeBundleResources(st.bundle); st.bundle = null; return false; }
      const pts = buildStageParticles(core, textures, asm);
      st.bundle.pts = pts;

      await nextAnimFrame();
      if (st.disposed) { disposeBundleResources(st.bundle); st.bundle = null; return false; }
      warmupAndResetBundle(core, asm, pts);

      st.ready = true;
      return true;
    } catch (err) {
      console.warn("[Giải 3D Standby]", err);
      if (st.bundle) {
        disposeBundleResources(st.bundle);
        st.bundle = null;
      }
      st.disposed = true;
      if (standbyState === st) standbyState = null;
      return false;
    }
  })();

  return st.promise;
}

export function mount(root, {
  code,
  getBookRect,
  onWebGLTakeover,
  onBookDissolve,
  onPrepareReplay,
  onReplay,
  onAdmire,
  onReadyController,
  awaitHandover = false,
  setSkip,
  initialSeekSec = null,
}) {
  const CFG = window.GIAI_CONFIG || {};
  const SFX = window.GiaiSound || {};
  const f = CFG.finale || {
    eyebrow: "Hành trình Giải · Trọn vẹn",
    title: "Chúc mừng!",
    message: "Bạn đã hoàn thành xong toàn bộ chặng hành trình để tìm ra món quà bí mật.",
    codeLabel: "Con số cuối cùng để mở khóa chiếc rương",
    quote: "“Một hành trình, một phần quà nho nhỏ. Tôi mong một ngày nào đó bạn sẽ một lần nữa đọc lại những dòng này”",
  };
  const targetDigits = String(code || "333")
    .replace(/\D/g, "")
    .padEnd(3, "3")
    .slice(0, 3)
    .split("")
    .map(Number);

  /* ========================================================================
     1. Khung DOM tinh gọn: Nền phòng trưng bày + Canvas WebGL toàn màn hình + Epilogue
     ======================================================================== */
  root.innerHTML = `
    <div class="scene-view finale-scene finale-scene--webgl" id="finale-scene">
      <div class="finale-backdrop" id="finale-backdrop" aria-hidden="true"></div>
      <div class="finale-letterbox finale-letterbox--top" aria-hidden="true"></div>
      <div class="finale-letterbox finale-letterbox--bottom" aria-hidden="true"></div>

      <div class="finale-webgl-host" id="finale-webgl-host" aria-label="Hoạt cảnh 3D quyển sách tan thành hạt ghép thành chiếc rương Hoa Hạnh Nhân và ổ khóa ${esc(targetDigits.join(""))}"></div>

      <div class="finale-scroll" id="finale-scroll">
        <div class="finale-stage-spacer" id="finale-stage-spacer" aria-hidden="true"></div>

        <div class="finale-card" id="finale-card">
          <div class="finale-card__inner">
            <p class="finale-eyebrow">${esc(f.eyebrow)}</p>
            <h2 class="finale-title">${esc(f.title)}</h2>
            <p class="finale-msg">${esc(f.message)}</p>

            <div class="chest-lock" aria-label="${esc(f.codeLabel)}: ${esc(targetDigits.join(""))}">
              <p class="chest-lock__label">${esc(f.codeLabel)}</p>
              <div class="chest-dials">
                ${targetDigits.map((d, i) => `<span class="chest-dial is-locked" data-i="${i}">${d}</span>`).join("")}
              </div>
            </div>

            <p class="finale-quote">${esc(f.quote)}</p>

            <div class="scene-footer scene-footer--finale">
              <button class="pill-btn" id="finale-replay-climax" type="button">Xem lại màn mở rương</button>
              <button class="pill-btn" id="finale-admire" type="button">Ngắm bìa sau</button>
              <button class="btn-gold btn-gold--sm" id="finale-replay" type="button">
                <span>Đọc lại từ đầu</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <p class="finale-caption" id="finale-caption" aria-live="polite"></p>

      <div class="finale-admire-bar">
        <button class="pill-btn" id="finale-back-card" type="button">Hiện lại chiếc rương</button>
      </div>
    </div>
  `;

  const sceneEl = root.querySelector("#finale-scene");
  const backdropEl = root.querySelector("#finale-backdrop");
  const webglHost = root.querySelector("#finale-webgl-host");
  const scrollEl = root.querySelector("#finale-scroll");
  const spacerEl = root.querySelector("#finale-stage-spacer");
  const cardEl = root.querySelector("#finale-card");
  const captionEl = root.querySelector("#finale-caption");

  /* ========================================================================
     2 & 3. Nhận ngay gói WebGL đã tiền dựng sẵn (<1ms!) hoặc dựng đồng bộ (nhánh debug ?t=N)
     ======================================================================== */
  let W = sceneEl.clientWidth || window.innerWidth;
  let H = sceneEl.clientHeight || window.innerHeight;
  const T0 = 5.20; // Mốc bắt đầu Hồi I (sau khi bay 2 vòng quanh sách đáp chính diện Bìa Trước)
  const END_THETA = 6.0 * Math.PI - 0.085; // Bắt đầu từ π (Bìa Sau) -> quay 2.5 vòng (900°) đáp chính diện Bìa Trước!

  let bundle = null;
  if (standbyState && standbyState.ready && !standbyState.disposed && standbyState.bundle) {
    bundle = standbyState.bundle;
    standbyState = null;
  } else {
    disposeStandby();
    const core = buildCoreSceneParts(W, H, CFG);
    const textures = buildStageTexturesB(buildStageTexturesA(CFG));
    const asm = buildStageAssemblies(core, textures);
    const pts = buildStageParticles(core, textures, asm);
    warmupAndResetBundle(core, asm, pts);
    bundle = { core, textures, asm, pts };
  }

  const { core, textures, asm, pts } = bundle;
  const { profile, FOV, renderer, scene, envRT, camera, hemiLight, keyLight, dynamicLight } = core;
  let dpr = core.dpr;

  // Đồng bộ kích thước nếu cửa sổ có đổi cỡ kể từ lúc tiền dựng ngầm
  if (W !== core.W || H !== core.H) {
    dpr = Math.min(window.devicePixelRatio || 1, profile.dprCap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    camera.aspect = Math.max(0.2, W / Math.max(1, H));
    camera.updateProjectionMatrix();
    pts.morphMat.uniforms.u_pixelRatio.value = dpr;
    pts.ambientMat.uniforms.u_pixelRatio.value = dpr;
    pts.sparkMat.uniforms.u_pixelRatio.value = dpr;
  }
  webglHost.appendChild(renderer.domElement);

  const portraitScale = () => clamp(0.95 / Math.min(camera.aspect, 0.95), 1.0, 2.08);

  // Đèn điểm động: fill studio (I–III) -> spotlight tập trung ổ khóa (IV hồi hộp) -> đèn kho báu vàng (V–VI)
  const colFrontFill = new THREE.Color(0xf6f6fc);
  const colSuspenseSpot = new THREE.Color(0xfff1dc);
  const colTreasure = new THREE.Color(0xffd27a);
  const posFrontFill = new THREE.Vector3(-2.1, 0.85, 5.0);
  const posSuspenseSpot = new THREE.Vector3(-0.85, 0.18, 3.05);
  const posTreasure = new THREE.Vector3(0, 0.62, 0.15);
  const colLightScratch = new THREE.Color();
  const posLightScratch = new THREE.Vector3();

  const { chest, padlock, petals, closedBook, bookW, bookH, bookT, BOOK_HERO_Y, BOOK_HERO_RX } = asm;
  const { morphGeo, morphMat, morphPoints, ambientGeo, ambientMat, sparkGeo, sparkMat } = pts;

  const dialState = targetDigits.map((target, idx) => ({
    startPos: 0,
    pos: 0,
    lastInt: 0,
    locked: false,
    flash: 0,
    targetPos: 20 + target + idx * 10,
  }));
  for (let i = 0; i < 3; i++) padlock.setDigit(i, 0);

  const tanHalf0 = Math.tan((FOV * Math.PI) / 360);
  let camR0 = clamp(
    Math.max(bookH / (0.56 * 2 * tanHalf0), bookW / (0.72 * 2 * tanHalf0 * Math.max(0.32, camera.aspect))),
    8.2,
    13.8
  );
  let bookX0 = 0;
  let bookY0 = 0;

  function applyHandoverRect(rect) {
    if (!rect || rect.width <= 40 || rect.height <= 40) return;
    const needVisH = bookH * (H / rect.height);
    camR0 = clamp(needVisH / (2 * tanHalf0) + bookT * 0.5, 6.4, 15.5);
    const visHAtBack = 2 * (camR0 - bookT * 0.5) * tanHalf0;
    const visWAtBack = visHAtBack * camera.aspect;
    const ndcX = ((rect.left + rect.width * 0.5) / W) * 2 - 1;
    const ndcY = -(((rect.top + rect.height * 0.5) / H) * 2 - 1);
    bookX0 = clamp(-ndcX * visWAtBack * 0.5, -2.2, 2.2);
    bookY0 = clamp(ndcY * visHAtBack * 0.5, -1.8, 1.8);
  }

  applyHandoverRect(typeof getBookRect === "function" ? getBookRect() : null);
  camera.position.set(0, 0, -camR0);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  closedBook.group.position.set(bookX0, bookY0, 0);
  closedBook.group.rotation.set(0, 0, 0);
  closedBook.group.updateMatrixWorld(true);

  /* ========================================================================
     4. Quỹ đạo Camera 3D Không Cấp Phát Bộ Nhớ (0 GC) & Cache DOM Rect (0 Reflow)
     ======================================================================== */
  const vP0 = new THREE.Vector3();
  const vP1 = new THREE.Vector3();
  const vP2 = new THREE.Vector3();
  const lockP0 = new THREE.Vector3();
  const lockP1 = new THREE.Vector3();
  const lockP2 = new THREE.Vector3();
  const lockPosOut = new THREE.Vector3();
  const desiredPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();
  const curLook = new THREE.Vector3(0, 0, 0);

  let cachedSpacerRect = null;
  function refreshSpacerRect() {
    cachedSpacerRect = spacerEl ? spacerEl.getBoundingClientRect() : null;
  }
  refreshSpacerRect();

  function computeEpilogueCameraZ() {
    const tanHalf = Math.tan((FOV * Math.PI) / 360);
    const r = cachedSpacerRect;
    const sw = r && r.width > 60 ? r.width : (W >= 960 ? Math.min(W * 0.47, 560) : Math.min(W * 0.94, 420));
    const sh = r && r.height > 60 ? r.height : (W >= 960 ? Math.min(H * 0.68, 500) : clamp(H * 0.36, 220, 308));
    const isPortrait = W < 960;
    const chestFitW = isPortrait ? 4.82 : 4.28;
    const chestFitH = isPortrait ? 3.50 : 3.12;
    const needVisHByH = (chestFitH / (isPortrait ? 0.76 : 0.80)) * (H / Math.max(180, sh));
    const needVisWByW = (chestFitW / (isPortrait ? 0.80 : 0.84)) * (W / Math.max(220, sw));
    const needVisHByW = needVisWByW / Math.max(0.25, camera.aspect);
    const frontDepthPad = 1.65;
    return clamp(Math.max(needVisHByH, needVisHByW) / (2 * tanHalf) + frontDepthPad, 10.6, 28.0);
  }

  // Đường cong Hermite liên tục quán tính: kế thừa ngay đà gập sách từ t=0 (m0=0.36) -> tăng tốc mượt -> hãm về 0°/s chính diện Bìa Trước!
  function orbitMomentumEase(u, m0 = 0.36) {
    const x = clamp(u, 0, 1);
    const x2 = x * x;
    const x3 = x2 * x;
    return m0 * (x3 - 2 * x2 + x) + (-2 * x3 + 3 * x2);
  }

  function evaluateCameraGoal(t, pz, outPos, outLook) {
    const tanHalf = Math.tan((FOV * Math.PI) / 360);
    const orbitFitR = clamp(
      Math.max(bookH / (0.58 * 2 * tanHalf), bookW / (0.74 * 2 * tanHalf * Math.max(0.32, camera.aspect))),
      8.4,
      14.2
    );
    const orbitBaseR = Math.max(camR0, orbitFitR);
    const heroR = orbitBaseR * 0.91;
    const heroY = 0.22;

    if (t < 4.65) {
      // Hồi 0A–0B: Nối TRỰC TIẾP đà gập đóng sách tại t=0 -> vừa nâng sách vừa bay liền 2 vòng đầy đủ (900°) đáp chính diện Bìa Trước!
      // 0 dừng nghỉ, 0 khựng giữa đóng sách và vòng bay!
      const u = clamp(t / 4.65, 0, 1);
      const liftU = easeOutCubic(clamp(t / 0.78, 0, 1));
      const theta = lerp(Math.PI, END_THETA, orbitMomentumEase(u, 0.36));
      const env = Math.sin(u * Math.PI);
      const baseR = lerp(camR0, orbitBaseR * 0.93, easeInOutSine(u));
      const r = baseR + orbitBaseR * (env * 0.14 - Math.sin(u * Math.PI * 2.0) * 0.04) * liftU;
      const elevY = lerp(0, heroY, easeInOutSine(u)) + (Math.sin(u * Math.PI * 2.0) * 1.12 * Math.pow(env, 0.55) + env * 0.24) * liftU;
      outPos.set(Math.sin(theta) * r, elevY, Math.cos(theta) * r);
      outLook.set(0, lerp(0, BOOK_HERO_Y, liftU), 0);
      return;
    }

    if (t < T0) {
      // Hồi 0C: Đáp uy nghi chính diện Bìa Trước "Giải" & siết nhẹ chuẩn bị khoảnh khắc hóa hạt
      const u = easeInOutSine(clamp((t - 4.65) / (T0 - 4.65), 0, 1));
      const r = orbitBaseR * lerp(0.93, 0.91, u);
      outPos.set(Math.sin(END_THETA) * r, heroY, Math.cos(END_THETA) * r);
      outLook.set(0, BOOK_HERO_Y, 0);
      return;
    }

    const ts = t - T0;
    const padlockZ = CHEST_DIMS.depth * 0.5 + 0.18;
    const macroDist = Math.max(2.90, 1.85 / (2 * tanHalf * Math.max(0.32, camera.aspect)));
    const macroZ = padlockZ + macroDist;
    const approachZ = padlockZ + macroDist * 1.24;
    const leftObliqueX = -0.31 * macroDist;
    const leftObliqueZ = padlockZ + macroDist * 0.96;
    const detachCamZ = padlockZ + macroDist * 1.56;

    if (ts < 2.25) {
      // Hồi I: Bìa Trước tan mượt thành 13.5k hạt, camera lùi nhẹ mở toàn cảnh dải lụa hạt
      const u = easeInOutSine(clamp(ts / 2.25, 0, 1));
      outPos.set(
        lerp(Math.sin(END_THETA) * heroR, -1.05, u),
        lerp(heroY, 1.35, u),
        lerp(Math.cos(END_THETA) * heroR, 9.35 * pz, u)
      );
      outLook.set(0, lerp(BOOK_HERO_Y, 0.05, u), 0);
    } else if (ts < 4.95) {
      // Hồi II: Lượn góc 3/4 khi đám mây chấm mịn hội tụ thành chiếc rương
      const u = easeInOutCubic(clamp((ts - 2.25) / 2.70, 0, 1));
      vP0.set(-1.05, 1.35, 9.35 * pz);
      vP1.set(-2.35, 2.30, 8.00 * pz);
      vP2.set(-1.68, 1.95, 7.35 * pz);
      evalQuadBezier3(vP0, vP1, vP2, u, outPos);
      outLook.set(0, lerp(0.05, -0.02, u), lerp(0, 0.16, u));
    } else if (ts < 7.45) {
      // Hồi III: Tiến êm gần lại khoen bạc nơi ổ khóa hồng đang ghép từ các chấm nhỏ
      const u = easeInOutCubic(clamp((ts - 4.95) / 2.50, 0, 1));
      vP0.set(-1.68, 1.95, 7.35 * pz);
      vP1.set(-0.52, 0.60, lerp(7.35 * pz, approachZ, 0.52));
      vP2.set(0.45, -0.26, approachZ);
      evalQuadBezier3(vP0, vP1, vP2, u, outPos);
      outLook.set(lerp(0, 0.04, u), lerp(-0.02, -0.36, u), lerp(0.16, padlockZ, u));
    } else if (ts < 11.55) {
      // Hồi IV — Nhịp A: Siết cận dần theo 3 bánh số (Bánh 1 -> Bánh 2 -> Bánh 3 lê chậm & suýt lố 3.42)
      const uIn = easeOutCubic(clamp((ts - 7.45) / 0.72, 0, 1));
      const dialTrack = clamp((ts - 7.60) / 3.45, 0, 1);
      const dollyTight = smoothPunch * 0.24;
      outPos.set(
        lerp(0.45, 0.52, uIn) + Math.sin(ts * 0.85) * 0.015,
        lerp(-0.26, -0.32, uIn) + Math.cos(ts * 0.7) * 0.012,
        lerp(approachZ, macroZ, uIn) - dollyTight
      );
      outLook.set(lerp(0.04, 0.15, dialTrack), -0.36, padlockZ);
    } else if (ts < 13.92) {
      // Hồi IV — Nhịp B, C & D-pop: Lướt góc chếch trái-trên soi nút xanh, tiến nén căng rồi bật cổng xanh
      const uSide = easeInOutCubic(clamp((ts - 11.55) / 0.62, 0, 1));
      const holdPush =
        easeInOutSine(clamp((ts - 12.48) / 0.80, 0, 1)) *
        (1 - easeOutCubic(clamp((ts - 13.44) / 0.34, 0, 1)));
      outPos.set(
        lerp(0.52, leftObliqueX, uSide),
        lerp(-0.32, 0.22, uSide) + shackleRecoil * 0.055,
        lerp(macroZ - smoothPunch * 0.24, leftObliqueZ, uSide) - holdPush * 0.16 - shackleRecoil * 0.10
      );
      outLook.set(
        lerp(0.15, -0.13, uSide),
        lerp(-0.36, -0.24, uSide),
        padlockZ
      );
    } else if (ts < 15.20) {
      // Hồi IV — Nhịp D-detach: Lùi trung cảnh thấy trọn ổ khóa tháo đặt xuống mặt bàn & chốt mây bật ngửa
      const uDet = easeInOutCubic(clamp((ts - 13.92) / 1.28, 0, 1));
      outPos.set(
        lerp(leftObliqueX, -0.35, uDet),
        lerp(0.22, 0.72, uDet),
        lerp(leftObliqueZ, detachCamZ, uDet)
      );
      outLook.set(
        lerp(-0.13, 0.22, uDet),
        lerp(-0.24, -0.18, uDet),
        lerp(padlockZ, padlockZ + 0.12, uDet)
      );
    } else if (ts < 17.80) {
      // Hồi V — Nhịp E: Giữ gần lúc khe nắp hé sáng 0.78s rồi rút crane pull-back khi nắp bung rộng 45°
      const uCrackDrift = easeInOutSine(clamp((ts - 15.20) / 0.78, 0, 1));
      const uPull = easeInOutCubic(clamp((ts - 15.92) / 1.88, 0, 1));
      const epZ = computeEpilogueCameraZ();
      const epX = W < 960 ? -0.95 : -1.55;
      const epY = W < 960 ? 2.55 : 2.35;
      vP0.set(-0.35, 0.72 + uCrackDrift * 0.16, detachCamZ - uCrackDrift * 0.26);
      vP1.set(-0.95, 1.82, lerp(detachCamZ, epZ, 0.55));
      vP2.set(epX, epY, epZ);
      evalQuadBezier3(vP0, vP1, vP2, uPull, outPos);
      outLook.set(
        lerp(0.22, 0.0, uPull),
        lerp(-0.18, 0.28, uPull),
        lerp(padlockZ + 0.12, 0.08, uPull)
      );
    } else {
      // Hồi VI (Epilogue): Tự cân khung theo cachedSpacerRect (0 reflow) + thị sai chuột mượt
      const epZ = computeEpilogueCameraZ();
      const epX = W < 960 ? -0.95 : -1.55;
      const epY = W < 960 ? 2.55 : 2.35;
      const parX = profile.isCompact ? 0 : ptrX * 0.36;
      const parY = profile.isCompact ? 0 : -ptrY * 0.22;
      outPos.set(epX + parX, epY + parY, epZ);
      outLook.set(0.0, 0.28, 0.08);
    }
  }

  let epilogueOffsetBlend = 0;

  function applyCameraViewOffset(blend) {
    if (blend <= 0.001) {
      if (camera.view && camera.view.enabled) {
        camera.clearViewOffset();
      }
      return;
    }
    const r = cachedSpacerRect;
    if (!r || r.width < 40 || r.height < 40) return;
    const cx = r.left + r.width * 0.5;
    const cy = r.top + r.height * 0.5;
    camera.setViewOffset(W, H, (W * 0.5 - cx) * blend, (H * 0.5 - cy) * blend, W, H);
  }

  /* ========================================================================
     5. Biến sự kiện, Con lắc vật lý, Adaptive DPR & Đồng bộ Âm thanh
     ======================================================================== */
  let destroyed = false;
  let pausedForAdmire = false;
  let isFrozenSeek = initialSeekSec !== null;
  let startTimeMs = performance.now();
  let lastTickMs = startTimeMs;

  let takeoverFired = false;
  let letterboxFired = false;
  let orbit1SoundFired = false;
  let orbit2SoundFired = false;
  let dissolveShimmerFired = false;
  let bookDissolvedFired = false;
  let chestRevealFired = false;
  let lockFormSoundFired = false;
  let lockSettleFired = false;
  let latchTouchFired = false;
  let latchPressFired = false;
  let suspenseHoldFired = false;
  let shacklePopFired = false;
  let lockPlaceFired = false;
  let haspFlipFired = false;
  let lidCrackFired = false;
  let chestBloomFired = false;
  let epilogueFired = false;
  let currentCaption = "";

  let pendAngle = 0;
  let pendVel = 0;
  let lockedCount = 0;
  let smoothPunch = 0;
  let shackleRecoil = 0;
  let impactShake = 0;
  let dial3Shake = 0;
  let lastCssSuspense = -1;

  let ptrTargetX = 0;
  let ptrTargetY = 0;
  let ptrX = 0;
  let ptrY = 0;

  function setSuspenseCss(val) {
    const v = clamp(val, 0, 1);
    if (Math.abs(v - lastCssSuspense) > 0.012) {
      lastCssSuspense = v;
      sceneEl.style.setProperty("--suspense", v.toFixed(3));
    }
  }

  const adaptiveDpr = createAdaptiveDprGuard(dpr, (nextDpr) => {
    if (destroyed) return;
    dpr = nextDpr;
    renderer.setPixelRatio(dpr);
    morphMat.uniforms.u_pixelRatio.value = dpr;
    ambientMat.uniforms.u_pixelRatio.value = dpr;
    sparkMat.uniforms.u_pixelRatio.value = dpr;
  });

  function setCaption(txt) {
    if (currentCaption === txt) return;
    currentCaption = txt;
    captionEl.textContent = txt;
    captionEl.classList.toggle("is-visible", Boolean(txt));
  }

  /* Nhịp A: Xoay 3 trụ bánh răng số tăng tiến bất đối xứng tạo hồi hộp tối đa:
     - Bánh 0 (7.50–8.45s): quay nhanh, chốt gọn dứt khoát tại 3
     - Bánh 1 (8.55–9.72s): khựng nhẹ ở số 2 rồi gạt mạnh sập chốt tại 3
     - Bánh 2 (9.82–11.52s): lê chậm từng nấc -> trượt lố sang 3.42 -> khựng 0.20s -> kéo ngược sập chốt mạnh vào 3! */
  function updateDials(t, dt, silent = false) {
    for (let idx = 0; idx < 3; idx++) {
      const d = dialState[idx];
      let nextPos = d.startPos;
      let speedNorm = 1.0;
      let shouldLock = false;

      if (idx === 0) {
        if (t < 7.50) {
          nextPos = d.startPos;
        } else if (t < 8.28) {
          const u = (t - 7.50) / 0.78;
          nextPos = lerp(d.startPos, d.targetPos + 0.12, easeOutCubic(u));
          speedNorm = 1.0 - u * 0.65;
        } else if (t < 8.45) {
          const su = (t - 8.28) / 0.17;
          nextPos = lerp(d.targetPos + 0.12, d.targetPos, easeOutBack(su));
          shouldLock = true;
        } else {
          nextPos = d.targetPos;
          shouldLock = true;
        }
      } else if (idx === 1) {
        if (t < 8.55) {
          nextPos = d.startPos;
        } else if (t < 9.24) {
          const u = (t - 8.55) / 0.69;
          nextPos = lerp(d.startPos, d.targetPos - 0.85, easeOutCubic(u));
          speedNorm = 1.0 - u * 0.72;
        } else if (t < 9.42) {
          // Khựng nhẹ ở số 2 như cảm nhận rãnh bi khóa
          const hu = (t - 9.24) / 0.18;
          nextPos = lerp(d.targetPos - 0.85, d.targetPos - 0.62, easeInOutSine(hu));
          speedNorm = 0.24;
        } else if (t < 9.56) {
          const pu = (t - 9.42) / 0.14;
          nextPos = lerp(d.targetPos - 0.62, d.targetPos + 0.13, easeInOutCubic(pu));
          speedNorm = 0.42;
        } else if (t < 9.72) {
          const su = (t - 9.56) / 0.16;
          nextPos = lerp(d.targetPos + 0.13, d.targetPos, easeOutBack(su));
          shouldLock = true;
        } else {
          nextPos = d.targetPos;
          shouldLock = true;
        }
      } else {
        if (t < 9.82) {
          nextPos = d.startPos;
        } else if (t < 10.64) {
          // Giảm tốc sâu bậc 4: các nấc cuối 0 ... 1 ... 2 lê chậm rõ từng nhịp
          const u = (t - 9.82) / 0.82;
          const easeQ = 1 - Math.pow(1 - u, 4);
          nextPos = lerp(d.startPos, d.targetPos - 0.45, easeQ);
          speedNorm = u > 0.52 ? 0.26 : 0.92;
        } else if (t < 10.84) {
          // Pha suýt lố (Near-Miss): trượt quá nửa nấc sang 3.42!
          const ou = (t - 10.64) / 0.20;
          nextPos = lerp(d.targetPos - 0.45, d.targetPos + 0.42, easeOutCubic(ou));
          speedNorm = 0.24;
        } else if (t < 11.04) {
          // Khựng 0.20s đầy căng thẳng ngay tại 3.42 (suýt lệch mã!)
          const wu = (t - 10.84) / 0.20;
          nextPos = lerp(d.targetPos + 0.42, d.targetPos + 0.44, easeInOutSine(wu));
          speedNorm = 0.12;
        } else if (t < 11.34) {
          // Kéo ngược đầy chủ ý trở lại đúng tâm số 3
          const ru = (t - 11.04) / 0.30;
          nextPos = lerp(d.targetPos + 0.44, d.targetPos - 0.08, easeInOutCubic(ru));
          speedNorm = 0.20;
        } else if (t < 11.52) {
          const su = (t - 11.34) / 0.18;
          nextPos = lerp(d.targetPos - 0.08, d.targetPos, easeOutBack(su));
          shouldLock = true;
        } else {
          nextPos = d.targetPos;
          shouldLock = true;
        }
      }

      d.pos = nextPos;
      padlock.setDigit(idx, d.pos);

      const curInt = Math.floor(d.pos + 0.02);
      if (curInt !== d.lastInt) {
        d.lastInt = curInt;
        if (!silent && !d.locked && t >= 7.50) {
          SFX.dialTick?.(speedNorm, idx);
        }
      }

      const lockTimes = [8.28, 9.56, 11.34];
      const lockTime = lockTimes[idx];
      if (shouldLock && !d.locked) {
        d.locked = true;
        lockedCount += 1;
        pendVel += idx === 0 ? 0.46 : idx === 1 ? -0.54 : 0.66;
        if (idx === 2) dial3Shake = 1.0;
        if (!silent) SFX.dialLock?.(idx);
      }

      // Chớp vàng đồng gọn sắc tính thuần theo thời gian t (không bao giờ làm lóa mờ số trắng 3·3·3)
      const flashAmt = t >= lockTime ? Math.exp(-(t - lockTime) * 6.0) : 0;
      padlock.dialMaterials[idx].emissiveIntensity = flashAmt * 0.34;
    }
  }

  /* Chuyển sang trạng thái Epilogue hoàn chỉnh (ổ khóa đã tháo đặt trên mặt bàn, chốt mây mở ngửa, nắp mở sáng) */
  function finishToEpilogue(playChord = true) {
    if (epilogueFired || destroyed) return;
    epilogueFired = true;
    setSkip?.(null);
    setCaption("");

    sceneEl.classList.add("is-letterboxed", "is-epilogue");
    if (backdropEl) backdropEl.style.opacity = "1";
    cardEl.classList.add("is-shown");
    refreshSpacerRect();
    requestAnimationFrame(() => {
      if (!destroyed) refreshSpacerRect();
    });

    if (!bookDissolvedFired) {
      bookDissolvedFired = true;
      onBookDissolve?.();
    }
    if (playChord) SFX.finaleChord?.();

    closedBook.group.visible = false;
    morphPoints.visible = false;
    chest.setSolidOpacity(1);
    padlock.setSolidOpacity(1);
    for (let i = 0; i < 3; i++) {
      dialState[i].locked = true;
      dialState[i].pos = dialState[i].targetPos;
      padlock.setDigit(i, dialState[i].targetPos);
      padlock.dialMaterials[i].emissiveIntensity = 0;
    }
    lockedCount = 3;

    padlock.latchMesh.position.x = padlock.latchRestX;
    padlock.skyBlueMat.emissiveIntensity = 0;
    padlock.pressCueMesh.visible = false;
    padlock.pressCueMat.opacity = 0;
    padlock.alignGlintMesh.visible = false;
    padlock.alignGlintMat.opacity = 0;

    padlock.blueGatePivot.rotation.z = -0.56;
    padlock.pendulumPivot.position.set(1.18, -0.09, CHEST_DIMS.depth * 0.5 + 0.44);
    padlock.pendulumPivot.rotation.set(-0.55, -0.28, 0.10);
    padlock.tableShadowMesh.visible = true;
    padlock.tableShadowMat.opacity = 0.72;

    chest.haspFlapPivot.rotation.x = -1.48;
    chest.lidPivot.rotation.x = -0.78;
    setSuspenseCss(0);
    if (Math.abs(camera.fov - FOV) > 0.01) {
      camera.fov = FOV;
      camera.updateProjectionMatrix();
    }
  }

  /* ========================================================================
     6. Hàm thuần cập nhật toàn cảnh tại thời điểm t (Realtime & Seek ?t=N)
     ======================================================================== */
  let lastEvalT = 0;

  function evaluateSceneAt(t, dt, { snapCamera = false, silent = false } = {}) {
    if (destroyed) return;
    lastEvalT = t;
    const ts = t - T0; // Thời gian tương đối từ mốc Hồi I (Bìa Trước bắt đầu tan hạt ở t = 5.20s)

    // 1. Nền phòng trưng bày tối sâu cực êm dần trong suốt 2 vòng bay -> 0 giật ánh sáng khi vào cắt cảnh!
    if (backdropEl) {
      const bgU = easeInOutSine(clamp((t - 0.15) / 3.15, 0, 1)) * 0.44
        + easeInOutSine(clamp((t - 4.55) / 3.05, 0, 1)) * 0.56;
      backdropEl.style.opacity = (epilogueFired ? 1 : bgU).toFixed(3);
    }

    if (t >= 0.02 && !letterboxFired) {
      letterboxFired = true;
      sceneEl.classList.add("is-letterboxed");
    }

    // Âm thanh bay 2 vòng quanh sách (nối liền nhịp gập sách) & rã hạt pha lê Rê trưởng
    if (t >= 0.06 && !orbit1SoundFired) {
      orbit1SoundFired = true;
      if (!silent) SFX.orbitWhoosh?.(0);
    }
    if (t >= 2.35 && !orbit2SoundFired) {
      orbit2SoundFired = true;
      if (!silent) SFX.orbitWhoosh?.(1);
    }
    if (t >= T0 - 0.04 && !dissolveShimmerFired) {
      dissolveShimmerFired = true;
      if (!silent) SFX.bookDissolveShimmer?.();
    }

    // 2. Hồi 0 (0.00s -> 5.20s) & Hồi I (5.20s -> 8.05s):
    //    Nâng sách không trọng lực song song ngay đầu vòng bay 1 -> dừng im tuyệt đối tại t=5.20s khớp 100% hạt!
    const dissolveP = easeInOutSine(clamp(ts / 2.85, 0, 1));
    const chargeGlow = t < T0 + 0.75
      ? easeInOutSine(clamp((t - 4.55) / 0.62, 0, 1)) * (1 - smoothstep(T0 + 0.05, T0 + 0.68, t))
      : 0;
    const studioMix = easeInOutSine(clamp(t / 1.15, 0, 1));

    if (dissolveP < 0.998) {
      if (t < T0) {
        const liftU = easeOutCubic(clamp(t / 0.78, 0, 1));
        const floatFade = Math.sin(clamp(t / 4.88, 0, 1) * Math.PI);
        closedBook.group.position.set(
          lerp(bookX0, 0, liftU),
          lerp(bookY0, BOOK_HERO_Y, liftU) + Math.sin(t * 2.05) * 0.030 * floatFade,
          0
        );
        closedBook.group.rotation.set(
          lerp(0, BOOK_HERO_RX, liftU) + Math.sin(t * 1.40) * 0.022 * floatFade,
          0,
          Math.cos(t * 1.15) * 0.020 * floatFade
        );
      } else {
        closedBook.group.position.set(0, BOOK_HERO_Y, 0);
        closedBook.group.rotation.set(BOOK_HERO_RX, 0, 0);
      }
    }
    closedBook.setDissolve(dissolveP, chargeGlow, t, studioMix);

    if (ts >= 2.85 && !bookDissolvedFired) {
      bookDissolvedFired = true;
      onBookDissolve?.();
    }

    // 3. Hồi II (7.15s -> 10.15s): Hai dải lụa hạt hội tụ ghép thành chiếc rương 3D
    const chestP = clamp((ts - 1.95) / 2.70, 0, 1);
    const chestSolid = easeInOutSine(clamp((ts - 4.10) / 0.85, 0, 1));

    if (ts >= 2.15 && !chestRevealFired) {
      chestRevealFired = true;
      if (!silent) SFX.chestReveal?.();
    }

    // 4. Hồi III (9.75s -> 12.58s): Luồng hạt hồng-lam ghép thành ổ khóa "tree" theo 3 nhịp
    const lockP = clamp((ts - 4.55) / 2.50, 0, 1);
    const lockSolid = easeInOutSine(clamp((ts - 6.65) / 0.73, 0, 1));

    if (ts >= 4.65 && !lockFormSoundFired) {
      lockFormSoundFired = true;
      if (!silent) SFX.stepChime?.(1);
    }
    if (ts >= 6.80 && !lockSettleFired) {
      lockSettleFired = true;
      pendVel += 0.58;
      if (!silent) SFX.stepChime?.(2);
    }

    chest.setSolidOpacity(chestSolid);
    padlock.setSolidOpacity(lockSolid);

    // Tắt hẳn draw call của 13.5k hạt morph ngay khi cả rương & ổ khóa đã hóa rắn hoàn toàn!
    morphPoints.visible = !(chestSolid >= 0.995 && lockSolid >= 0.995);

    // 5. Hồi IV (12.60s -> 20.40s): Chuỗi Xoay Số & Mở Khóa Hồi Hộp Điện Ảnh
    updateDials(ts, dt, silent);

    // Đường cong độ căng hồi hộp (tăng từ bánh 2 -> đỉnh điểm lúc giữ nén nút xanh -> xả sạch lúc bật khóa)
    const suspenseRise = smoothstep(8.60, 11.55, ts) * 0.56 + smoothstep(12.00, 13.28, ts) * 0.44;
    const suspenseDrop = smoothstep(13.44, 13.80, ts);
    const lockSuspense = clamp(suspenseRise * (1 - suspenseDrop), 0, 1);
    const crackMiniTension = Math.sin(clamp((ts - 15.20) / 0.80, 0, 1) * Math.PI) * 0.32;
    const totalSuspense = epilogueFired ? 0 : clamp(lockSuspense + crackMiniTension, 0, 1);
    setSuspenseCss(totalSuspense);

    // Nhịp B: Khoảng lặng căn hàng & vệt sáng vàng mảnh quét chậm ngang 3·3·3
    const glintU = clamp((ts - 11.48) / 0.64, 0, 1);
    const glintShow = glintU > 0.005 && glintU < 0.995 && lockSolid > 0.8;
    padlock.alignGlintMesh.visible = glintShow;
    if (glintShow) {
      const glintEnv = Math.sin(glintU * Math.PI);
      padlock.alignGlintMat.opacity = glintEnv * 0.56;
      padlock.alignGlintMesh.scale.set(0.32 + glintU * 0.82, 0.55 + glintEnv * 0.35, 1);
    }

    // Nhịp C: Bấm cò xanh 2 nấc sâu vào hõm chữ C (giữ bấm khi luồn tháo khỏi khoen đứng rồi thả nhẹ khi đặt lên bàn!)
    const halfPress = easeInOutSine(clamp((ts - 12.18) / 0.24, 0, 1)) * 0.30;
    const fullPress = easeInOutCubic(clamp((ts - 12.48) / 0.26, 0, 1)) * 0.70;
    const pressOut = easeOutCubic(clamp((ts - 14.32) / 0.36, 0, 1));
    const pressAmt = clamp(halfPress + fullPress - pressOut, 0, 1);

    if (ts >= 12.22 && !latchTouchFired) {
      latchTouchFired = true;
      pendVel += 0.26;
      if (!silent) SFX.latchTouch?.();
    }
    if (ts >= 12.52 && !latchPressFired) {
      latchPressFired = true;
      pendVel += 0.72;
      if (!silent) SFX.latchPress?.();
    }
    if (ts >= 12.58 && !suspenseHoldFired) {
      suspenseHoldFired = true;
      if (!silent) SFX.suspenseHold?.();
    }

    // Rung vi mô lò xo nén căng, rồi ĐỨNG BẶT trong 0.16s im lặng trước cú bật cổng xanh!
    const tremorEnv = snapCamera
      ? 0
      : smoothstep(12.70, 12.88, ts) * (1 - smoothstep(13.23, 13.28, ts));
    const microTremor = Math.sin(ts * 236.0) * 0.0036 * tremorEnv;

    padlock.latchMesh.position.x = padlock.latchRestX + pressAmt * 0.072 + microTremor;
    padlock.skyBlueMat.emissiveIntensity = pressAmt * 0.38 + tremorEnv * 0.16;

    const cueU = clamp((ts - 12.12) / 1.16, 0, 1);
    const cueShow = cueU > 0.005 && cueU < 0.995;
    padlock.pressCueMesh.visible = cueShow;
    if (cueShow) {
      const cuePulse = 0.82 + 0.18 * Math.sin(ts * 14.0);
      padlock.pressCueMat.opacity = Math.sin(cueU * Math.PI) * 0.86 * cuePulse;
      padlock.pressCueMesh.scale.setScalar(lerp(1.48, 0.76, easeOutCubic(cueU)));
      padlock.pressCueMesh.position.x = padlock.latchMesh.position.x - 0.115;
    }

    // Nhịp D: BẬT CỔNG CHỐT XANH GẬP VÀO TRONG KIỂU CARABINER (-36.7° y hệt ảnh 2!)
    if (ts >= 13.44 && !shacklePopFired) {
      shacklePopFired = true;
      shackleRecoil = 1.0;
      impactShake = 1.0;
      pendVel -= 1.24;
      if (!silent) SFX.shackleSpringPop?.();
    }
    const preGateFlex = (halfPress * 0.10 + fullPress * 0.11) + microTremor * 3.8;
    const gateSnapOpen = easeOutBack(clamp((ts - 13.44) / 0.30, 0, 1));
    const gateTableRelax = easeInOutSine(clamp((ts - 14.45) / 0.45, 0, 1)) * 0.08;
    const gateAngle = -clamp(preGateFlex * (1 - gateSnapOpen) + gateSnapOpen * 0.64 - gateTableRelax, 0, 0.70);
    padlock.blueGatePivot.rotation.z = gateAngle;

    const bodyDip = Math.sin(clamp((ts - 13.44) / 0.28, 0, 1) * Math.PI) * -0.045;
    const unlockBurstU = clamp((ts - 13.44) / 1.15, 0, 1);

    // Động tác tháo móc chuẩn vật lý: nghiêng ổ khóa luồn khe mở bên trái thoát khỏi khoen oval đứng -> đặt xuống bàn!
    const unhookU = easeInOutCubic(clamp((ts - 13.90) / 0.34, 0, 1));
    const settleU = easeInOutCubic(clamp((ts - 14.20) / 0.72, 0, 1));
    const detachU = clamp((ts - 13.90) / 1.02, 0, 1);
    const pressTilt = pressAmt * 0.110 + microTremor * 2.2;

    if (snapCamera) {
      pendAngle = pressTilt;
      pendVel = 0;
    } else if (ts >= 6.65 && detachU < 0.04) {
      const targetAngle = pressTilt + Math.sin(ts * 1.65) * (1 - tremorEnv) * 0.014;
      const accel = (targetAngle - pendAngle) * 30;
      pendVel = (pendVel + accel * dt) * Math.exp(-4.8 * dt);
      pendAngle += pendVel * dt;
    } else {
      pendAngle = damp(pendAngle, 0.10, 6.0, dt);
    }

    if (settleU <= 0.001) {
      padlock.pendulumPivot.position.set(
        lerp(padlock.restPos.x + pressAmt * 0.040, 0.34, unhookU),
        lerp(padlock.restPos.y + bodyDip, 0.30, unhookU),
        lerp(padlock.restPos.z, CHEST_DIMS.depth * 0.5 + 0.42, unhookU)
      );
      padlock.pendulumPivot.rotation.set(
        lerp(0, -0.12, unhookU),
        lerp(0, -0.18, unhookU),
        lerp(pendAngle, -0.36, unhookU)
      );
    } else {
      lockP0.set(0.34, 0.30, CHEST_DIMS.depth * 0.5 + 0.42);
      lockP1.set(0.86, 0.28, CHEST_DIMS.depth * 0.5 + 0.82);
      lockP2.set(1.18, -0.09, CHEST_DIMS.depth * 0.5 + 0.44);
      evalQuadBezier3(lockP0, lockP1, lockP2, settleU, lockPosOut);
      padlock.pendulumPivot.position.copy(lockPosOut);
      padlock.pendulumPivot.rotation.set(
        lerp(-0.12, -0.55, settleU),
        lerp(-0.18, -0.28, settleU),
        lerp(-0.36, 0.10, settleU)
      );
    }

    if (ts >= 14.88 && !lockPlaceFired) {
      lockPlaceFired = true;
      if (!silent) SFX.lockPlace?.();
    }

    const shadowU = easeOutCubic(clamp((settleU - 0.15) / 0.85, 0, 1));
    padlock.tableShadowMesh.visible = shadowU > 0.01;
    padlock.tableShadowMat.opacity = shadowU * 0.72;

    if (ts >= 14.68 && !haspFlipFired) {
      haspFlipFired = true;
      if (!silent) SFX.haspFlip?.();
    }
    const haspFlipU = easeOutBack(clamp((ts - 14.68) / 0.42, 0, 1));
    chest.haspFlapPivot.rotation.x = -haspFlipU * 1.48;

    // 6. Hồi V (20.40s -> 23.00s): Hé sáng khe nắp 0.78s đầy hồi hộp (~8.5°), rồi bung rộng 45° + cánh hoa 3D
    if (ts >= 15.22 && !lidCrackFired) {
      lidCrackFired = true;
      if (!silent) SFX.lidCrackReveal?.();
    }
    if (ts >= 16.02 && !chestBloomFired) {
      chestBloomFired = true;
      if (!silent) SFX.chestBloomChord?.();
    }

    const crackU = easeInOutCubic(clamp((ts - 15.20) / 0.52, 0, 1));
    const wideU = easeOutCubic(clamp((ts - 15.98) / 1.67, 0, 1));
    const lidAngle = -(crackU * 0.15 + wideU * 0.63);
    const glowFactor = clamp(crackU * 0.46 + wideU * 0.54, 0, 1);
    const plumeFactor = clamp(crackU * 0.20 + wideU * 0.80, 0, 1);
    const treasureMix = clamp(crackU * 0.35 + wideU * 0.65, 0, 1);

    chest.lidPivot.rotation.x = lidAngle;
    chest.innerGlowMat.uniforms.u_time.value = t;
    chest.innerGlowMat.uniforms.u_intensity.value = glowFactor;
    chest.plumeMat.uniforms.u_time.value = t;
    chest.plumeMat.uniforms.u_intensity.value = plumeFactor;
    chest.lidUnderMat.emissiveIntensity = glowFactor * 0.65;
    chest.brassRimMat.emissiveIntensity = 0.16 + glowFactor * 0.62;

    // Điều tiết ánh sáng kịch tính: dịu phòng & tập trung spotlight vào ổ khóa lúc hồi hộp -> bừng sáng kho báu!
    hemiLight.intensity = lerp(0.90, 0.50, lockSuspense);
    keyLight.intensity = lerp(2.55, 1.80, lockSuspense);

    colLightScratch.lerpColors(colFrontFill, colSuspenseSpot, lockSuspense);
    posLightScratch.lerpVectors(posFrontFill, posSuspenseSpot, lockSuspense);
    const preIntensity = lerp(2.15, 3.15, lockSuspense);
    const preDistance = lerp(17, 7.8, lockSuspense);

    dynamicLight.color.lerpColors(colLightScratch, colTreasure, treasureMix);
    dynamicLight.position.lerpVectors(posLightScratch, posTreasure, treasureMix);
    dynamicLight.intensity = lerp(preIntensity, 5.9, treasureMix);
    dynamicLight.distance = lerp(preDistance, 11, treasureMix);

    petals.update(t, wideU);

    // 7. Cập nhật Uniforms cho 3 hệ hạt (morph chỉ cập nhật khi còn hiển thị)
    if (morphPoints.visible) {
      morphMat.uniforms.u_time.value = t;
      morphMat.uniforms.u_dissolveP.value = dissolveP;
      morphMat.uniforms.u_chestP.value = chestP;
      morphMat.uniforms.u_lockP.value = lockP;
      morphMat.uniforms.u_chestSolid.value = chestSolid;
      morphMat.uniforms.u_lockSolid.value = lockSolid;
    }

    ambientMat.uniforms.u_time.value = t;
    const orbitDust = smoothstep(2.15, 4.15, t) * 0.62 + smoothstep(5.05, 6.45, t) * 0.38;
    ambientMat.uniforms.u_opacity.value = orbitDust * (epilogueFired ? 0.68 : lerp(0.90, 0.35, lockSuspense));

    sparkMat.uniforms.u_time.value = t;
    sparkMat.uniforms.u_dissolveP.value = dissolveP;
    sparkMat.uniforms.u_chestP.value = chestP;
    sparkMat.uniforms.u_lockP.value = lockP;
    sparkMat.uniforms.u_unlockBurst.value = unlockBurstU;
    sparkMat.uniforms.u_lidOpen.value = wideU;

    // 8. Chuyển Epilogue ở mốc 23.00s (T0 + 17.80s)
    if (ts >= 17.80 && !epilogueFired) {
      finishToEpilogue(false);
    }

    // 9. Phụ đề dẫn chuyện bám sát từng nhịp từ đóng sách -> 2 vòng bay -> tan hạt -> mở khóa
    if (!epilogueFired) {
      if (t < 0.65) setCaption("Trang cuối khép lại — quyển sách từ từ nâng lên giữa ánh đèn ấm...");
      else if (t < 2.65) setCaption("Một vòng nhìn lại cả hành trình gói gọn giữa hai tấm bìa cứng...");
      else if (t < 4.70) setCaption("Ánh nhìn lướt trọn hai vòng, chậm rãi dừng lại trước bìa “Giải”...");
      else if (t < 5.32) setCaption("Viền bìa khẽ bừng sáng ánh vàng — phép màu bắt đầu thức tỉnh...");
      else if (ts < 2.40) setCaption("Tấm bìa trước khẽ tan mượt như lụa thành muôn ngàn hạt sáng...");
      else if (ts < 4.85) setCaption("Hàng ngàn chấm sáng hội tụ, dần ghép nên chiếc rương Hoa Hạnh Nhân...");
      else if (ts < 7.35) setCaption("Từng hạt sáng hồng khẽ đan lại, từ từ kết thành chiếc ổ khóa cuối cùng...");
      else if (ts < 10.60) setCaption(`Từng vòng số chậm rãi xoay về đúng mật mã ${targetDigits.join(" · ")}...`);
      else if (ts < 11.55) setCaption("Số cuối cùng khẽ dừng lại — chỉ còn một nhịp chốt duy nhất...");
      else if (ts < 13.44) setCaption("Cả ba chữ số đã thẳng hàng — ấn sâu lẫy khóa bên hông...");
      else if (ts < 15.18) setCaption("Tách! Thanh chốt xanh bật gập — ổ khóa rời khỏi khoen, chốt mây khẽ bật lên...");
      else if (ts < 16.02) setCaption("Khe rương khẽ hé — một luồng ánh sáng vàng ấm bắt đầu rò rỉ...");
      else setCaption("Nắp Hoa Hạnh Nhân mở rộng, tràn ngập ánh sáng dịu dàng từ lòng rương.");
    }

    // 10. Cập nhật Camera 3D: Quỹ đạo tròn 2 vòng chuẩn xác (không co bán kính), Dolly, FOV & Dutch Roll
    const targetPunch = lockedCount * 0.28;
    if (snapCamera) {
      smoothPunch = targetPunch;
      shackleRecoil = 0;
      impactShake = 0;
      dial3Shake = 0;
      ptrX = 0;
      ptrY = 0;
    } else {
      smoothPunch = damp(smoothPunch, targetPunch, 6.2, dt);
      shackleRecoil *= Math.exp(-6.8 * dt);
      impactShake *= Math.exp(-15.5 * dt);
      dial3Shake *= Math.exp(-18.0 * dt);
      ptrX = damp(ptrX, ptrTargetX, 4.5, dt);
      ptrY = damp(ptrY, ptrTargetY, 4.5, dt);
    }

    const pz = portraitScale();
    evaluateCameraGoal(t, pz, desiredPos, desiredLook);

    if (snapCamera || t < T0) {
      // Hồi 0 đã có đường cong C² siêu mượt giải tích -> bám trực tiếp để vòng bay 900° giữ nguyên bán kính!
      camera.position.copy(desiredPos);
      curLook.copy(desiredLook);
      epilogueOffsetBlend = epilogueFired ? 1 : 0;
    } else {
      camera.position.lerp(desiredPos, 1 - Math.exp(-6.4 * dt));
      curLook.lerp(desiredLook, 1 - Math.exp(-6.4 * dt));
      epilogueOffsetBlend = damp(epilogueOffsetBlend, epilogueFired ? 1 : 0, 4.2, dt);
    }

    // Nén FOV điện ảnh (36° -> 33.2°) khi giữ nút bấm xanh, bung nhẹ 36.5° -> 36° khi lò xo bật khóa
    const fovCompress =
      easeInOutSine(clamp((ts - 12.45) / 0.83, 0, 1)) *
      (1 - easeOutCubic(clamp((ts - 13.44) / 0.22, 0, 1)));
    const fovKick = Math.sin(clamp((ts - 13.44) / 0.34, 0, 1) * Math.PI) * 0.55;
    const targetFov = epilogueFired ? FOV : FOV - fovCompress * 2.8 + fovKick;
    if (Math.abs(camera.fov - targetFov) > 0.01) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }

    // Chấn động siêu nhỏ tắt nhanh khi sập chốt số 3 & lúc lò xo bật tung cổng xanh
    const shakeMag = impactShake * 0.018 + dial3Shake * 0.008;
    if (shakeMag > 0.0005 && !snapCamera) {
      camera.position.x += Math.sin(ts * 145.0) * shakeMag;
      camera.position.y += Math.cos(ts * 173.0) * shakeMag * 0.85;
    }

    camera.lookAt(curLook);

    // Góc nghiêng điện ảnh nhẹ (Dutch roll <= 1.38°) tăng kịch tính ở bánh số 3 & giữ nút xanh
    const dutchRad = epilogueFired
      ? 0
      : smoothstep(9.4, 11.4, ts) * (1 - smoothstep(13.44, 14.08, ts)) * 0.024;
    if (dutchRad > 0.0005) {
      camera.rotateZ(dutchRad);
    }

    applyCameraViewOffset(epilogueOffsetBlend);
  }

  /* ========================================================================
     7. Vòng lặp Render (`setAnimationLoop`) & Chế độ Seek/Freeze (`?t=N`)
     ======================================================================== */
  function renderFrame(now) {
    if (destroyed || pausedForAdmire) return;
    const dt = Math.min((now - lastTickMs) / 1000 || 0.016, 0.05);
    lastTickMs = now;
    const t = (now - startTimeMs) / 1000;

    adaptiveDpr.tick(dt);
    evaluateSceneAt(t, dt, { snapCamera: false, silent: false });
    renderer.render(scene, camera);

    if (!takeoverFired) {
      takeoverFired = true;
      onWebGLTakeover?.();
    }
  }

  function seekAndFreeze(tSec) {
    isFrozenSeek = true;
    renderer.setAnimationLoop(null);
    letterboxFired = false;
    orbit1SoundFired = false;
    orbit2SoundFired = false;
    dissolveShimmerFired = false;
    bookDissolvedFired = false;
    chestRevealFired = false;
    lockFormSoundFired = false;
    lockSettleFired = false;
    latchTouchFired = false;
    latchPressFired = false;
    suspenseHoldFired = false;
    shacklePopFired = false;
    lockPlaceFired = false;
    haspFlipFired = false;
    lidCrackFired = false;
    chestBloomFired = false;
    epilogueFired = false;
    lockedCount = 0;
    impactShake = 0;
    dial3Shake = 0;
    lastCssSuspense = -1;
    setSuspenseCss(0);
    sceneEl.classList.remove("is-epilogue", "is-letterboxed");
    cardEl.classList.remove("is-shown");
    dialState.forEach((d) => {
      d.pos = d.startPos;
      d.lastInt = 0;
      d.locked = false;
      d.flash = 0;
    });

    evaluateSceneAt(tSec, 0.016, { snapCamera: true, silent: true });
    if (epilogueFired) {
      refreshSpacerRect();
      evaluateCameraGoal(tSec, portraitScale(), desiredPos, desiredLook);
      camera.position.copy(desiredPos);
      curLook.copy(desiredLook);
      camera.lookAt(curLook);
      applyCameraViewOffset(1);
    }
    renderer.render(scene, camera);
    if (!takeoverFired) {
      takeoverFired = true;
      onWebGLTakeover?.();
    }
    window.__giaiFinaleReady = true;
    window.__giaiFinaleInfo = {
      t: tSec,
      dpr,
      fov: camera.fov,
      morphVisible: morphPoints.visible,
      memory: { ...renderer.info.memory },
      render: { ...renderer.info.render },
    };
    sceneEl.dataset.finaleDebug = `t=${tSec.toFixed(2)} dpr=${dpr} fov=${camera.fov.toFixed(1)} calls=${renderer.info.render.calls} tris=${renderer.info.render.triangles} pts=${renderer.info.render.points} morphVis=${morphPoints.visible}`;
    console.info("[Giải 3D Seek]", sceneEl.dataset.finaleDebug);
  }

  function skipToEpilogue() {
    isFrozenSeek = false;
    webglHost.style.transition = "none";
    webglHost.style.opacity = "1";
    const epT = T0 + 18.4;
    startTimeMs = performance.now() - epT * 1000;
    finishToEpilogue(true);
    if (!takeoverFired) {
      takeoverFired = true;
      onWebGLTakeover?.();
    }
    evaluateSceneAt(epT, 0.016, { snapCamera: true, silent: true });
    requestAnimationFrame(() => {
      if (!destroyed) {
        webglHost.style.transition = "";
        refreshSpacerRect();
        evaluateCameraGoal(epT, portraitScale(), desiredPos, desiredLook);
        camera.position.copy(desiredPos);
        curLook.copy(desiredLook);
        camera.lookAt(curLook);
        applyCameraViewOffset(1);
        renderer.render(scene, camera);
      }
    });
  }

  function restartClimaxSequence() {
    if (destroyed) return;
    isFrozenSeek = false;
    pausedForAdmire = false;
    letterboxFired = false;
    orbit1SoundFired = false;
    orbit2SoundFired = false;
    dissolveShimmerFired = false;
    bookDissolvedFired = false;
    chestRevealFired = false;
    lockFormSoundFired = false;
    lockSettleFired = false;
    latchTouchFired = false;
    latchPressFired = false;
    suspenseHoldFired = false;
    shacklePopFired = false;
    lockPlaceFired = false;
    haspFlipFired = false;
    lidCrackFired = false;
    chestBloomFired = false;
    epilogueFired = false;
    pendAngle = 0;
    pendVel = 0;
    lockedCount = 0;
    smoothPunch = 0;
    shackleRecoil = 0;
    impactShake = 0;
    dial3Shake = 0;
    epilogueOffsetBlend = 0;
    lastCssSuspense = -1;
    setSuspenseCss(0);
    camera.clearViewOffset();
    if (Math.abs(camera.fov - FOV) > 0.01) {
      camera.fov = FOV;
      camera.updateProjectionMatrix();
    }

    if (scrollEl) scrollEl.scrollTop = 0;
    cardEl.classList.remove("is-shown");
    sceneEl.classList.remove("is-epilogue", "is-letterboxed");
    if (backdropEl) backdropEl.style.opacity = "0";
    setCaption("");

    closedBook.group.position.set(bookX0, bookY0, 0);
    closedBook.group.rotation.set(0, 0, 0);
    closedBook.setDissolve(0, 0, 0, 0);

    chest.setSolidOpacity(0);
    padlock.setSolidOpacity(0);
    chest.lidPivot.rotation.x = 0;
    chest.haspFlapPivot.rotation.x = 0;
    chest.innerGlowMat.uniforms.u_intensity.value = 0;
    chest.plumeMat.uniforms.u_intensity.value = 0;
    chest.lidUnderMat.emissiveIntensity = 0;
    chest.brassRimMat.emissiveIntensity = 0.16;

    hemiLight.intensity = 0.90;
    keyLight.intensity = 2.55;
    dynamicLight.color.copy(colFrontFill);
    dynamicLight.position.copy(posFrontFill);
    dynamicLight.intensity = 2.15;
    dynamicLight.distance = 17;

    petals.update(0, 0);

    padlock.latchMesh.position.x = padlock.latchRestX;
    padlock.skyBlueMat.emissiveIntensity = 0;
    padlock.pressCueMesh.visible = false;
    padlock.pressCueMat.opacity = 0;
    padlock.alignGlintMesh.visible = false;
    padlock.alignGlintMat.opacity = 0;
    padlock.tableShadowMesh.visible = false;
    padlock.tableShadowMat.opacity = 0;
    padlock.blueGatePivot.rotation.z = 0;
    padlock.pendulumPivot.position.copy(padlock.restPos);
    padlock.pendulumPivot.rotation.set(0, 0, 0);

    morphPoints.visible = true;
    morphMat.uniforms.u_dissolveP.value = 0;
    morphMat.uniforms.u_chestP.value = 0;
    morphMat.uniforms.u_lockP.value = 0;
    morphMat.uniforms.u_chestSolid.value = 0;
    morphMat.uniforms.u_lockSolid.value = 0;
    ambientMat.uniforms.u_opacity.value = 0;
    sparkMat.uniforms.u_dissolveP.value = 0;
    sparkMat.uniforms.u_chestP.value = 0;
    sparkMat.uniforms.u_lockP.value = 0;
    sparkMat.uniforms.u_unlockBurst.value = 0;
    sparkMat.uniforms.u_lidOpen.value = 0;

    dialState.forEach((d, idx) => {
      d.pos = d.startPos;
      d.lastInt = 0;
      d.locked = false;
      d.flash = 0;
      padlock.setDigit(idx, 0);
      padlock.dialMaterials[idx].emissiveIntensity = 0;
    });

    dpr = Math.min(window.devicePixelRatio || 1, profile.dprCap);
    renderer.setPixelRatio(dpr);
    morphMat.uniforms.u_pixelRatio.value = dpr;
    ambientMat.uniforms.u_pixelRatio.value = dpr;
    sparkMat.uniforms.u_pixelRatio.value = dpr;
    adaptiveDpr.reset(dpr);

    onPrepareReplay?.({ isWebGL: true });
    setSkip?.(skipToEpilogue);
    SFX.bookClose?.();

    const now = performance.now();
    startTimeMs = now;
    lastTickMs = now;
    evaluateSceneAt(0, 0.016, { snapCamera: true, silent: true });
    renderer.setAnimationLoop(renderFrame);
  }

  /* ========================================================================
     8. Sự kiện Resize, Scroll (Mobile Epilogue), Pointer & Context Loss
     ======================================================================== */
  function handleResize() {
    if (destroyed) return;
    W = sceneEl.clientWidth || window.innerWidth;
    H = sceneEl.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, profile.dprCap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    camera.aspect = Math.max(0.2, W / Math.max(1, H));
    camera.updateProjectionMatrix();
    morphMat.uniforms.u_pixelRatio.value = dpr;
    ambientMat.uniforms.u_pixelRatio.value = dpr;
    sparkMat.uniforms.u_pixelRatio.value = dpr;
    adaptiveDpr.reset(dpr);
    refreshSpacerRect();

    if (epilogueFired || isFrozenSeek) {
      evaluateCameraGoal(lastEvalT, portraitScale(), desiredPos, desiredLook);
      camera.position.copy(desiredPos);
      curLook.copy(desiredLook);
      camera.lookAt(curLook);
      applyCameraViewOffset(epilogueFired ? 1 : epilogueOffsetBlend);
    }
    if (isFrozenSeek || pausedForAdmire) {
      renderer.render(scene, camera);
    }
  }

  const onPointerMove = (e) => {
    if (!epilogueFired || destroyed || profile.isCompact || e.pointerType !== "mouse") return;
    if (!W || !H) return;
    ptrTargetX = clamp((e.clientX / W - 0.5) * 2, -1, 1);
    ptrTargetY = clamp((e.clientY / H - 0.5) * 2, -1, 1);
  };
  const onPointerLeave = () => {
    ptrTargetX = 0;
    ptrTargetY = 0;
  };
  const onScroll = () => {
    if (!epilogueFired || destroyed) return;
    refreshSpacerRect();
    applyCameraViewOffset(epilogueOffsetBlend);
  };
  const onContextLost = (e) => {
    e.preventDefault();
    renderer.setAnimationLoop(null);
  };
  const onContextRestored = () => {
    if (!destroyed && !isFrozenSeek && !pausedForAdmire) {
      renderer.setAnimationLoop(renderFrame);
    }
  };

  sceneEl.addEventListener("pointermove", onPointerMove, { passive: true });
  sceneEl.addEventListener("pointerleave", onPointerLeave);
  if (scrollEl) scrollEl.addEventListener("scroll", onScroll, { passive: true });
  renderer.domElement.addEventListener("webglcontextlost", onContextLost);
  renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(handleResize) : null;
  if (ro) ro.observe(sceneEl);
  window.addEventListener("resize", handleResize);

  root.querySelector("#finale-replay-climax").addEventListener("click", restartClimaxSequence);
  root.querySelector("#finale-admire").addEventListener("click", () => {
    pausedForAdmire = true;
    renderer.setAnimationLoop(null);
    sceneEl.classList.add("is-admiring");
    onAdmire?.(true);
  });
  root.querySelector("#finale-back-card").addEventListener("click", () => {
    pausedForAdmire = false;
    sceneEl.classList.remove("is-admiring");
    onAdmire?.(false);
    if (!isFrozenSeek) {
      lastTickMs = performance.now();
      renderer.setAnimationLoop(renderFrame);
    } else {
      renderer.render(scene, camera);
    }
  });
  root.querySelector("#finale-replay").addEventListener("click", () => {
    onReplay?.();
  });

  const isLocal = location.hostname === "127.0.0.1" || location.hostname === "localhost";
  if (isLocal) {
    window.__giaiFinaleSeek = seekAndFreeze;
    window.__giaiFinaleMemory = () => ({ ...renderer.info.memory });
  }

  /* ========================================================================
     9. Bắt đầu chạy, Chế độ Đóng Sách Liên Tục (Frame 0 = Gập Sách) hoặc Seek
     ======================================================================== */
  let handoverDone = false;

  function completeHandover(rect = null) {
    if (destroyed || handoverDone || epilogueFired) return;
    handoverDone = true;
    applyHandoverRect(rect || (typeof getBookRect === "function" ? getBookRect() : null));
    webglHost.style.transition = "none";
    webglHost.style.opacity = "1";

    evaluateSceneAt(0, 0.016, { snapCamera: true, silent: true });
    renderer.render(scene, camera);
    if (!takeoverFired) {
      takeoverFired = true;
      onWebGLTakeover?.();
    }

    const now = performance.now();
    startTimeMs = now;
    lastTickMs = now;
    renderer.setAnimationLoop(renderFrame);
    requestAnimationFrame(() => {
      if (!destroyed) webglHost.style.transition = "";
    });
  }

  onReadyController?.({ completeHandover, skipToEpilogue });

  if (initialSeekSec !== null && Number.isFinite(initialSeekSec)) {
    handoverDone = true;
    seekAndFreeze(initialSeekSec);
  } else if (profile.reduceMotion) {
    handoverDone = true;
    const epT = T0 + 18.4;
    finishToEpilogue(false);
    evaluateSceneAt(epT, 0.016, { snapCamera: true, silent: true });
    requestAnimationFrame(() => {
      if (!destroyed) {
        refreshSpacerRect();
        evaluateCameraGoal(epT, portraitScale(), desiredPos, desiredLook);
        camera.position.copy(desiredPos);
        curLook.copy(desiredLook);
        camera.lookAt(curLook);
        applyCameraViewOffset(1);
        renderer.render(scene, camera);
        if (!takeoverFired) {
          takeoverFired = true;
          onWebGLTakeover?.();
        }
      }
    });
  } else if (awaitHandover) {
    // Khởi động ngay lớp điện ảnh (letterbox, phụ đề mở đầu, nút Bỏ qua) ngay lúc trang sách cuối đang gập đóng!
    // Canvas WebGL đã tiền biên dịch xong & ẩn ở opacity=0, chờ đúng mili-giây bìa chạm -180° để nhận đà bay 2 vòng!
    setSkip?.(skipToEpilogue);
    webglHost.style.transition = "none";
    webglHost.style.opacity = "0";
    letterboxFired = true;
    setCaption("Trang cuối khép lại — quyển sách từ từ nâng lên giữa ánh đèn ấm...");
    requestAnimationFrame(() => {
      if (!destroyed && !epilogueFired) sceneEl.classList.add("is-letterboxed");
    });
  } else {
    completeHandover(null);
  }

  /* ========================================================================
     10. Teardown tuyệt đối không rò rỉ VRAM GPU
     ======================================================================== */
  return () => {
    destroyed = true;
    setSkip?.(null);
    if (ro) ro.disconnect();
    window.removeEventListener("resize", handleResize);
    sceneEl.removeEventListener("pointermove", onPointerMove);
    sceneEl.removeEventListener("pointerleave", onPointerLeave);
    if (scrollEl) scrollEl.removeEventListener("scroll", onScroll);
    renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
    renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);

    if (isLocal) {
      delete window.__giaiFinaleSeek;
      delete window.__giaiFinaleMemory;
    }

    teardownRenderer(renderer, scene, [
      envRT,
      textures.closedBook.front.texture,
      textures.closedBook.back.texture,
      textures.closedBook.spine.texture,
      textures.closedBook.pageFore.texture,
      textures.closedBook.pageTop.texture,
      textures.closedBook.cloth.texture,
      textures.almondLid.texture,
      textures.lidSkirt.texture,
      textures.lidBump,
      textures.tin.map,
      textures.tin.roughnessMap,
      textures.padlockFace.texture,
      textures.dialWheel.texture,
      textures.floorShadow,
      morphGeo,
      morphMat,
      ambientGeo,
      ambientMat,
      sparkGeo,
      sparkMat,
    ]);
    root.innerHTML = "";
  };
}

window.GiaiFinale3D = { isSupported, setPreloadedImages, prepareStandby, isStandbyReady, disposeStandby, mount };
