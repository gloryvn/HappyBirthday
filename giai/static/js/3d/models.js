/* ==========================================================================
   GIẢI 3D — Hình học 3D Sách, Chiếc Rương Thiếc Đen Nhám + Nắp Hoa Hạnh Nhân
             Chuẩn Ảnh Thực Tế (img2threejs M.C.M.T + PBR Clearcoat + Chốt Vòm Chrome),
             Ổ Khóa Hồng "tree" (3 ô số âm mặt, nút xanh có hốc lõm, đầu chốt thép bạc)
             & Bộ lấy mẫu bề mặt tối ưu (models.js)
   ========================================================================== */
import * as THREE from "three";
import { TAU, clamp, createRng, randRange } from "./utils.js?v=20261129g";
import {
  createBookDissolveMaterial,
  createChestLightPlumeMaterial,
  createInnerTreasureGlowMaterial,
} from "./shaders.js?v=20261129g";
import {
  sampleBirthdayCake3D,
  sampleDatePointCloud,
} from "./constellation.js?v=20261129g";

// Tỷ lệ đo 1:1 từ ảnh mẫu thật (3.76 x 2.52 x 1.40 thân thiếc đen, bo góc đứng mềm r=0.24)
export const CHEST_DIMS = {
  width: 3.76,
  depth: 2.52,
  baseHeight: 1.40,
  lidHeight: 0.30,
  cornerRadius: 0.24,
  baseBottomY: -0.92,
  baseTopY: 0.48,
};

/* ==========================================================================
   Hàm JS trùng khớp 100% với GLSL bookDissolveField trong shaders.js
   ========================================================================== */
function fract(x) {
  return x - Math.floor(x);
}

function hash21(px, py) {
  return fract(Math.sin(px * 127.1 + py * 311.7) * 43758.5453123);
}

function valueNoise2D(px, py) {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash21(ix, iy);
  const b = hash21(ix + 1, iy);
  const c = hash21(ix, iy + 1);
  const d = hash21(ix + 1, iy + 1);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
}

function fbm2D(px, py) {
  let v = 0;
  let a = 0.5;
  let x = px;
  let y = py;
  for (let i = 0; i < 4; i++) {
    v += a * valueNoise2D(x, y);
    x *= 2.03;
    y *= 2.03;
    a *= 0.5;
  }
  return v;
}

export function book3DDissolveFieldJS(lx, ly, lz, w, h, t) {
  const sw = Math.max(w, 0.05);
  const sh = Math.max(h, 0.05);
  const st = Math.max(t, 0.05);
  const nx = clamp(lx / sw + 0.5, 0, 1);
  const ny = clamp(ly / sh + 0.5, 0, 1);
  const nz = clamp(lz / st + 0.5, 0, 1);
  const diag = (1 - nx) * 0.56 + (1 - ny) * 0.28 + (1 - nz) * 0.08;
  const n = fbm2D(nx * 3.8 + nz * 1.15 + 1.3, ny * 4.6 + 2.7);
  return clamp(diag * 0.78 + n * 0.22, 0, 1);
}

/* Tiện ích Shape bo góc mềm chuẩn hộp thiếc dập */
function createRoundedRectShape(w, h, r) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

function createRoundedRectHole(w, h, r) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  const p = new THREE.Path();
  p.moveTo(-hw + cr, -hh);
  p.lineTo(-hw, -hh + cr);
  p.lineTo(-hw, hh - cr);
  p.quadraticCurveTo(-hw, hh, -hw + cr, hh);
  p.lineTo(hw - cr, hh);
  p.quadraticCurveTo(hw, hh, hw, hh - cr);
  p.lineTo(hw, -hh + cr);
  p.quadraticCurveTo(hw, -hh, hw - cr, -hh);
  p.lineTo(-hw + cr, -hh);
  return p;
}

/* Ánh xạ UV chu vi liên tục không nhảy bậc ở 4 góc bo: Front -> Right -> Back -> Left */
function perimeterU(x, z, halfW, halfD) {
  const k = Math.max(Math.abs(x) / halfW, Math.abs(z) / halfD, 1e-6);
  const px = x / k;
  const pz = z / k;
  const W = halfW * 2;
  const D = halfD * 2;
  const P = 2 * (W + D);

  if (pz >= halfD - 1e-4) {
    // Mặt trước (+Z): trái (-halfW) -> phải (+halfW)
    return clamp((px + halfW) / P, 0, W / P);
  }
  if (px >= halfW - 1e-4) {
    // Mặt phải (+X): trước (+halfD) -> sau (-halfD)
    return clamp((W + (halfD - pz)) / P, W / P, (W + D) / P);
  }
  if (pz <= -halfD + 1e-4) {
    // Mặt sau (-Z): phải (+halfW) -> trái (-halfW)
    return clamp((W + D + (halfW - px)) / P, (W + D) / P, (2 * W + D) / P);
  }
  // Mặt trái (-X): sau (-halfD) -> trước (+halfD)
  return clamp((2 * W + D + (pz + halfD)) / P, (2 * W + D) / P, 1.0);
}

export function bookPageArchZ(u) {
  const side = Math.abs(u - 0.5) * 2.0;
  const arch = Math.sin(side * Math.PI) * 0.13;
  const gutter = -Math.exp(-Math.pow((u - 0.5) * 14, 2)) * 0.065;
  return arch + gutter;
}

/* ==========================================================================
   1. Khối Sách Bìa Cứng 3D Đóng Đủ 6 Mặt (Bìa Trước, Bìa Sau, Gáy Nhũ Vàng, 3 Cạnh Ruột Giấy Lùi Khe)
      Mọi đỉnh đều nằm chung hệ tọa độ gốc sách -> trường tan 3D liền mạch 0 vết nứt! (~360 tam giác)
   ========================================================================== */
export function createClosedBook3D(bookTextures, width = 2.32, height = 3.29, thickness = 0.28) {
  const group = new THREE.Group();
  group.name = "closedBook3D";

  const bookSize = new THREE.Vector3(width, height, thickness);
  const boardT = thickness * 0.125;
  const overhang = width * 0.022;

  const frontMat = createBookDissolveMaterial(bookTextures.front.texture, {
    bookSize,
    isFrontCover: true,
    sheenStrength: 0.16,
  });
  const backMat = createBookDissolveMaterial(bookTextures.back.texture, {
    bookSize,
    isFrontCover: false,
    sheenStrength: 0.14,
  });
  const spineMat = createBookDissolveMaterial(bookTextures.spine.texture, {
    bookSize,
    isSpine: true,
    sheenStrength: 0.22,
  });
  const pageForeMat = createBookDissolveMaterial(bookTextures.pageFore.texture, {
    bookSize,
    sheenStrength: 0.06,
  });
  const pageTopMat = createBookDissolveMaterial(bookTextures.pageTop.texture, {
    bookSize,
    sheenStrength: 0.06,
  });
  const clothMat = createBookDissolveMaterial(bookTextures.cloth.texture, {
    bookSize,
    sheenStrength: 0.10,
  });

  const materials = [frontMat, backMat, spineMat, pageForeMat, pageTopMat, clothMat];

  // Tấm bìa cứng trước (+Z) & tấm bìa cứng sau (-Z) nhô nhẹ hơn xấp giấy 3 cạnh
  const frontBoardGeo = new THREE.BoxGeometry(width, height, boardT, 8, 12, 1);
  frontBoardGeo.translate(0, 0, thickness * 0.5 - boardT * 0.5);
  const frontBoardMesh = new THREE.Mesh(
    frontBoardGeo,
    [clothMat, clothMat, clothMat, clothMat, frontMat, clothMat]
  );
  frontBoardMesh.name = "closedBookFrontBoard";
  group.add(frontBoardMesh);

  const backBoardGeo = new THREE.BoxGeometry(width, height, boardT, 4, 6, 1);
  backBoardGeo.translate(0, 0, -thickness * 0.5 + boardT * 0.5);
  const backBoardMesh = new THREE.Mesh(
    backBoardGeo,
    [clothMat, clothMat, clothMat, clothMat, clothMat, backMat]
  );
  backBoardMesh.name = "closedBookBackBoard";
  group.add(backBoardMesh);

  // Mặt gáy vải buckram ép nhũ vàng (-X) đặt nhỉnh 0.0025 bên ngoài để tuyệt đối 0 z-fighting
  const spineGeo = new THREE.PlaneGeometry(thickness, height, 2, 8);
  spineGeo.rotateY(-Math.PI * 0.5);
  spineGeo.translate(-width * 0.5 - 0.0025, 0, 0);
  const spineMesh = new THREE.Mesh(spineGeo, spineMat);
  spineMesh.name = "closedBookSpine";
  group.add(spineMesh);

  // Khối ruột giấy cotton đặt lùi gọn vào trong khe gờ bìa cứng ở 3 cạnh (+X, +Y, -Y)
  const pageW = Math.max(0.2, width - overhang);
  const pageH = Math.max(0.2, height - overhang * 2);
  const pageT = Math.max(0.04, thickness - boardT * 2);
  const pageBlockGeo = new THREE.BoxGeometry(pageW, pageH, pageT, 1, 6, 2);
  pageBlockGeo.translate(-overhang * 0.5, 0, 0);
  const pageBlockMesh = new THREE.Mesh(
    pageBlockGeo,
    [pageForeMat, clothMat, pageTopMat, pageTopMat, clothMat, clothMat]
  );
  pageBlockMesh.name = "closedBookPages";
  group.add(pageBlockMesh);

  return {
    group,
    materials,
    width,
    height,
    thickness,
    overhang,
    boardT,
    setDissolve(dissolveP, chargeGlow, time, studioMix = 1.0) {
      const visible = dissolveP < 0.998;
      group.visible = visible;
      if (!visible) return;
      const dw = dissolveP < 0.04;
      for (let i = 0; i < materials.length; i++) {
        const u = materials[i].uniforms;
        u.u_dissolve.value = dissolveP;
        u.u_chargeGlow.value = chargeGlow;
        u.u_time.value = time;
        u.u_studioMix.value = studioMix;
        materials[i].depthWrite = dw;
      }
    },
  };
}

/* ==========================================================================
   2. Chiếc Rương Hoa Hạnh Nhân 3D Chuẩn Ảnh Mẫu Thật (M.C.M.T + Clearcoat PBR)
      - Thân thiếc sơn đen nhám mịn (#1d1c1e) với 4 góc đứng bo mềm bắt vệt sáng dọc
      - Nắp thiếc dập bo vòm liền mạch phủ tranh Hoa Hạnh Nhân thật + bump nét cọ + clearcoat men bóng
      - Chốt khóa chrome gương: đế vòm cong + 2 đinh tán vòm sáng + bản lề lật ngửa 3 thùy mây + khoen dây mảnh
   ========================================================================== */
export function createChestAssembly(textures) {
  const { width: W, depth: D, baseHeight: H, lidHeight: LH, cornerRadius: R, baseBottomY, baseTopY } = CHEST_DIMS;

  const root = new THREE.Group();
  root.name = "chestRoot";

  // Luôn giữ transparent: true cố định -> 0 lần re-compile shader khi hóa rắn từ hạt
  const chestMaterials = [];
  const registerMat = (mat) => {
    mat.transparent = true;
    mat.opacity = 0;
    mat.depthWrite = false;
    chestMaterials.push(mat);
    return mat;
  };

  // Thân rương sơn tĩnh điện đen nhám mịn chuẩn ảnh mẫu (MeshPhysicalMaterial clearcoat mềm)
  const tinMat = registerMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.tin.map,
      roughnessMap: textures.tin.roughnessMap,
      metalness: 0.20,
      roughness: 0.36,
      clearcoat: 0.44,
      clearcoatRoughness: 0.24,
      envMapIntensity: 1.65,
    })
  );

  // Miệng viền thiếc dập cuộn tròn ánh bạc ấm (bắt ánh sáng vàng kho báu khi hé nắp)
  const brassRimMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9c2b8,
      metalness: 0.86,
      roughness: 0.28,
      emissive: new THREE.Color(0xffbd62),
      emissiveIntensity: 0.14,
      envMapIntensity: 1.45,
    })
  );

  // Lòng trong hộp thiếc sơn tối sâu
  const innerCavityMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a1715,
      metalness: 0.42,
      roughness: 0.62,
      emissive: new THREE.Color(0x885220),
      emissiveIntensity: 0.16,
    })
  );

  // Mặt nắp thiếc in tranh Hoa Hạnh Nhân thật (men bóng clearcoat + bump nét cọ sơn dầu)
  const lidTopMat = registerMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.almondLid.texture,
      bumpMap: textures.lidBump || null,
      bumpScale: 0.008,
      metalness: 0.08,
      roughness: 0.34,
      clearcoat: 0.52,
      clearcoatRoughness: 0.19,
      envMapIntensity: 1.18,
    })
  );

  // Váy nắp xung quanh khớp liền mạch họa tiết Hoa Hạnh Nhân từ ảnh thật
  const lidSkirtMat = registerMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.lidSkirt.texture,
      metalness: 0.08,
      roughness: 0.34,
      clearcoat: 0.50,
      clearcoatRoughness: 0.20,
      envMapIntensity: 1.15,
    })
  );

  // Mặt trong nắp hộp thiếc bạc satin ấm (phản chiếu ánh vàng kho báu chân thực khi mở nắp)
  const lidUnderMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xbec2c8,
      metalness: 0.80,
      roughness: 0.34,
      emissive: new THREE.Color(0xffca72),
      emissiveIntensity: 0.0,
      envMapIntensity: 1.35,
    })
  );

  // Inox/Chrome mạ gương bóng cho cụm chốt khóa mây, 2 đinh tán vòm và khoen U
  const chromeMat = registerMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4f6f9,
      metalness: 0.96,
      roughness: 0.10,
      clearcoat: 0.38,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.90,
    })
  );

  const chromeDarkMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3e44,
      metalness: 0.82,
      roughness: 0.36,
      envMapIntensity: 1.15,
    })
  );

  /* --- A. Bóng tiếp xúc mặt bàn dưới chiếc rương --- */
  const floorShadowMat = new THREE.MeshBasicMaterial({
    map: textures.floorShadow,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const floorShadow = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.72, D * 1.88), floorShadowMat);
  floorShadow.rotation.x = -Math.PI * 0.5;
  floorShadow.position.set(0, baseBottomY - 0.015, 0.08);
  root.add(floorShadow);

  /* --- B. Thân rương thiếc đen nhám bo góc đứng mềm (r = 0.24) --- */
  const baseGroup = new THREE.Group();
  baseGroup.name = "chestBase";
  root.add(baseGroup);

  const wallThick = 0.085;
  const baseWallShape = createRoundedRectShape(W, D, R);
  baseWallShape.holes.push(createRoundedRectHole(W - wallThick * 2, D - wallThick * 2, Math.max(0.08, R - 0.06)));
  const baseWallGeo = new THREE.ExtrudeGeometry(baseWallShape, {
    depth: H - 0.03,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 14,
  });
  baseWallGeo.rotateX(-Math.PI * 0.5);
  {
    const uv = baseWallGeo.attributes.uv;
    const p = baseWallGeo.attributes.position;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, perimeterU(p.getX(i), p.getZ(i), W * 0.52, D * 0.52) * 2.0, clamp(p.getY(i) / H, 0, 1));
    }
  }
  const baseWallMesh = new THREE.Mesh(baseWallGeo, tinMat);
  baseWallMesh.position.y = baseBottomY + 0.025;
  baseWallMesh.renderOrder = 1;
  baseWallMesh.userData.colorSampler = textures.tin.sampler;
  baseGroup.add(baseWallMesh);

  // Đáy hộp thiếc dập bo nhẹ sát mặt bàn
  const bottomPlateGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(W - 0.04, D - 0.04, R - 0.02), {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.014,
    bevelSegments: 1,
    curveSegments: 12,
  });
  bottomPlateGeo.rotateX(-Math.PI * 0.5);
  const bottomPlateMesh = new THREE.Mesh(bottomPlateGeo, tinMat);
  bottomPlateMesh.position.y = baseBottomY + 0.015;
  bottomPlateMesh.renderOrder = 1;
  baseGroup.add(bottomPlateMesh);

  // Sàn lót tối trong lòng rương
  const cavityFloorGeo = new THREE.PlaneGeometry(W - wallThick * 2.2, D - wallThick * 2.2);
  cavityFloorGeo.rotateX(-Math.PI * 0.5);
  const cavityFloorMesh = new THREE.Mesh(cavityFloorGeo, innerCavityMat);
  cavityFloorMesh.position.y = baseBottomY + 0.12;
  cavityFloorMesh.renderOrder = 1;
  baseGroup.add(cavityFloorMesh);

  // Gờ miệng thiếc cuộn tròn mảnh sáng ánh bạc
  const rimShape = createRoundedRectShape(W - 0.01, D - 0.01, R);
  rimShape.holes.push(createRoundedRectHole(W - wallThick * 2.0, D - wallThick * 2.0, Math.max(0.08, R - 0.06)));
  const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 12,
  });
  rimGeo.rotateX(-Math.PI * 0.5);
  const rimMesh = new THREE.Mesh(rimGeo, brassRimMat);
  rimMesh.position.y = baseTopY - 0.012;
  rimMesh.renderOrder = 1;
  baseGroup.add(rimMesh);

  // Khoang phát sáng & nón tia sáng thể tích GLSL
  const innerGlowMat = createInnerTreasureGlowMaterial();
  const innerGlowMesh = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.26, D - 0.26), innerGlowMat);
  innerGlowMesh.rotation.x = -Math.PI * 0.5;
  innerGlowMesh.position.y = baseTopY - 0.06;
  innerGlowMesh.renderOrder = 2;
  baseGroup.add(innerGlowMesh);

  const plumeMat = createChestLightPlumeMaterial();
  const plumeGroup = new THREE.Group();
  plumeGroup.position.set(0, baseTopY - 0.08, 0);
  const outerPlumeGeo = new THREE.CylinderGeometry(W * 0.62, W * 0.42, 3.1, 24, 1, true);
  outerPlumeGeo.scale(1.0, 1.0, D / W);
  outerPlumeGeo.translate(0, 1.55, 0);
  const innerPlumeGeo = new THREE.CylinderGeometry(W * 0.42, W * 0.28, 2.75, 20, 1, true);
  innerPlumeGeo.scale(1.0, 1.0, D / W);
  innerPlumeGeo.translate(0, 1.38, 0);
  const pOut = new THREE.Mesh(outerPlumeGeo, plumeMat);
  const pIn = new THREE.Mesh(innerPlumeGeo, plumeMat);
  pOut.renderOrder = 2;
  pIn.renderOrder = 2;
  plumeGroup.add(pOut, pIn);
  baseGroup.add(plumeGroup);

  /* --- C. Đế đệm chrome sau chốt mây + Khoen dây chrome OVAL ĐỨNG (chuẩn ảnh 1!) --- */
  const haspBaseGroup = new THREE.Group();
  haspBaseGroup.name = "chestStaple";
  haspBaseGroup.position.set(0, 0.164, D * 0.5 + 0.008);
  root.add(haspBaseGroup);

  // Tấm đế đệm chrome bo dáng 3 thùy ép sát mặt hộp đen (tạo gờ viền đôi phía sau chốt mây giống ảnh 1)
  const backFlangeShape = new THREE.Shape();
  backFlangeShape.moveTo(-0.08, 0.15);
  backFlangeShape.bezierCurveTo(-0.24, 0.10, -0.25, -0.08, -0.11, -0.12);
  backFlangeShape.bezierCurveTo(-0.06, -0.18, 0.06, -0.18, 0.11, -0.12);
  backFlangeShape.bezierCurveTo(0.25, -0.08, 0.24, 0.10, 0.08, 0.15);
  backFlangeShape.closePath();
  const staplePlate = new THREE.Mesh(
    new THREE.ExtrudeGeometry(backFlangeShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.007,
      bevelSegments: 2,
      curveSegments: 12,
    }),
    chromeMat
  );
  staplePlate.position.set(0, 0.0, 0.0);
  staplePlate.renderOrder = 1;
  haspBaseGroup.add(staplePlate);

  // Khoen dây chrome hình OVAL ĐỨNG (x=0, dọc theo trục Y nhô ra +Z) để móc hồng ổ khóa luồn ngang chuẩn ảnh 1
  const stapleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.062, 0.0),
    new THREE.Vector3(0, 0.068, 0.145),
    new THREE.Vector3(0, 0.0, 0.214),
    new THREE.Vector3(0, -0.068, 0.145),
    new THREE.Vector3(0, -0.062, 0.0),
  ]);
  const stapleLoop = new THREE.Mesh(new THREE.TubeGeometry(stapleCurve, 22, 0.027, 12, false), chromeMat);
  stapleLoop.renderOrder = 1;
  haspBaseGroup.add(stapleLoop);

  /* --- D. Nắp Rương Thiếc Dập Hoa Hạnh Nhân Bo Vòm Liền Mạch --- */
  const lidW = W + 0.04;
  const lidD = D + 0.04;
  const lidR = R + 0.02;

  const lidPivot = new THREE.Group();
  lidPivot.name = "chestLidPivot";
  lidPivot.position.set(0, baseTopY + 0.02, -lidD * 0.5);
  root.add(lidPivot);

  const lidCenterZ = lidD * 0.5;

  // Mặt nắp trên có vai bo cong gọn chuẩn thiếc dập: Group 0 (mặt phẳng trên) dùng lidTopMat,
  // Group 1 (vành vát bo cong xung quanh) dùng lidSkirtMat với UV chu vi 1:1 -> 0 sọc kéo giãn UV!
  const lidTopShape = createRoundedRectShape(lidW, lidD, lidR);
  const lidTopGeo = new THREE.ExtrudeGeometry(lidTopShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.026,
    bevelSegments: 3,
    curveSegments: 14,
  });
  lidTopGeo.rotateX(-Math.PI * 0.5);
  {
    const p = lidTopGeo.attributes.position;
    const uv = lidTopGeo.attributes.uv;
    const outerW = lidW + 0.052;
    const outerD = lidD + 0.052;
    const outerHW = outerW * 0.5;
    const outerHD = outerD * 0.5;
    const yMin = -0.026;
    const yMax = 0.038;

    for (const grp of lidTopGeo.groups) {
      const end = grp.start + grp.count;
      if (grp.materialIndex === 0) {
        // Mặt phẳng nắp trên: chiếu phẳng 1:1 vào bức tranh Hoa Hạnh Nhân
        for (let i = grp.start; i < end; i++) {
          const u = clamp((p.getX(i) + lidW * 0.5) / lidW, 0, 1);
          const v = clamp(1 - (p.getZ(i) + lidD * 0.5) / lidD, 0, 1);
          uv.setXY(i, u, v);
        }
      } else {
        // Vành vát bo cong quanh viền nắp: nối liền mượt vào mép trên của dải váy nắp (v = 0.84 -> 1.0)
        for (let i = grp.start; i < end; i++) {
          const u = perimeterU(p.getX(i), p.getZ(i), outerHW, outerHD);
          const vy = clamp((p.getY(i) - yMin) / (yMax - yMin), 0, 1);
          uv.setXY(i, u, 0.84 + vy * 0.16);
        }
      }
    }
  }
  const lidTopMesh = new THREE.Mesh(lidTopGeo, [lidTopMat, lidSkirtMat]);
  lidTopMesh.position.set(0, 0.120, lidCenterZ);
  lidTopMesh.renderOrder = 1;
  lidTopMesh.userData.colorSampler = textures.almondLid.sampler;
  lidPivot.add(lidTopMesh);

  // Dải váy nắp bao quanh — khớp khít kích thước ngoài lidTopMesh (lidW + 0.052) & nối liền mạch dải UV v = 0.0 -> 0.86
  const skirtOuterW = lidW + 0.036;
  const skirtOuterD = lidD + 0.036;
  const skirtShape = createRoundedRectShape(skirtOuterW, skirtOuterD, lidR + 0.018);
  skirtShape.holes.push(createRoundedRectHole(lidW - 0.06, lidD - 0.06, Math.max(0.08, lidR - 0.03)));
  const skirtGeo = new THREE.ExtrudeGeometry(skirtShape, {
    depth: LH,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 14,
  });
  skirtGeo.rotateX(-Math.PI * 0.5);
  {
    const p = skirtGeo.attributes.position;
    const uv = skirtGeo.attributes.uv;
    const hw = (skirtOuterW + 0.016) * 0.5;
    const hd = (skirtOuterD + 0.016) * 0.5;
    for (let i = 0; i < p.count; i++) {
      const u = perimeterU(p.getX(i), p.getZ(i), hw, hd);
      const v = clamp(p.getY(i) / LH, 0, 1) * 0.86;
      uv.setXY(i, u, v);
    }
  }
  const skirtMesh = new THREE.Mesh(skirtGeo, lidSkirtMat);
  skirtMesh.position.set(0, 0.122 - LH, lidCenterZ);
  skirtMesh.renderOrder = 1;
  skirtMesh.userData.colorSampler = textures.lidSkirt.sampler;
  lidPivot.add(skirtMesh);

  // Mặt trong nắp hộp thiếc bạc satin (đặt ở y=0.075 < đáy lidTopMesh y=0.094 -> hiển thị mặt thiếc bạc sạch đẹp khi mở nắp)
  const lidUnderShape = createRoundedRectShape(lidW - 0.08, lidD - 0.08, Math.max(0.08, lidR - 0.04));
  const lidUnderGeo = new THREE.ShapeGeometry(lidUnderShape, 10);
  lidUnderGeo.rotateX(Math.PI * 0.5);
  const lidUnderMesh = new THREE.Mesh(lidUnderGeo, lidUnderMat);
  lidUnderMesh.position.set(0, 0.075, lidCenterZ);
  lidUnderMesh.renderOrder = 1;
  lidPivot.add(lidUnderMesh);

  // Bản lề sau ánh chrome mảnh
  const hingeGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.34, 10);
  hingeGeo.rotateZ(Math.PI * 0.5);
  [-1.08, 1.08].forEach((hx) => {
    const h = new THREE.Mesh(hingeGeo, chromeMat);
    h.position.set(hx, -0.02, 0.0);
    h.renderOrder = 1;
    lidPivot.add(h);
  });

  /* --- E. Cụm Chốt Khóa Chrome Khiên 2 Tai + 2 Đinh Tán Lớn + Bản Lề 3 Đốt Piano + Lá Mây 3 Thùy --- */
  const haspLidGroup = new THREE.Group();
  haspLidGroup.name = "chestHasp";
  haspLidGroup.position.set(0, -0.145, lidD + 0.032);
  lidPivot.add(haspLidGroup);

  // Đế trên dạng khiên vòm 2 tai tròn ôm 2 đinh tán gương (khớp 1:1 ảnh cận cảnh 1)
  const archShape = new THREE.Shape();
  archShape.moveTo(-0.165, 0.0);
  archShape.lineTo(0.165, 0.0);
  archShape.bezierCurveTo(0.245, 0.02, 0.275, 0.09, 0.250, 0.165);
  archShape.bezierCurveTo(0.225, 0.235, 0.125, 0.255, 0.0, 0.255);
  archShape.bezierCurveTo(-0.125, 0.255, -0.225, 0.235, -0.250, 0.165);
  archShape.bezierCurveTo(-0.275, 0.09, -0.245, 0.02, -0.165, 0.0);
  archShape.closePath();

  const haspTopGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 0.030,
    bevelEnabled: true,
    bevelThickness: 0.013,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 16,
  });
  const haspTopPlate = new THREE.Mesh(haspTopGeo, chromeMat);
  haspTopPlate.position.set(0, 0.0, -0.008);
  haspTopPlate.renderOrder = 1;
  haspLidGroup.add(haspTopPlate);

  // 2 đinh tán vòm bán cầu chrome lớn đặt trong 2 tai bo tròn chuẩn ảnh 1
  const rivetGeo = new THREE.SphereGeometry(0.044, 14, 10, 0, TAU, 0, Math.PI * 0.56);
  rivetGeo.rotateX(Math.PI * 0.5);
  [-0.162, 0.162].forEach((rx) => {
    const rv = new THREE.Mesh(rivetGeo, chromeMat);
    rv.position.set(rx, 0.118, 0.032);
    rv.renderOrder = 1;
    haspLidGroup.add(rv);
  });

  // Bản lề 3 đốt piano cài khớp thật: 2 đốt ngoài cố định trên đế + chốt trục tối bên trong + đốt giữa xoay theo lá mây!
  const outerKnuckleGeo = new THREE.CylinderGeometry(0.033, 0.033, 0.084, 14);
  outerKnuckleGeo.rotateZ(Math.PI * 0.5);
  const haspKnuckleL = new THREE.Mesh(outerKnuckleGeo, chromeMat);
  haspKnuckleL.position.set(-0.118, -0.016, 0.024);
  haspKnuckleL.renderOrder = 1;
  haspLidGroup.add(haspKnuckleL);

  const haspKnuckleR = new THREE.Mesh(outerKnuckleGeo, chromeMat);
  haspKnuckleR.position.set(0.118, -0.016, 0.024);
  haspKnuckleR.renderOrder = 1;
  haspLidGroup.add(haspKnuckleR);

  const hingePinGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.33, 10);
  hingePinGeo.rotateZ(Math.PI * 0.5);
  const hingePinMesh = new THREE.Mesh(hingePinGeo, chromeDarkMat);
  hingePinMesh.position.set(0, -0.016, 0.024);
  hingePinMesh.renderOrder = 1;
  haspLidGroup.add(hingePinMesh);

  // Pivot lá chốt mây 3 thùy (chứa luôn đốt bản lề giữa để xoay đồng bộ chuẩn cơ khí!)
  const haspFlapPivot = new THREE.Group();
  haspFlapPivot.name = "chestHaspFlapPivot";
  haspFlapPivot.position.set(0, -0.016, 0.024);
  haspLidGroup.add(haspFlapPivot);

  const midKnuckleGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.136, 14);
  midKnuckleGeo.rotateZ(Math.PI * 0.5);
  const haspKnuckle = new THREE.Mesh(midKnuckleGeo, chromeMat);
  haspKnuckle.position.set(0, 0, 0);
  haspKnuckle.renderOrder = 1;
  haspFlapPivot.add(haspKnuckle);

  const cloudShape = new THREE.Shape();
  cloudShape.moveTo(-0.085, 0.0);
  cloudShape.bezierCurveTo(-0.13, -0.05, -0.275, -0.085, -0.265, -0.19);
  cloudShape.bezierCurveTo(-0.255, -0.265, -0.155, -0.28, -0.11, -0.275);
  cloudShape.bezierCurveTo(-0.075, -0.345, 0.075, -0.345, 0.11, -0.275);
  cloudShape.bezierCurveTo(0.155, -0.28, 0.255, -0.265, 0.265, -0.19);
  cloudShape.bezierCurveTo(0.275, -0.085, 0.13, -0.05, 0.085, 0.0);
  cloudShape.closePath();

  const slotHole = new THREE.Path();
  slotHole.absellipse(0, -0.175, 0.052, 0.095, 0, TAU, true, 0);
  cloudShape.holes.push(slotHole);

  const cloudGeo = new THREE.ExtrudeGeometry(cloudShape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.011,
    bevelSegments: 2,
    curveSegments: 16,
  });
  const cloudMesh = new THREE.Mesh(cloudGeo, chromeMat);
  cloudMesh.position.set(0, -0.012, -0.014);
  cloudMesh.renderOrder = 1;
  haspFlapPivot.add(cloudMesh);

  return {
    root,
    baseGroup,
    lidPivot,
    haspLidGroup,
    haspFlapPivot,
    haspBaseGroup,
    floorShadowMat,
    innerGlowMat,
    plumeMat,
    brassRimMat,
    lidUnderMat,
    chestMaterials,
    sampleGroups: {
      base: [baseWallMesh, bottomPlateMesh, rimMesh],
      lid: [lidTopMesh, skirtMesh],
      hasp: [haspTopPlate, haspKnuckle, cloudMesh, stapleLoop],
    },
    setSolidOpacity(alpha) {
      const a = clamp(alpha, 0, 1);
      const visible = a > 0.004;
      baseGroup.visible = visible;
      lidPivot.visible = visible;
      haspBaseGroup.visible = visible;
      floorShadow.visible = visible;
      const dw = a > 0.42;
      for (const m of chestMaterials) {
        m.opacity = a;
        m.depthWrite = dw;
      }
      floorShadowMat.opacity = a * 0.92;
    },
  };
}

/* ==========================================================================
   3. Ổ Khóa Hồng Phấn "tree" 3D Chuẩn Ảnh 1 & 2 (Cơ Chế Cổng Xanh Gập Kiểu Carabiner!)
      - Thân hồng đúc bóng khoét rãnh hõm chữ C sâu bên hông trái ôm nút bấm cò xanh cong
      - Gọng móc chữ U hồng CỐ ĐỊNH liền khối trên vai phải, đầu trái cắt vát tạo khe mở
      - Thanh chốt xanh xoay bản lề (`blueGatePivot`) gập nghiêng -36° vào trong lòng chữ U khi nhấn nút xanh!
      - 3 bánh xe KIM LOẠI BẠC CHROME khắc số tối + 2 đoạn gân căn hàng nổi ngang trên thân hồng
   ========================================================================== */
export function createPadlockAssembly(textures) {
  const { depth: D, baseBottomY } = CHEST_DIMS;

  // Treo sao cho vòm móc hồng luồn ngang chính xác qua lòng khoen dây chrome OVAL ĐỨNG
  const restPos = new THREE.Vector3(0, 0.118, D * 0.5 + 0.145);
  const pendulumPivot = new THREE.Group();
  pendulumPivot.name = "padlockPendulum";
  pendulumPivot.position.copy(restPos);
  pendulumPivot.scale.setScalar(0.84);

  const padlockMaterials = [];
  const registerMat = (mat) => {
    mat.transparent = true;
    mat.opacity = 0;
    mat.depthWrite = false;
    padlockMaterials.push(mat);
    return mat;
  };

  const pinkSatinMat = registerMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf7c3dc,
      metalness: 0.06,
      roughness: 0.26,
      clearcoat: 0.56,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.28,
    })
  );

  const pinkFaceMat = registerMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.padlockFace.texture,
      metalness: 0.06,
      roughness: 0.28,
      clearcoat: 0.52,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.24,
    })
  );

  const pinkShackleMat = registerMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf8c6de,
      metalness: 0.10,
      roughness: 0.24,
      clearcoat: 0.58,
      clearcoatRoughness: 0.15,
      envMapIntensity: 1.35,
    })
  );

  // Xanh da trời pastel đúc bóng cho cả nút bấm cong bên trái lẫn thanh cổng chốt gập phía trên
  const skyBlueMat = registerMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x82cff2,
      metalness: 0.08,
      roughness: 0.26,
      clearcoat: 0.48,
      clearcoatRoughness: 0.18,
      emissive: new THREE.Color(0x1f76a2),
      emissiveIntensity: 0.0,
      envMapIntensity: 1.28,
    })
  );

  const bezelMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x161418,
      metalness: 0.35,
      roughness: 0.55,
    })
  );

  const bodyGroup = new THREE.Group();
  bodyGroup.name = "padlockBodyGroup";
  pendulumPivot.add(bodyGroup);

  const bw = 0.88;
  const bh = 0.78;
  const bd = 0.22;
  const yTop = -0.30;
  const yBot = yTop - bh;
  const latchY = yTop - bh * 0.49;

  /* --- A. Gọng móc chữ U hồng CỐ ĐỊNH liền khối trên vai phải (dừng cắt vát sắc bên trái tạo khe mở) --- */
  const fixedHookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.218, -0.045, 0),
    new THREE.Vector3(-0.182, 0.048, 0),
    new THREE.Vector3(-0.095, 0.105, 0),
    new THREE.Vector3(0.015, 0.115, 0),
    new THREE.Vector3(0.135, 0.085, 0),
    new THREE.Vector3(0.215, -0.020, 0),
    new THREE.Vector3(0.236, -0.185, 0),
    new THREE.Vector3(0.236, -0.355, 0),
  ]);
  const fixedHookMesh = new THREE.Mesh(
    new THREE.TubeGeometry(fixedHookCurve, 28, 0.056, 12, false),
    pinkShackleMat
  );
  fixedHookMesh.renderOrder = 1;
  bodyGroup.add(fixedHookMesh);

  // Nắp cắt vát phẳng ở đầu mút trái của móc hồng (khớp khít mặt đầu thanh cổng xanh khi đóng)
  const hookTipCap = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.014, 12), pinkShackleMat);
  hookTipCap.position.set(-0.218, -0.045, 0);
  hookTipCap.rotation.z = -0.34;
  hookTipCap.renderOrder = 1;
  bodyGroup.add(hookTipCap);

  // Cổ nối mềm ở gốc phải nơi móc hồng liền khối vào vai phải thân khóa
  const rightCollarBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.084, 0.06, 14), pinkSatinMat);
  rightCollarBoss.position.set(0.236, yTop + 0.012, 0);
  rightCollarBoss.renderOrder = 1;
  bodyGroup.add(rightCollarBoss);

  /* --- B. Cổng Chốt Xanh Xoay Bản Lề Vào Trong Kiểu Carabiner (`blueGatePivot`, y hệt ảnh 2!) --- */
  const leftGateRecess = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.022, 16), bezelMat);
  leftGateRecess.position.set(-0.232, yTop + 0.004, 0);
  leftGateRecess.renderOrder = 1;
  bodyGroup.add(leftGateRecess);

  const blueGatePivot = new THREE.Group();
  blueGatePivot.name = "padlockBlueGatePivot";
  blueGatePivot.position.set(-0.232, yTop - 0.005, 0);
  bodyGroup.add(blueGatePivot);

  // Khớp cầu đế tròn xanh nhạt nhô khỏi hốc vai trái (rất rõ trên ảnh chụp thực tế số 2!)
  const gateKnuckleMesh = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 10), skyBlueMat);
  gateKnuckleMesh.position.set(0, 0.012, 0);
  gateKnuckleMesh.scale.set(1.05, 0.82, 0.92);
  gateKnuckleMesh.renderOrder = 1;
  blueGatePivot.add(gateKnuckleMesh);

  // Thanh chốt xanh thuôn nhẹ hơi vát đầu trên (đóng khít vào đầu móc hồng ở rotZ=0, gập vào trong -36° khi mở!)
  const gatePostMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.058, 0.278, 14), skyBlueMat);
  gatePostMesh.position.set(0.008, 0.142, 0);
  gatePostMesh.rotation.z = -0.055;
  gatePostMesh.renderOrder = 1;
  blueGatePivot.add(gatePostMesh);

  // Neo tọa độ thế giới ngay đúng khe mở giữa đầu móc hồng & cổng xanh (cho tia lửa phụt chuẩn vị trí!)
  const gateGapAnchor = new THREE.Object3D();
  gateGapAnchor.position.set(-0.215, -0.045, 0);
  bodyGroup.add(gateGapAnchor);

  /* --- C. Thân Ổ Khóa Hồng Phấn Có Hõm Cong Chữ C Sâu Bên Trái (khớp 1:1 ảnh 2!) --- */
  const lockShape = new THREE.Shape();
  // Vai trên trái -> rãnh võng giữa -> vai trên phải
  lockShape.moveTo(-bw * 0.5, yTop - 0.14);
  lockShape.quadraticCurveTo(-bw * 0.5, yTop, -bw * 0.34, yTop);
  lockShape.quadraticCurveTo(-bw * 0.19, yTop, -bw * 0.12, yTop - 0.032);
  lockShape.quadraticCurveTo(0.02, yTop - 0.052, bw * 0.14, yTop - 0.032);
  lockShape.quadraticCurveTo(bw * 0.22, yTop, bw * 0.35, yTop);
  lockShape.quadraticCurveTo(bw * 0.5, yTop, bw * 0.5, yTop - 0.14);
  // Thành phải & đáy bo tròn mềm
  lockShape.lineTo(bw * 0.5, yBot + 0.16);
  lockShape.quadraticCurveTo(bw * 0.5, yBot, bw * 0.33, yBot);
  lockShape.lineTo(-bw * 0.31, yBot);
  lockShape.quadraticCurveTo(-bw * 0.48, yBot, -bw * 0.49, yBot + 0.13);
  // Gờ mấu dưới ôm nút xanh -> hõm cong chữ C sâu bên hông trái -> gờ mấu trên ôm nút xanh!
  lockShape.quadraticCurveTo(-bw * 0.50, latchY - 0.19, -bw * 0.425, latchY - 0.165);
  lockShape.bezierCurveTo(-bw * 0.375, latchY - 0.12, -bw * 0.375, latchY + 0.12, -bw * 0.425, latchY + 0.165);
  lockShape.quadraticCurveTo(-bw * 0.50, latchY + 0.19, -bw * 0.5, yTop - 0.14);
  lockShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(lockShape, {
    depth: bd,
    bevelEnabled: true,
    bevelThickness: 0.042,
    bevelSize: 0.038,
    bevelSegments: 3,
    curveSegments: 16,
  });
  bodyGeo.translate(0, 0, -bd * 0.5);

  {
    const p = bodyGeo.attributes.position;
    const uv = bodyGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const u = clamp((p.getX(i) + bw * 0.5) / bw, 0, 1);
      const v = clamp((p.getY(i) - yBot) / bh, 0, 1);
      uv.setXY(i, u, v);
    }
  }
  const bodyMesh = new THREE.Mesh(bodyGeo, [pinkFaceMat, pinkSatinMat]);
  bodyMesh.renderOrder = 1;
  bodyMesh.userData.colorSampler = textures.padlockFace.sampler;
  bodyGroup.add(bodyMesh);

  // Hốc khe tối nằm sâu bên trong lòng hõm chữ C (lộ rõ khi cò xanh bị ấn lún)
  const latchSlotMesh = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.30, 0.14), bezelMat);
  latchSlotMesh.position.set(-bw * 0.415, latchY, 0);
  latchSlotMesh.renderOrder = 1;
  bodyGroup.add(latchSlotMesh);

  // Cò bấm cong màu xanh da trời nằm gọn trong hõm chữ C bên trái (dạng bán nguyệt bo tròn giống ảnh 1!)
  const trigShape = new THREE.Shape();
  trigShape.moveTo(0.045, -0.155);
  trigShape.lineTo(-0.015, -0.155);
  trigShape.bezierCurveTo(-0.072, -0.145, -0.088, -0.075, -0.088, 0.0);
  trigShape.bezierCurveTo(-0.088, 0.075, -0.072, 0.145, -0.015, 0.155);
  trigShape.lineTo(0.045, 0.155);
  trigShape.closePath();
  const trigGeo = new THREE.ExtrudeGeometry(trigShape, {
    depth: 0.135,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 14,
  });
  trigGeo.translate(0, 0, -0.0675);

  const latchRestX = -bw * 0.445;
  const latchMesh = new THREE.Mesh(trigGeo, skyBlueMat);
  latchMesh.position.set(latchRestX, latchY, 0);
  latchMesh.renderOrder = 1;
  bodyGroup.add(latchMesh);

  // Vòng sáng chạm tiếp lực vàng đồng mảnh ôm mép ngoài nút bấm xanh khi ấn
  const pressCueMat = new THREE.MeshBasicMaterial({
    color: 0xffe4a8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const pressCueMesh = new THREE.Mesh(new THREE.RingGeometry(0.075, 0.115, 24), pressCueMat);
  pressCueMesh.rotation.y = Math.PI * 0.5;
  pressCueMesh.position.set(latchRestX - 0.115, latchY, 0);
  pressCueMesh.renderOrder = 3;
  bodyGroup.add(pressCueMesh);

  /* --- D. 3 Ô Bánh Xe Kim Loại Bạc Chrome + Đường Gân Căn Hàng Dập Nổi Ngang --- */
  const dialGroup = new THREE.Group();
  dialGroup.name = "padlockDials";
  bodyGroup.add(dialGroup);

  const dialXs = [0.032, 0.172, 0.312];
  const dialY = yTop - bh * 0.49;
  const dialZ = bd * 0.5 + 0.034;

  const dialWheels = [];
  const dialMaterials = [];

  for (let i = 0; i < 3; i++) {
    const wx = dialXs[i];
    // Khung khe cửa sổ tối ôm sát mép mặt hồng (cao 0.264 -> bánh xe r=0.156 lấp đầy >92% chiều cao ô giống ảnh thật!)
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.264, 0.018), bezelMat);
    frame.position.set(wx, dialY, dialZ + 0.002);
    frame.renderOrder = 1;
    dialGroup.add(frame);

    const wheelGeo = new THREE.CylinderGeometry(0.156, 0.156, 0.090, 32, 1, false);
    wheelGeo.rotateY(Math.PI);
    wheelGeo.rotateZ(-Math.PI * 0.5);
    const wUv = wheelGeo.attributes.uv;
    for (let k = 0; k < wUv.count; k++) {
      const oldU = wUv.getX(k);
      const oldV = wUv.getY(k);
      wUv.setXY(k, oldV, 1 - oldU);
    }

    // Bánh xe bạc satin-chrome cân bằng phản xạ để chữ số khắc tối luôn rõ nét ở mọi góc nhìn
    const wheelMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.dialWheel.texture,
        metalness: 0.56,
        roughness: 0.34,
        emissive: new THREE.Color(0xffd27a),
        emissiveIntensity: 0.0,
        envMapIntensity: 1.18,
      })
    );
    dialMaterials.push(wheelMat);

    // Tâm trụ tại z=0.058 (đỉnh nhô ra +0.214, đáy sau -0.098 nằm gọn trong thân -0.152) -> hiện trọn 3 nấc số 2-3-4!
    const wheelMesh = new THREE.Mesh(wheelGeo, wheelMat);
    wheelMesh.position.set(wx, dialY, 0.058);
    wheelMesh.renderOrder = 1;
    dialGroup.add(wheelMesh);
    dialWheels.push(wheelMesh);
  }

  // Hai đoạn gân căn hàng dập nổi nằm ngang ngay giữa cầu hồng ngăn cách các ô số (chi tiết thật trên ảnh 2!)
  const ridgeGeo = new THREE.BoxGeometry(0.044, 0.013, 0.016);
  [0.102, 0.242].forEach((rx) => {
    const ridge = new THREE.Mesh(ridgeGeo, pinkSatinMat);
    ridge.position.set(rx, dialY, dialZ + 0.012);
    ridge.renderOrder = 1;
    bodyGroup.add(ridge);
  });

  const alignGlintMat = new THREE.MeshBasicMaterial({
    color: 0xffe8b0,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const alignGlintMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.016), alignGlintMat);
  alignGlintMesh.position.set(0.172, dialY, 0.220);
  alignGlintMesh.renderOrder = 3;
  bodyGroup.add(alignGlintMesh);

  // Bóng tiếp xúc riêng trên mặt bàn cho ổ khóa sau khi tháo ra đặt bên cạnh rương
  const tableShadowMat = new THREE.MeshBasicMaterial({
    map: textures.floorShadow,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const tableShadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.30, 1.05), tableShadowMat);
  tableShadowMesh.rotation.x = -Math.PI * 0.5;
  tableShadowMesh.position.set(1.22, baseBottomY - 0.01, D * 0.5 + 0.72);
  tableShadowMesh.visible = false;

  return {
    pendulumPivot,
    blueGatePivot,
    bodyGroup,
    gateGapAnchor,
    latchMesh,
    skyBlueMat,
    pressCueMesh,
    pressCueMat,
    alignGlintMesh,
    alignGlintMat,
    tableShadowMesh,
    tableShadowMat,
    dialWheels,
    dialMaterials,
    padlockMaterials,
    restPos,
    latchRestX,
    latchY,
    sampleGroups: {
      shackle: [fixedHookMesh, gateKnuckleMesh, gatePostMesh],
      body: [bodyMesh],
      dials: [latchMesh, ...dialGroup.children],
    },
    setDigit(idx, digitPos) {
      const wheel = dialWheels[idx];
      if (!wheel) return;
      const oldU = (((digitPos % 10) + 10) % 10 + 0.5) / 10;
      wheel.rotation.x = -(oldU - 0.5) * TAU;
    },
    setSolidOpacity(alpha) {
      const a = clamp(alpha, 0, 1);
      const visible = a > 0.004;
      pendulumPivot.visible = visible;
      const dw = a > 0.42;
      for (const m of padlockMaterials) {
        m.opacity = a;
        m.depthWrite = dw;
      }
    },
  };
}

/* ==========================================================================
   4. Cánh Hoa Hạnh Nhân 3D (InstancedMesh — 1 Draw Call)
   ========================================================================== */
export function createInstancedAlmondPetals(count, rng) {
  const petalShape = new THREE.Shape();
  petalShape.moveTo(-0.09, 0);
  petalShape.bezierCurveTo(-0.04, -0.075, 0.065, -0.06, 0.095, 0);
  petalShape.bezierCurveTo(0.065, 0.06, -0.04, 0.075, -0.09, 0);

  const geo = new THREE.ShapeGeometry(petalShape, 6);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    p.setZ(i, (x * x + y * y) * 1.4);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.05,
    emissive: new THREE.Color(0x523928),
    emissiveIntensity: 0.22,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  inst.frustumCulled = false;
  inst.renderOrder = 2;

  const colIvory = new THREE.Color(0xfff6e5);
  const colBlush = new THREE.Color(0xf7cad4);
  const states = [];

  for (let i = 0; i < count; i++) {
    inst.setColorAt(i, rng() < 0.46 ? colBlush : colIvory);
    states.push({
      x0: randRange(rng, -1.45, 1.45),
      z0: randRange(rng, -0.75, 0.85),
      phase: randRange(rng, 0, 1),
      speed: randRange(rng, 0.14, 0.26),
      swayAmp: randRange(rng, 0.22, 0.58),
      swayFreq: randRange(rng, 1.1, 2.2),
      rotX: randRange(rng, 0, TAU),
      rotY: randRange(rng, 0, TAU),
      rotZ: randRange(rng, 0, TAU),
      vRotX: randRange(rng, -1.6, 1.6),
      vRotY: randRange(rng, -1.3, 1.3),
      vRotZ: randRange(rng, -1.2, 1.2),
      scale: randRange(rng, 0.72, 1.35),
    });
  }
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

  const dummy = new THREE.Object3D();

  return {
    mesh: inst,
    material: mat,
    update(t, openFactor) {
      mat.opacity = clamp(openFactor * 0.92, 0, 0.92);
      inst.visible = openFactor > 0.01;
      if (!inst.visible) return;

      for (let i = 0; i < states.length; i++) {
        const s = states[i];
        const life = (s.phase + t * s.speed) % 1;
        const rise = life * 3.85;
        const env = Math.sin(life * Math.PI);
        const px = s.x0 + Math.sin(t * s.swayFreq + s.phase * TAU) * s.swayAmp;
        const py = 0.28 + rise;
        const pz = s.z0 + Math.cos(t * (s.swayFreq * 0.8) + s.phase * TAU) * s.swayAmp * 0.65;

        dummy.position.set(px, py, pz);
        dummy.rotation.set(s.rotX + t * s.vRotX, s.rotY + t * s.vRotY, s.rotZ + t * s.vRotZ);
        dummy.scale.setScalar(s.scale * (0.45 + 0.55 * env) * clamp(openFactor * 1.2, 0, 1));
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ==========================================================================
   5. Bộ Lấy Mẫu Bề Mặt 3D (Trả về riêng morphGeo + sparkGeo + ambientGeo)
   ========================================================================== */
function sampleMeshesUniform(meshes, count, rng, rootInvMatrix) {
  const triangles = [];
  let totalArea = 0;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const cross = new THREE.Vector3();
  const matWorld = new THREE.Matrix4();

  for (const mesh of meshes) {
    if (!mesh || !mesh.isMesh || !mesh.geometry) continue;
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    if (!pos) continue;
    const uv = geo.attributes.uv;
    const index = geo.index;

    matWorld.multiplyMatrices(rootInvMatrix, mesh.matrixWorld);

    const mat0 = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const fallbackColor = mat0 && mat0.color ? mat0.color.clone() : new THREE.Color(0xe6d3b0);
    const sampler = mesh.userData?.colorSampler || null;
    const isMultiLid = Array.isArray(mesh.material) && mesh.material.length > 1;

    const triCount = index ? index.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      vA.fromBufferAttribute(pos, i0).applyMatrix4(matWorld);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(matWorld);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(matWorld);

      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      cross.crossVectors(e1, e2);
      const area = cross.length() * 0.5;
      if (area <= 1e-7) continue;

      const normal = cross.clone().normalize();
      const useSampler =
        Boolean(sampler && uv) &&
        (!isMultiLid || Math.abs(normal.y) > 0.35 || Math.abs(normal.z) > 0.35);

      totalArea += area;
      triangles.push({
        cumArea: totalArea,
        a: vA.clone(),
        b: vB.clone(),
        c: vC.clone(),
        normal,
        uvA: uv ? [uv.getX(i0), uv.getY(i0)] : [0.5, 0.5],
        uvB: uv ? [uv.getX(i1), uv.getY(i1)] : [0.5, 0.5],
        uvC: uv ? [uv.getX(i2), uv.getY(i2)] : [0.5, 0.5],
        sampler: useSampler ? sampler : null,
        fallbackColor,
      });
    }
  }

  const results = [];
  if (!triangles.length || totalArea <= 0) return results;

  const tmpColor = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const target = rng() * totalArea;
    let lo = 0;
    let hi = triangles.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (triangles[mid].cumArea < target) lo = mid + 1;
      else hi = mid;
    }
    const tri = triangles[lo];

    let r1 = rng();
    let r2 = rng();
    if (r1 + r2 > 1) {
      r1 = 1 - r1;
      r2 = 1 - r2;
    }
    const r0 = 1 - r1 - r2;

    const px = tri.a.x * r0 + tri.b.x * r1 + tri.c.x * r2 + tri.normal.x * 0.008;
    const py = tri.a.y * r0 + tri.b.y * r1 + tri.c.y * r2 + tri.normal.y * 0.008;
    const pz = tri.a.z * r0 + tri.b.z * r1 + tri.c.z * r2 + tri.normal.z * 0.008;

    if (tri.sampler) {
      const u = tri.uvA[0] * r0 + tri.uvB[0] * r1 + tri.uvC[0] * r2;
      const v = tri.uvA[1] * r0 + tri.uvB[1] * r1 + tri.uvC[1] * r2;
      tri.sampler(u, v, tmpColor);
    } else {
      tmpColor.copy(tri.fallbackColor);
    }

    // Nâng nhẹ sắc đen than thân rương lúc còn ở dạng hạt để khối rương sáng rõ trên nền tối
    const lum = tmpColor.r * 0.299 + tmpColor.g * 0.587 + tmpColor.b * 0.114;
    let cr = tmpColor.r;
    let cg = tmpColor.g;
    let cb = tmpColor.b;
    if (lum < 0.10) {
      cr = cr * 1.4 + 0.135;
      cg = cg * 1.4 + 0.132;
      cb = cb * 1.4 + 0.145;
    }

    results.push({ x: px, y: py, z: pz, r: cr, g: cg, b: cb });
  }

  return results;
}

export function buildFinaleParticleSystems({
  morphCount,
  sparkCount,
  ambientCount = 220,
  bookW,
  bookH,
  bookT = 0.28,
  bookTextures,
  chest,
  padlock,
  dateText = "15 - 12 - 2009",
  seed = 20261215,
}) {
  const rng = createRng(seed);

  chest.root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(chest.root.matrixWorld).invert();

  const nBase = Math.round(morphCount * 0.30);
  const nLid = Math.round(morphCount * 0.38);
  const nHasp = Math.round(morphCount * 0.09);
  const nLockTotal = Math.max(0, morphCount - nBase - nLid - nHasp);

  const nLockShackle = Math.round(nLockTotal * 0.25);
  const nLockBody = Math.round(nLockTotal * 0.53);
  const nLockDials = Math.max(0, nLockTotal - nLockShackle - nLockBody);

  const basePts = sampleMeshesUniform(chest.sampleGroups.base, nBase, rng, rootInv);
  const lidPts = sampleMeshesUniform(chest.sampleGroups.lid, nLid, rng, rootInv);
  const haspPts = sampleMeshesUniform(chest.sampleGroups.hasp, nHasp, rng, rootInv);
  const shacklePts = sampleMeshesUniform(padlock.sampleGroups.shackle, nLockShackle, rng, rootInv);
  const bodyPts = sampleMeshesUniform(padlock.sampleGroups.body, nLockBody, rng, rootInv);
  const dialPts = sampleMeshesUniform(padlock.sampleGroups.dials, nLockDials, rng, rootInv);

  const targets = [];

  for (const p of basePts) {
    const hNorm = clamp((p.y - CHEST_DIMS.baseBottomY) / CHEST_DIMS.baseHeight, 0, 1);
    const edgeBoost = (Math.abs(p.x) > CHEST_DIMS.width * 0.44 || Math.abs(p.z) > CHEST_DIMS.depth * 0.44) ? -0.06 : 0;
    targets.push({
      ...p,
      partId: 0,
      assembleDelay: clamp(hNorm * 0.48 + edgeBoost + randRange(rng, 0, 0.10), 0, 0.58),
      size: randRange(rng, 0.72, 1.24),
    });
  }

  for (const p of lidPts) {
    const xNorm = clamp((p.x + CHEST_DIMS.width * 0.52) / (CHEST_DIMS.width * 1.04), 0, 1);
    const isBlossom = p.r > 0.62 && p.g > 0.58;
    targets.push({
      ...p,
      partId: 1,
      assembleDelay: clamp(0.20 + xNorm * 0.50 + (isBlossom ? 0.12 : 0) + randRange(rng, -0.04, 0.06), 0.18, 0.86),
      size: isBlossom ? randRange(rng, 0.90, 1.38) : randRange(rng, 0.72, 1.20),
    });
  }

  for (const p of haspPts) {
    targets.push({
      ...p,
      partId: 2,
      assembleDelay: clamp(0.62 + randRange(rng, 0, 0.36), 0.60, 0.99),
      size: randRange(rng, 0.78, 1.28),
    });
  }

  for (const p of shacklePts) {
    const arcNorm = clamp((p.x + 0.28) / 0.56, 0, 1);
    targets.push({
      ...p,
      partId: 3,
      assembleDelay: clamp(arcNorm * 0.28 + randRange(rng, 0, 0.06), 0, 0.35),
      size: randRange(rng, 0.74, 1.18),
    });
  }

  for (const p of bodyPts) {
    const topDown = clamp((-0.12 - p.y) / 0.82, 0, 1);
    targets.push({
      ...p,
      partId: 3,
      assembleDelay: clamp(0.24 + topDown * 0.40 + randRange(rng, 0, 0.08), 0.22, 0.74),
      size: randRange(rng, 0.70, 1.16),
    });
  }

  for (const p of dialPts) {
    const xNorm = clamp((p.x + 0.40) / 0.75, 0, 1);
    targets.push({
      ...p,
      partId: 3,
      assembleDelay: clamp(0.58 + xNorm * 0.34 + randRange(rng, 0, 0.08), 0.56, 1.0),
      size: randRange(rng, 0.68, 1.12),
    });
  }

  // Trộn đều danh sách đích Rương/Ổ khóa (Fisher-Yates định danh) để dãy số "15 - 12 - 2009"
  // tan mượt đồng đều từ trái sang phải thành cả dải lụa Rương lẫn dải lụa Ổ khóa hồng!
  const N = targets.length;
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = targets[i];
    targets[i] = targets[j];
    targets[j] = tmp;
  }

  // Lấy mẫu hạt theo TỌA ĐỘ CỤC BỘ trên đủ 6 mặt khối sách 3D (cân đối 360° cho 4 vòng xoay!):
  // 43% Bìa Trước (+Z), 37% Bìa Sau (-Z), 14% Gáy nhũ vàng (-X), 6% 3 cạnh ruột giấy
  const bookSamples = new Array(N);
  const tmpC = new THREE.Color();
  const overhang = bookW * 0.022;
  const pageT = Math.max(0.04, bookT * 0.75);

  for (let i = 0; i < N; i++) {
    const u = rng();
    const v = rng();
    const faceRoll = rng();
    let lx = 0;
    let ly = 0;
    let lz = 0;
    let nx = 0;
    let ny = 0;
    let nz = 1;

    if (faceRoll < 0.43) {
      // Mặt Bìa Trước (+Z)
      lx = (u - 0.5) * bookW;
      ly = (v - 0.5) * bookH;
      lz = bookT * 0.5 + 0.005;
      nx = 0; ny = 0; nz = 1;
      bookTextures.front.sampler(u, v, tmpC);
    } else if (faceRoll < 0.80) {
      // Mặt Bìa Sau (-Z)
      lx = (0.5 - u) * bookW;
      ly = (v - 0.5) * bookH;
      lz = -bookT * 0.5 - 0.005;
      nx = 0; ny = 0; nz = -1;
      bookTextures.back.sampler(u, v, tmpC);
    } else if (faceRoll < 0.94) {
      // Gáy vải buckram ép nhũ vàng (-X)
      lx = -bookW * 0.5 - 0.005;
      ly = (v - 0.5) * bookH;
      lz = (u - 0.5) * bookT;
      nx = -1; ny = 0; nz = 0;
      bookTextures.spine.sampler(u, v, tmpC);
    } else if (faceRoll < 0.972) {
      // Cạnh ruột giấy phải (+X)
      lx = bookW * 0.5 - overhang - rng() * 0.12;
      ly = (v - 0.5) * (bookH - overhang * 2);
      lz = (0.5 - u) * pageT;
      nx = 0.85; ny = 0.18; nz = (rng() - 0.5) * 0.5;
      bookTextures.pageFore.sampler(u, v, tmpC);
    } else if (faceRoll < 0.986) {
      // Cạnh ruột giấy trên (+Y)
      lx = (u - 0.5) * (bookW - overhang) - overhang * 0.5;
      ly = bookH * 0.5 - overhang - rng() * 0.08;
      lz = (v - 0.5) * pageT;
      nx = 0; ny = 0.85; nz = (rng() - 0.5) * 0.5;
      bookTextures.pageTop.sampler(u, v, tmpC);
    } else {
      // Cạnh ruột giấy dưới (-Y)
      lx = (u - 0.5) * (bookW - overhang) - overhang * 0.5;
      ly = -bookH * 0.5 + overhang + rng() * 0.08;
      lz = (0.5 - v) * pageT;
      nx = 0; ny = -0.85; nz = (rng() - 0.5) * 0.5;
      bookTextures.pageTop.sampler(u, v, tmpC);
    }

    const delay = book3DDissolveFieldJS(lx, ly, lz, bookW, bookH, bookT);

    // Nâng nhẹ sắc tối sâu trên bìa để chấm sáng tách nổi rực rỡ trên nền đêm
    const lum = tmpC.r * 0.299 + tmpC.g * 0.587 + tmpC.b * 0.114;
    let cr = tmpC.r;
    let cg = tmpC.g;
    let cb = tmpC.b;
    if (lum < 0.14) {
      cr = cr * 1.45 + 0.16;
      cg = cg * 1.42 + 0.13;
      cb = cb * 1.35 + 0.10;
    }

    bookSamples[i] = {
      x: lx,
      y: ly,
      z: lz,
      nx,
      ny,
      nz,
      r: cr,
      g: cg,
      b: cb,
      dissolveDelay: delay,
    };
  }
  bookSamples.sort((a, b) => (a.dissolveDelay + a.x * 0.015) - (b.dissolveDelay + b.x * 0.015));

  // Sinh Bánh Kem Sinh Nhật 3D hai tầng kèm 5 ngọn nến lung linh & Dãy Số "15 - 12 - 2009" Ngày->Tháng->Năm
  const cakeSamples = sampleBirthdayCake3D(N, rng);
  const dateSamples = sampleDatePointCloud(N, rng, dateText);

  // Ghép nối mượt theo trục ngang X giữa Bánh Kem 3D & "15 - 12 - 2009"
  const cakeOrder = new Array(N);
  const dateOrder = new Array(N);
  for (let i = 0; i < N; i++) {
    cakeOrder[i] = { idx: i, key: cakeSamples[i].x + (rng() - 0.5) * 1.65 };
    dateOrder[i] = { idx: i, key: dateSamples[i].x + (rng() - 0.5) * 1.45 };
  }
  cakeOrder.sort((a, b) => a.key - b.key);
  dateOrder.sort((a, b) => a.key - b.key);

  const pairedCake = new Array(N);
  const pairedDate = new Array(N);
  for (let i = 0; i < N; i++) {
    pairedCake[i] = cakeSamples[cakeOrder[i].idx];
    pairedDate[i] = dateSamples[dateOrder[i].idx];
  }
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tc = pairedCake[i]; pairedCake[i] = pairedCake[j]; pairedCake[j] = tc;
    const td = pairedDate[i]; pairedDate[i] = pairedDate[j]; pairedDate[j] = td;
  }

  // Đóng gói gọn vào 11 Vertex Attributes (~2.2 MB VRAM cho 16k hạt 60fps, 1 draw call!)
  const positions = new Float32Array(N * 3);
  const normals = new Float32Array(N * 3);
  const cakePositions = new Float32Array(N * 3);
  const datePositions = new Float32Array(N * 3);
  const targetPositions = new Float32Array(N * 3);
  const bookColors = new Float32Array(N * 3);
  const cakeColors = new Float32Array(N * 3);
  const targetColors = new Float32Array(N * 3);
  const seeds = new Float32Array(N * 3);
  const metaA = new Float32Array(N * 4); // x=partId, y=dissolveDelay, z=assembleDelay, w=size
  const metaB = new Float32Array(N * 4); // x=cakeDelay, y=cakeLayer, z=dateDelay, w=dateEdgeGlow

  for (let i = 0; i < N; i++) {
    const src = bookSamples[i];
    const ck = pairedCake[i];
    const dat = pairedDate[i];
    const dst = targets[i];
    const i3 = i * 3;
    const i4 = i * 4;

    positions[i3] = src.x; positions[i3 + 1] = src.y; positions[i3 + 2] = src.z;
    normals[i3] = src.nx; normals[i3 + 1] = src.ny; normals[i3 + 2] = src.nz;
    cakePositions[i3] = ck.x; cakePositions[i3 + 1] = ck.y; cakePositions[i3 + 2] = ck.z;
    datePositions[i3] = dat.x; datePositions[i3 + 1] = dat.y; datePositions[i3 + 2] = dat.z;
    targetPositions[i3] = dst.x; targetPositions[i3 + 1] = dst.y; targetPositions[i3 + 2] = dst.z;

    bookColors[i3] = src.r; bookColors[i3 + 1] = src.g; bookColors[i3 + 2] = src.b;
    cakeColors[i3] = ck.r; cakeColors[i3 + 1] = ck.g; cakeColors[i3 + 2] = ck.b;
    targetColors[i3] = dst.r; targetColors[i3 + 1] = dst.g; targetColors[i3 + 2] = dst.b;

    seeds[i3] = rng(); seeds[i3 + 1] = rng(); seeds[i3 + 2] = rng();

    metaA[i4] = dst.partId;
    metaA[i4 + 1] = src.dissolveDelay;
    metaA[i4 + 2] = dst.assembleDelay;
    metaA[i4 + 3] = (dst.size + (ck.size || 1.0)) * 0.5;

    metaB[i4] = ck.delay;
    metaB[i4 + 1] = ck.layer;
    metaB[i4 + 2] = dat.delay;
    metaB[i4 + 3] = dat.edgeGlow;
  }

  const morphGeo = new THREE.BufferGeometry();
  morphGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  morphGeo.setAttribute("aNormal", new THREE.BufferAttribute(normals, 3));
  morphGeo.setAttribute("aCakePos", new THREE.BufferAttribute(cakePositions, 3));
  morphGeo.setAttribute("aDatePos", new THREE.BufferAttribute(datePositions, 3));
  morphGeo.setAttribute("aTargetPos", new THREE.BufferAttribute(targetPositions, 3));
  morphGeo.setAttribute("aBookColor", new THREE.BufferAttribute(bookColors, 3));
  morphGeo.setAttribute("aCakeColor", new THREE.BufferAttribute(cakeColors, 3));
  morphGeo.setAttribute("aTargetColor", new THREE.BufferAttribute(targetColors, 3));
  morphGeo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 3));
  morphGeo.setAttribute("aMetaA", new THREE.BufferAttribute(metaA, 4));
  morphGeo.setAttribute("aMetaB", new THREE.BufferAttribute(metaB, 4));
  morphGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 16);

  /* --- Lớp hạt bụi sao nền siêu nhẹ (140–240 hạt) --- */
  const aPos = new Float32Array(ambientCount * 3);
  const aCol = new Float32Array(ambientCount * 3);
  const aSeed = new Float32Array(ambientCount * 3);
  const aSize = new Float32Array(ambientCount);

  for (let i = 0; i < ambientCount; i++) {
    const i3 = i * 3;
    const ang = rng() * TAU;
    const rad = randRange(rng, 2.4, 6.2);
    aPos[i3] = Math.cos(ang) * rad;
    aPos[i3 + 1] = randRange(rng, -1.8, 3.2);
    aPos[i3 + 2] = Math.sin(ang) * rad * 0.78;
    const isWarm = rng() < 0.70;
    aCol[i3] = isWarm ? 0.98 : 0.66;
    aCol[i3 + 1] = isWarm ? 0.85 : 0.89;
    aCol[i3 + 2] = isWarm ? 0.58 : 0.96;
    aSeed[i3] = rng(); aSeed[i3 + 1] = rng(); aSeed[i3 + 2] = rng();
    aSize[i] = randRange(rng, 0.75, 1.55);
  }

  const ambientGeo = new THREE.BufferGeometry();
  ambientGeo.setAttribute("position", new THREE.BufferAttribute(aPos, 3));
  ambientGeo.setAttribute("aColor", new THREE.BufferAttribute(aCol, 3));
  ambientGeo.setAttribute("aSeed", new THREE.BufferAttribute(aSeed, 3));
  ambientGeo.setAttribute("aSize", new THREE.BufferAttribute(aSize, 1));
  ambientGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 16);

  /* --- Lớp tia sáng dẫn đường, Mũi Tên Sao Băng Nhân Mã (aRole=3) & Tia Phụt Lỗ Khóa --- */
  const sPos = new Float32Array(sparkCount * 3);
  const sTarget = new Float32Array(sparkCount * 3);
  const sCol = new Float32Array(sparkCount * 3);
  const sRole = new Float32Array(sparkCount);
  const sDelay = new Float32Array(sparkCount);
  const sSeed = new Float32Array(sparkCount * 3);
  const sSize = new Float32Array(sparkCount);

  const keyholeAnchor = new THREE.Vector3();
  if (padlock.gateGapAnchor) {
    padlock.gateGapAnchor.getWorldPosition(keyholeAnchor).applyMatrix4(rootInv);
  } else {
    keyholeAnchor.set(-0.18, 0.08, CHEST_DIMS.depth * 0.5 + 0.145);
  }

  for (let i = 0; i < sparkCount; i++) {
    const i3 = i * 3;
    const ratio = i / sparkCount;

    if (ratio < 0.34) {
      // aRole = 0: Tia dẫn từ "15 - 12 - 2009" bay vào hội tụ chiếc rương
      const src = dateSamples[Math.floor(rng() * N)];
      const dstPool = rng() < 0.55 ? lidPts : basePts;
      const dst = dstPool[Math.floor(rng() * dstPool.length)] || { x: 0, y: 0, z: 0 };
      sPos[i3] = src.x; sPos[i3 + 1] = src.y; sPos[i3 + 2] = src.z;
      sTarget[i3] = dst.x; sTarget[i3 + 1] = dst.y; sTarget[i3 + 2] = dst.z;
      const teal = rng() < 0.30;
      sCol[i3] = teal ? 0.58 : 1.0;
      sCol[i3 + 1] = teal ? 0.88 : 0.85;
      sCol[i3 + 2] = teal ? 0.98 : 0.54;
      sRole[i] = 0;
      sDelay[i] = src.delay;
      sSize[i] = randRange(rng, 0.85, 1.85);
    } else if (ratio < 0.56) {
      // aRole = 1: Dải sáng hồng-vàng-lam quấn xoắn ốc tạo ổ khóa hồng
      const dstPool = rng() < 0.35 ? shacklePts : bodyPts;
      const dst = dstPool[Math.floor(rng() * dstPool.length)] || keyholeAnchor;
      sPos[i3] = dst.x; sPos[i3 + 1] = dst.y; sPos[i3 + 2] = dst.z;
      sTarget[i3] = dst.x; sTarget[i3 + 1] = dst.y; sTarget[i3 + 2] = dst.z;
      const roll = rng();
      if (roll < 0.55) { sCol[i3] = 1.0; sCol[i3 + 1] = 0.76; sCol[i3 + 2] = 0.88; }
      else if (roll < 0.82) { sCol[i3] = 1.0; sCol[i3 + 1] = 0.90; sCol[i3 + 2] = 0.64; }
      else { sCol[i3] = 0.55; sCol[i3 + 1] = 0.88; sCol[i3 + 2] = 1.0; }
      sRole[i] = 1;
      sDelay[i] = rng();
      sSize[i] = randRange(rng, 0.9, 1.9);
    } else if (ratio < 0.80) {
      // aRole = 2: Tia lửa phụt lỗ chốt khi bật khóa & tia sáng bay từ lòng rương khi mở nắp
      sPos[i3] = keyholeAnchor.x; sPos[i3 + 1] = keyholeAnchor.y; sPos[i3 + 2] = keyholeAnchor.z;
      sTarget[i3] = keyholeAnchor.x + randRange(rng, -0.04, 0.04);
      sTarget[i3 + 1] = keyholeAnchor.y + randRange(rng, -0.02, 0.04);
      sTarget[i3 + 2] = keyholeAnchor.z + randRange(rng, -0.03, 0.05);
      const warm = rng() < 0.80;
      sCol[i3] = 1.0;
      sCol[i3 + 1] = warm ? 0.90 : 0.80;
      sCol[i3 + 2] = warm ? 0.60 : 0.92;
      sRole[i] = 2;
      sDelay[i] = rng();
      sSize[i] = randRange(rng, 0.95, 2.05);
    } else {
      // aRole = 3: Vệt Mũi Tên Sao Băng rực rỡ phóng từ cung Nhân Mã quét qua đánh thức "15 - 12 - 2009"!
      const lag = Math.pow(rng(), 1.35);
      sPos[i3] = -0.46; sPos[i3 + 1] = 1.06; sPos[i3 + 2] = 0.24;
      sTarget[i3] = 3.55; sTarget[i3 + 1] = 0.14; sTarget[i3 + 2] = 0.32;
      if (lag < 0.22) {
        // Đầu sao băng trắng sáng tinh khiết
        sCol[i3] = 1.0; sCol[i3 + 1] = 0.99; sCol[i3 + 2] = 0.94;
      } else if (lag < 0.62) {
        // Thân vệt sao băng vàng champagne lấp lánh
        sCol[i3] = 1.0; sCol[i3 + 1] = 0.88; sCol[i3 + 2] = 0.56;
      } else {
        // Đuôi sao băng ánh lam băng hòa cùng màu trăng ♐
        sCol[i3] = 0.64; sCol[i3 + 1] = 0.92; sCol[i3 + 2] = 1.0;
      }
      sRole[i] = 3;
      sDelay[i] = lag;
      sSize[i] = lag < 0.20 ? randRange(rng, 1.55, 2.55) : randRange(rng, 0.85, 1.85);
    }

    sSeed[i3] = rng(); sSeed[i3 + 1] = rng(); sSeed[i3 + 2] = rng();
  }

  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  sparkGeo.setAttribute("aTargetPos", new THREE.BufferAttribute(sTarget, 3));
  sparkGeo.setAttribute("aColor", new THREE.BufferAttribute(sCol, 3));
  sparkGeo.setAttribute("aRole", new THREE.BufferAttribute(sRole, 1));
  sparkGeo.setAttribute("aDelay", new THREE.BufferAttribute(sDelay, 1));
  sparkGeo.setAttribute("aSeed", new THREE.BufferAttribute(sSeed, 3));
  sparkGeo.setAttribute("aSize", new THREE.BufferAttribute(sSize, 1));
  sparkGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 16);

  return { morphGeo, sparkGeo, ambientGeo };
}
