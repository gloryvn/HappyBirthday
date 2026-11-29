/* ==========================================================================
   GIẢI 3D — Bộ Điêu Khắc Hạt Ánh Sáng 3D: Bánh Kem Sinh Nhật & Ngày 15 - 12 - 2009 (constellation.js)
   100% thuần hạt ánh sáng siêu nhẹ 60fps (16.000 hạt Desktop / 9.600 Mobile):
     1. sampleBirthdayCake3D(count, rng):
        - Đĩa bánh chân đế vàng champagne lượn sóng mềm
        - Tầng bánh dưới kem vani ngà ấm + viền ngọc trai + 14 dải sốt kem hồng phấn chảy mềm
        - Tầng bánh trên kem hồng-ngà + hoa văn hạt vàng + vòng hoa kem hồng & cốm sáng
        - 5 cây nến sọc xoắn pastel hồng-trắng-xanh lam sắp thành vương miện 3D
        - 5 ngọn lửa giọt nước vàng rực rung rinh sống động theo thời gian thực trên GPU (cakeLayer=2)
     2. sampleDatePointCloud(count, rng, text):
        - Tách lấy mẫu ĐỘC LẬP cho 10 ô ký tự theo đúng thứ tự Ngày (1->5) -> "-" -> Tháng (1->2)
          -> "-" -> Năm (2->0->0->9) trên font Cormorant Garamond nổi khối 3D!
   ========================================================================== */
import { TAU, clamp, lerp, randRange } from "./utils.js?v=20261129g";

/* ==========================================================================
   1. Bánh Kem Sinh Nhật 3D Hai Tầng & 5 Ngọn Nến Lung Linh (100% thuần hạt)
   ========================================================================== */
export function sampleBirthdayCake3D(count, rng) {
  const pts = [];
  const alloc = (ratio) => Math.max(1, Math.round(count * ratio));

  // Bảng sắc ấm sáng rực rỡ hòa cùng chiếc rương Hoa Hạnh Nhân & ổ khóa hồng phấn
  const colGoldHi = [1.0, 0.94, 0.68];
  const colGoldMid = [0.96, 0.77, 0.42];
  const colCreamHi = [1.0, 0.98, 0.92];
  const colCreamWarm = [1.0, 0.92, 0.80];
  const colPinkHi = [1.0, 0.84, 0.92];
  const colPinkDeep = [1.0, 0.62, 0.78];
  const colSky = [0.68, 0.92, 1.0];
  const colFlameCore = [1.0, 1.0, 0.94];
  const colFlameMid = [1.0, 0.88, 0.46];
  const colFlameOut = [1.0, 0.58, 0.20];

  const yPlate = -1.16;
  const rTier1 = 1.56;
  const yTier1Bot = -1.14;
  const yTier1Top = -0.22;
  const rTier2 = 1.04;
  const yTier2Bot = -0.22;
  const yTier2Top = 0.56;

  /* --- A. ĐĨA BÁNH CHÂN ĐẾ VÀNG CHAMPAGNE LƯỢN SÓNG (~12% hạt, delay 0.02..0.24) --- */
  const nPlate = alloc(0.12);
  for (let i = 0; i < nPlate; i++) {
    const roll = rng();
    const ang = rng() * TAU;
    if (roll < 0.54) {
      // Vành đĩa lượn sóng cánh hoa 24 nhịp sáng rực ánh vàng champagne
      const scallop = 2.00 + 0.072 * Math.sin(ang * 24.0);
      const r = scallop - rng() * 0.13;
      const y = yPlate + 0.03 * Math.sin(ang * 24.0) + (rng() - 0.5) * 0.024;
      pts.push({
        x: Math.cos(ang) * r,
        y,
        z: Math.sin(ang) * r,
        r: lerp(colGoldMid[0], colGoldHi[0], 0.82),
        g: lerp(colGoldMid[1], colGoldHi[1], 0.82),
        b: lerp(colGoldMid[2], colGoldHi[2], 0.82),
        delay: clamp(0.02 + (ang / TAU) * 0.16 + rng() * 0.05, 0, 0.28),
        layer: 0,
        size: randRange(rng, 1.02, 1.48),
      });
    } else if (roll < 0.76) {
      // Vành đĩa lộ sáng xung quanh chân tầng bánh dưới (tập trung ở vùng nhìn thấy rõ)
      const r = Math.sqrt(lerp(1.48 * 1.48, 1.96 * 1.96, rng()));
      pts.push({
        x: Math.cos(ang) * r,
        y: yPlate - 0.008 + (rng() - 0.5) * 0.018,
        z: Math.sin(ang) * r,
        r: colGoldHi[0] * 0.96,
        g: colGoldHi[1] * 0.95,
        b: colGoldHi[2] * 0.92,
        delay: clamp(0.04 + ((r - 1.45) / 0.55) * 0.14 + rng() * 0.05, 0, 0.28),
        layer: 0,
        size: randRange(rng, 0.90, 1.28),
      });
    } else {
      // Chân đế loe thanh lịch + vòng đế sáng vững vàng phía dưới mặt đĩa
      const isFootRim = rng() < 0.34;
      const u = isFootRim ? rng() * 0.14 : rng();
      const y = lerp(yPlate - 0.36, yPlate - 0.02, u);
      const r = lerp(0.92, 0.30, Math.sin(u * Math.PI * 0.74));
      pts.push({
        x: Math.cos(ang) * r,
        y,
        z: Math.sin(ang) * r,
        r: lerp(colGoldMid[0], colGoldHi[0], isFootRim ? 0.95 : 1 - u * 0.35),
        g: lerp(colGoldMid[1], colGoldHi[1], isFootRim ? 0.95 : 1 - u * 0.35),
        b: lerp(colGoldMid[2], colGoldHi[2], isFootRim ? 0.95 : 1 - u * 0.35),
        delay: clamp(0.02 + u * 0.16 + rng() * 0.04, 0, 0.26),
        layer: 0,
        size: isFootRim ? randRange(rng, 1.00, 1.44) : randRange(rng, 0.88, 1.30),
      });
    }
  }

  /* --- B. TẦNG BÁNH DƯỚI KEM NGÀ + VIỀN NGỌC TRAI + 14 DẢI SỐT HỒNG CHẢY (~38% hạt) --- */
  // 1. Thành & mặt trên tầng bánh dưới + 2 đường gờ sáng nổi khối (22%)
  const nT1Body = alloc(0.22);
  for (let i = 0; i < nT1Body; i++) {
    const ang = rng() * TAU;
    const roll = rng();
    if (roll < 0.18) {
      // Phần mặt phẳng lộ ra giữa rTier2 và rTier1
      const r = Math.sqrt(lerp(rTier2 * rTier2 * 0.90, rTier1 * rTier1, rng()));
      pts.push({
        x: Math.cos(ang) * r,
        y: yTier1Top + (rng() - 0.5) * 0.02,
        z: Math.sin(ang) * r,
        r: colPinkHi[0],
        g: colPinkHi[1],
        b: colPinkHi[2],
        delay: clamp(0.28 + rng() * 0.16, 0, 0.52),
        layer: 0,
        size: randRange(rng, 0.96, 1.36),
      });
    } else if (roll < 0.32) {
      // Đường bo viền sáng trên & dưới định hình rõ khối trụ 3D tầng 1
      const isUpperRim = rng() < 0.62;
      const y = isUpperRim ? yTier1Top - rng() * 0.045 : yTier1Bot + rng() * 0.045;
      const r = rTier1 + (rng() - 0.5) * 0.022;
      const col = isUpperRim ? colPinkHi : colCreamHi;
      pts.push({
        x: Math.cos(ang) * r,
        y,
        z: Math.sin(ang) * r,
        r: col[0],
        g: col[1],
        b: col[2],
        delay: clamp(isUpperRim ? 0.30 : 0.12 + rng() * 0.12, 0, 0.48),
        layer: 0,
        size: randRange(rng, 1.04, 1.46),
      });
    } else {
      const v = rng();
      const y = lerp(yTier1Bot, yTier1Top, v);
      // Hơi bo tròn mép trên và dưới như lớp kem phết mịn tay
      const edgeCurve = Math.sin(v * Math.PI);
      const r = rTier1 - (1 - Math.pow(edgeCurve, 0.22)) * 0.042 + (rng() - 0.5) * 0.022;
      // Điểm hạt vàng trang trí chéo hình quả trám trên thành bánh!
      const diamond = Math.abs(((ang * 6.0 / Math.PI + v * 3.0) % 1 + 1) % 1 - 0.5) < 0.085
        || Math.abs(((ang * 6.0 / Math.PI - v * 3.0) % 1 + 1) % 1 - 0.5) < 0.085;
      const cA = diamond ? colGoldHi : colCreamHi;
      const cB = diamond ? colGoldMid : colCreamWarm;
      const mixC = rng() * 0.55;
      pts.push({
        x: Math.cos(ang) * r,
        y,
        z: Math.sin(ang) * r,
        r: lerp(cA[0], cB[0], mixC),
        g: lerp(cA[1], cB[1], mixC),
        b: lerp(cA[2], cB[2], mixC),
        delay: clamp(0.10 + v * 0.26 + rng() * 0.08, 0, 0.48),
        layer: 0,
        size: diamond ? randRange(rng, 1.06, 1.52) : randRange(rng, 0.94, 1.38),
      });
    }
  }

  // 2. Chuỗi 28 hạt kem ngọc trai bóp viền quanh chân tầng dưới (4.5%)
  const nT1Pearls = alloc(0.045);
  for (let i = 0; i < nT1Pearls; i++) {
    const pIdx = i % 28;
    const baseAng = (pIdx / 28) * TAU;
    const cx = Math.cos(baseAng) * (rTier1 + 0.045);
    const cy = yTier1Bot + 0.068;
    const cz = Math.sin(baseAng) * (rTier1 + 0.045);
    const u = rng() * 2 - 1;
    const th = rng() * TAU;
    const sr = Math.sqrt(Math.max(0, 1 - u * u));
    const rad = 0.072 * (0.72 + rng() * 0.30);
    const blush = pIdx % 2 === 1;
    const col = blush ? colPinkHi : colCreamHi;
    pts.push({
      x: cx + sr * Math.cos(th) * rad,
      y: cy + u * rad * 0.90,
      z: cz + sr * Math.sin(th) * rad,
      r: col[0],
      g: col[1],
      b: col[2],
      delay: clamp(0.14 + (pIdx / 28) * 0.18 + rng() * 0.05, 0, 0.42),
      layer: 0,
      size: randRange(rng, 0.98, 1.44),
    });
  }

  // 3. Lớp sốt kem hồng phấn chảy mềm 14 giọt quanh thành trên tầng dưới (11.5%)
  const nT1Drip = alloc(0.115);
  for (let i = 0; i < nT1Drip; i++) {
    const ang = rng() * TAU;
    const dripDepth = 0.25
      + 0.20 * (0.5 + 0.5 * Math.sin(ang * 14.0))
      + 0.11 * (0.5 + 0.5 * Math.cos(ang * 7.0 + 1.2));
    // Tập trung hạt đậm hơn dọc viền giọt chảy để đường lượn hồng cực kỳ sắc nét!
    const frac = rng() < 0.50 ? 0.78 + rng() * 0.22 : rng();
    const y = yTier1Top - frac * dripDepth;
    const bulge = frac > 0.80 ? 0.028 * Math.sin(((frac - 0.80) / 0.20) * Math.PI) : 0.0;
    const r = rTier1 + 0.030 + bulge + (rng() - 0.5) * 0.014;
    const tipWarm = clamp(frac, 0, 1);
    pts.push({
      x: Math.cos(ang) * r,
      y,
      z: Math.sin(ang) * r,
      r: lerp(colPinkHi[0], colPinkDeep[0], tipWarm * 0.68),
      g: lerp(colPinkHi[1], colPinkDeep[1], tipWarm * 0.68),
      b: lerp(colPinkHi[2], colPinkDeep[2], tipWarm * 0.68),
      delay: clamp(0.24 + (1 - frac) * 0.16 + rng() * 0.08, 0, 0.54),
      layer: 0,
      size: randRange(rng, 1.00, 1.48),
    });
  }

  /* --- C. TẦNG BÁNH TRÊN THANH LỊCH + HOA KEM HỒNG & CỐM SÁNG (~28% hạt) --- */
  // 1. Thành & mặt kem tầng trên phản chiếu ánh nến ấm + gờ sáng định khối (15%)
  const nT2Body = alloc(0.15);
  for (let i = 0; i < nT2Body; i++) {
    const ang = rng() * TAU;
    const roll = rng();
    if (roll < 0.28) {
      const r = Math.sqrt(rng()) * (rTier2 - 0.03);
      // Rắc cốm vàng & lam phấn nhỏ xinh + ánh nến ấm dịu ở trung tâm mặt bánh
      const sprinkle = rng() < 0.14;
      const warmCenter = clamp(1.0 - r / (rTier2 * 0.85), 0, 1);
      const col = sprinkle
        ? (rng() < 0.65 ? colGoldHi : colSky)
        : [
            lerp(colCreamHi[0], colGoldHi[0], warmCenter * 0.35),
            lerp(colCreamHi[1], colGoldHi[1], warmCenter * 0.35),
            lerp(colCreamHi[2], colGoldHi[2], warmCenter * 0.35),
          ];
      pts.push({
        x: Math.cos(ang) * r,
        y: yTier2Top + (rng() - 0.5) * 0.022,
        z: Math.sin(ang) * r,
        r: col[0],
        g: col[1],
        b: col[2],
        delay: clamp(0.42 + (r / rTier2) * 0.14 + rng() * 0.06, 0, 0.66),
        layer: 0,
        size: sprinkle ? randRange(rng, 1.12, 1.56) : randRange(rng, 0.94, 1.34),
      });
    } else if (roll < 0.42) {
      // Đường bo viền sáng mép trên & chân tầng 2
      const isUpperRim = rng() < 0.60;
      const y = isUpperRim ? yTier2Top - rng() * 0.04 : yTier2Bot + rng() * 0.04;
      const r = rTier2 + (rng() - 0.5) * 0.020;
      const col = isUpperRim ? colPinkHi : colGoldHi;
      pts.push({
        x: Math.cos(ang) * r,
        y,
        z: Math.sin(ang) * r,
        r: col[0],
        g: col[1],
        b: col[2],
        delay: clamp(isUpperRim ? 0.46 : 0.32 + rng() * 0.10, 0, 0.64),
        layer: 0,
        size: randRange(rng, 1.02, 1.44),
      });
    } else {
      const v = rng();
      const y = lerp(yTier2Bot, yTier2Top, v);
      const r = rTier2 + (rng() - 0.5) * 0.020;
      // Nét gợn kem ngang mượt
      const rib = Math.sin(v * Math.PI * 6.0) * 0.012;
      pts.push({
        x: Math.cos(ang) * (r + rib),
        y,
        z: Math.sin(ang) * (r + rib),
        r: lerp(colCreamWarm[0], colCreamHi[0], v),
        g: lerp(colCreamWarm[1], colCreamHi[1], v),
        b: lerp(colCreamWarm[2], colCreamHi[2], v),
        delay: clamp(0.30 + v * 0.24 + rng() * 0.08, 0, 0.64),
        layer: 0,
        size: randRange(rng, 0.94, 1.38),
      });
    }
  }

  // 2. Viền ngọc trai ngăn giữa tầng 1 & tầng 2 (3.5%, 20 hạt)
  const nT2Collar = alloc(0.035);
  for (let i = 0; i < nT2Collar; i++) {
    const pIdx = i % 20;
    const baseAng = (pIdx / 20) * TAU;
    const cx = Math.cos(baseAng) * (rTier2 + 0.048);
    const cy = yTier2Bot + 0.058;
    const cz = Math.sin(baseAng) * (rTier2 + 0.048);
    const u = rng() * 2 - 1;
    const th = rng() * TAU;
    const sr = Math.sqrt(Math.max(0, 1 - u * u));
    const rad = 0.062 * (0.72 + rng() * 0.28);
    const col = pIdx % 2 === 0 ? colGoldHi : colPinkHi;
    pts.push({
      x: cx + sr * Math.cos(th) * rad,
      y: cy + u * rad * 0.88,
      z: cz + sr * Math.sin(th) * rad,
      r: col[0],
      g: col[1],
      b: col[2],
      delay: clamp(0.32 + (pIdx / 20) * 0.16 + rng() * 0.05, 0, 0.56),
      layer: 0,
      size: randRange(rng, 0.98, 1.44),
    });
  }

  // 3. Sốt hồng chảy ngắn & 10 bông hoa kem hồng trên đỉnh tầng 2 (9.5%)
  const nT2Crown = alloc(0.095);
  for (let i = 0; i < nT2Crown; i++) {
    if (i < nT2Crown * 0.54) {
      // 10 giọt sốt hồng mềm trên thành tầng trên
      const ang = rng() * TAU;
      const dripDepth = 0.17 + 0.15 * (0.5 + 0.5 * Math.sin(ang * 10.0 + 0.6));
      const frac = rng() < 0.50 ? 0.76 + rng() * 0.24 : rng();
      const y = yTier2Top - frac * dripDepth;
      const r = rTier2 + 0.028;
      pts.push({
        x: Math.cos(ang) * r,
        y,
        z: Math.sin(ang) * r,
        r: lerp(colPinkHi[0], colPinkDeep[0], frac * 0.72),
        g: lerp(colPinkHi[1], colPinkDeep[1], frac * 0.72),
        b: lerp(colPinkHi[2], colPinkDeep[2], frac * 0.72),
        delay: clamp(0.42 + (1 - frac) * 0.16 + rng() * 0.06, 0, 0.68),
        layer: 0,
        size: randRange(rng, 1.00, 1.46),
      });
    } else {
      // 10 bông hoa kem hồng & vàng xếp vòng vương miện quanh mép đỉnh bánh
      const rIdx = i % 10;
      const baseAng = (rIdx / 10) * TAU + 0.15;
      const cx = Math.cos(baseAng) * (rTier2 - 0.11);
      const cy = yTier2Top + 0.088;
      const cz = Math.sin(baseAng) * (rTier2 - 0.11);
      const tSwirl = rng() * TAU * 2.2;
      const rad = (1 - tSwirl / (TAU * 2.4)) * 0.122;
      const hOff = (tSwirl / (TAU * 2.2)) * 0.098 - 0.03;
      const isBerry = rIdx % 2 === 0;
      const col = isBerry ? colPinkDeep : colCreamHi;
      pts.push({
        x: cx + Math.cos(tSwirl) * rad,
        y: cy + hOff,
        z: cz + Math.sin(tSwirl) * rad,
        r: lerp(col[0], colPinkHi[0], 0.35),
        g: lerp(col[1], colPinkHi[1], 0.35),
        b: lerp(col[2], colPinkHi[2], 0.35),
        delay: clamp(0.46 + (rIdx / 10) * 0.16 + rng() * 0.05, 0, 0.70),
        layer: 0,
        size: randRange(rng, 1.00, 1.48),
      });
    }
  }

  /* --- D. 5 CÂY NẾN SỌC XOẮN PASTEL & 5 NGỌN LỬA RUNG RINH SỐNG ĐỘNG (~19% hạt) --- */
  // Bố cục 1 nến trung tâm cao hơn + 4 nến xung quanh (r=0.58) lệch góc tạo khoảng thở thoáng ở mọi góc bay!
  const candles = [
    { x: 0.0,  z: 0.0,  h: 0.78, r: 0.056, stripeCol: colGoldHi },
    { x: Math.cos(0.38) * 0.58, z: Math.sin(0.38) * 0.58, h: 0.62, r: 0.048, stripeCol: colPinkDeep },
    { x: Math.cos(1.96) * 0.58, z: Math.sin(1.96) * 0.58, h: 0.62, r: 0.048, stripeCol: colSky },
    { x: Math.cos(3.52) * 0.58, z: Math.sin(3.52) * 0.58, h: 0.62, r: 0.048, stripeCol: colPinkDeep },
    { x: Math.cos(5.10) * 0.58, z: Math.sin(5.10) * 0.58, h: 0.62, r: 0.048, stripeCol: colSky },
  ];

  // 1. Thân 5 cây nến sọc xoắn ốc (9%, layer = 1)
  const nCandleBody = alloc(0.09);
  for (let i = 0; i < nCandleBody; i++) {
    const c = candles[i % candles.length];
    const v = rng();
    const ang = rng() * TAU;
    const y = yTier2Top + 0.02 + v * c.h;
    const rad = c.r * (0.85 + rng() * 0.18);
    // Sọc xoắn ốc pastel nổi bật quanh thân nến
    const spiralStripe = Math.sin(ang * 2.0 + v * 15.0) > 0.18;
    const col = spiralStripe ? c.stripeCol : colCreamHi;
    pts.push({
      x: c.x + Math.cos(ang) * rad,
      y,
      z: c.z + Math.sin(ang) * rad,
      r: col[0],
      g: col[1],
      b: col[2],
      delay: clamp(0.54 + v * 0.18 + rng() * 0.06, 0, 0.80),
      layer: 1,
      size: randRange(rng, 0.84, 1.26),
    });
  }

  // 2. 5 Ngọn lửa giọt nước vàng-cam rực rỡ + quầng sáng ấm (10%, layer = 2 -> rung rinh trực tiếp trên GPU!)
  const nFlames = alloc(0.10);
  for (let i = 0; i < nFlames; i++) {
    const c = candles[i % candles.length];
    const baseFlameY = yTier2Top + 0.04 + c.h + 0.03;
    const isHalo = rng() < 0.24;

    if (isHalo) {
      // Quầng sáng vàng ấm tỏa tròn dịu quanh mỗi ngọn lửa
      const u = rng() * 2 - 1;
      const th = rng() * TAU;
      const sr = Math.sqrt(Math.max(0, 1 - u * u));
      const rad = randRange(rng, 0.12, 0.28);
      pts.push({
        x: c.x + sr * Math.cos(th) * rad,
        y: baseFlameY + 0.16 + u * rad * 1.15,
        z: c.z + sr * Math.sin(th) * rad,
        r: colFlameMid[0],
        g: colFlameMid[1] * 0.92,
        b: colFlameMid[2] * 0.85,
        delay: clamp(0.74 + rng() * 0.18, 0, 0.94),
        layer: 2,
        size: randRange(rng, 0.66, 1.16),
      });
    } else {
      // Hình giọt nước 3D chuẩn ngọn lửa nến: bụng tròn ở gốc -> vuốt nhọn mềm lên đỉnh!
      const hNorm = Math.pow(rng(), 0.88);
      const flameH = 0.36;
      const profileR = Math.sin(hNorm * Math.PI) * Math.pow(1.0 - hNorm * 0.55, 0.85) * 0.098;
      const ang = rng() * TAU;
      const radFrac = rng() < 0.55 ? 0.65 + rng() * 0.35 : Math.sqrt(rng()) * 0.70;
      const rad = profileR * radFrac;

      // Chuyển sắc tự nhiên từ lõi trắng-vàng tinh khiết -> vàng mật ong -> cam ấm ở chóp & rìa
      let col;
      if (radFrac < 0.48 && hNorm < 0.55) {
        col = colFlameCore;
      } else if (hNorm < 0.72) {
        col = colFlameMid;
      } else {
        col = colFlameOut;
      }
      pts.push({
        x: c.x + Math.cos(ang) * rad,
        y: baseFlameY + hNorm * flameH,
        z: c.z + Math.sin(ang) * rad,
        r: col[0] * 1.12,
        g: col[1] * 1.08,
        b: col[2] * 1.02,
        delay: clamp(0.70 + hNorm * 0.18 + rng() * 0.06, 0, 0.94),
        layer: 2,
        size: randRange(rng, 0.92, 1.56),
      });
    }
  }

  /* --- E. BỤI SAO SINH NHẬT XOẮN MỀM QUANH BÁNH (lấp đầy đúng count, layer = 3) --- */
  while (pts.length < count) {
    const u = rng();
    const ang = u * TAU * 2.5 + rng() * 0.65;
    const rad = lerp(2.15, 1.05, u) + (rng() - 0.5) * 0.55;
    const y = lerp(-1.25, 1.85, u) + (rng() - 0.5) * 0.32;
    const roll = rng();
    const col = roll < 0.55 ? colGoldHi : roll < 0.84 ? colPinkHi : colSky;
    pts.push({
      x: Math.cos(ang) * rad,
      y,
      z: Math.sin(ang) * rad,
      r: col[0],
      g: col[1],
      b: col[2],
      delay: clamp(0.08 + u * 0.82, 0, 0.94),
      layer: 3,
      size: randRange(rng, 0.58, 1.14),
    });
  }

  if (pts.length > count) pts.length = count;
  return pts;
}

/* ==========================================================================
   2. Bộ Lấy Mẫu Dãy Số "15 - 12 - 2009" Ghép Từng Chữ Số Theo Thứ Tự Ngày → Tháng → Năm
      Tách lấy mẫu ĐỘC LẬP cho 10 ô ký tự:
        Ngày:  '1' (0.00) -> '5' (0.11)
        Nối 1: '-' (0.23)
        Tháng: '1' (0.31) -> '2' (0.42)
        Nối 2: '-' (0.54)
        Năm:   '2' (0.62) -> '0' (0.71) -> '0' (0.80) -> '9' (0.89)
   ========================================================================== */
const DATE_SLOTS = [
  { ch: "1", delay: 0.00, gapAfter: 8 },
  { ch: "5", delay: 0.11, gapAfter: 36 },
  { ch: "-", delay: 0.23, gapAfter: 36 },
  { ch: "1", delay: 0.31, gapAfter: 8 },
  { ch: "2", delay: 0.42, gapAfter: 36 },
  { ch: "-", delay: 0.54, gapAfter: 36 },
  { ch: "2", delay: 0.62, gapAfter: 8 },
  { ch: "0", delay: 0.71, gapAfter: 8 },
  { ch: "0", delay: 0.80, gapAfter: 8 },
  { ch: "9", delay: 0.89, gapAfter: 0 },
];

export function sampleDatePointCloud(count, rng, text = "15 - 12 - 2009") {
  const fontSpec = '600 188px "Cormorant Garamond", Georgia, "Times New Roman", serif';
  const measureCanvas = document.createElement("canvas");
  measureCanvas.width = 256;
  measureCanvas.height = 360;
  const mCtx = measureCanvas.getContext("2d", { willReadFrequently: true });
  mCtx.font = fontSpec;

  const slots = String(text).trim() === "15 - 12 - 2009"
    ? DATE_SLOTS
    : String(text)
        .replace(/\s+/g, "")
        .split("")
        .map((ch, idx, arr) => ({
          ch,
          delay: (idx / Math.max(1, arr.length - 1)) * 0.88,
          gapAfter: ch === "-" || arr[idx + 1] === "-" ? 34 : 8,
        }));

  const dashW = 54;
  const dashH = 12;
  const glyphW = 240;
  const glyphH = 360;
  const midCanvasY = glyphH * 0.53;

  const slotWidths = slots.map((s) => (s.ch === "-" ? dashW : Math.max(58, mCtx.measureText(s.ch).width)));
  let totalW = 0;
  for (let i = 0; i < slots.length; i++) {
    totalW += slotWidths[i] + (i < slots.length - 1 ? slots[i].gapAfter : 0);
  }

  const gCanvas = document.createElement("canvas");
  gCanvas.width = glyphW;
  gCanvas.height = glyphH;
  const gCtx = gCanvas.getContext("2d", { willReadFrequently: true });

  const glyphData = [];
  let cursorX = -totalW * 0.5;
  let globalMinX = Infinity;
  let globalMaxX = -Infinity;
  let globalMinY = Infinity;
  let globalMaxY = -Infinity;
  let totalWeight = 0;

  for (let sIdx = 0; sIdx < slots.length; sIdx++) {
    const slot = slots[sIdx];
    const sw = slotWidths[sIdx];
    const centerX = cursorX + sw * 0.5;
    cursorX += sw + (sIdx < slots.length - 1 ? slot.gapAfter : 0);

    gCtx.clearRect(0, 0, glyphW, glyphH);
    gCtx.fillStyle = "#ffffff";
    gCtx.textAlign = "center";
    gCtx.textBaseline = "middle";
    gCtx.font = fontSpec;

    if (slot.ch === "-") {
      const cx0 = glyphW * 0.5 - dashW * 0.5;
      const dy = midCanvasY + 14;
      gCtx.beginPath();
      gCtx.moveTo(cx0 + 4, dy - dashH * 0.5);
      gCtx.lineTo(cx0 + dashW - 4, dy - dashH * 0.5);
      gCtx.lineTo(cx0 + dashW, dy);
      gCtx.lineTo(cx0 + dashW - 4, dy + dashH * 0.5);
      gCtx.lineTo(cx0 + 4, dy + dashH * 0.5);
      gCtx.lineTo(cx0, dy);
      gCtx.closePath();
      gCtx.fill();
    } else {
      gCtx.fillText(slot.ch, glyphW * 0.5, midCanvasY);
    }

    const img = gCtx.getImageData(0, 0, glyphW, glyphH).data;
    const edges = [];
    const bodies = [];

    for (let y = 2; y < glyphH - 2; y += 2) {
      const rowOff = y * glyphW;
      for (let x = 2; x < glyphW - 2; x += 2) {
        const a = img[(rowOff + x) * 4 + 3];
        if (a < 95) continue;

        const gx = centerX + (x - glyphW * 0.5);
        const gy = y;
        if (gx < globalMinX) globalMinX = gx;
        if (gx > globalMaxX) globalMaxX = gx;
        if (gy < globalMinY) globalMinY = gy;
        if (gy > globalMaxY) globalMaxY = gy;

        const aL = img[(rowOff + x - 2) * 4 + 3];
        const aR = img[(rowOff + x + 2) * 4 + 3];
        const aU = img[((y - 2) * glyphW + x) * 4 + 3];
        const aD = img[((y + 2) * glyphW + x) * 4 + 3];
        const isEdge = aL < 110 || aR < 110 || aU < 110 || aD < 110;

        if (isEdge) {
          edges.push([gx, gy]);
        } else {
          let deep = 0;
          if (x > 6 && x < glyphW - 7 && y > 6 && y < glyphH - 7) {
            const dL = img[(rowOff + x - 6) * 4 + 3] > 110 ? 1 : 0;
            const dR = img[(rowOff + x + 6) * 4 + 3] > 110 ? 1 : 0;
            const dU = img[((y - 6) * glyphW + x) * 4 + 3] > 110 ? 1 : 0;
            const dD = img[((y + 6) * glyphW + x) * 4 + 3] > 110 ? 1 : 0;
            deep = (dL + dR + dU + dD) * 0.25;
          }
          bodies.push([gx, gy, deep]);
        }
      }
    }

    const pixCount = Math.max(30, edges.length + bodies.length);
    const weight = slot.ch === "-" ? Math.max(pixCount * 1.45, 220) : pixCount;
    totalWeight += weight;
    glyphData.push({ slot, edges, bodies, weight });
  }

  if (!Number.isFinite(globalMinX) || globalMaxX <= globalMinX) {
    globalMinX = -600; globalMaxX = 600; globalMinY = 120; globalMaxY = 250;
  }

  const spanX = Math.max(120, globalMaxX - globalMinX);
  const spanY = Math.max(40, globalMaxY - globalMinY);
  const midX = (globalMinX + globalMaxX) * 0.5;
  const midY = (globalMinY + globalMaxY) * 0.5;

  const worldW = 6.22;
  const pxToWorld = worldW / spanX;
  const centerY = 0.10;

  const letterTotal = Math.round(count * 0.94);
  const out = new Array(count);
  let outIdx = 0;

  const toWorldPoint = (gx, gy, zRelief, slotDelay, edgeGlow) => {
    const wx = (gx - midX + (rng() - 0.5) * 1.3) * pxToWorld;
    const wy = -(gy - midY + (rng() - 0.5) * 1.3) * pxToWorld + centerY;
    const arcZ = wx * wx * 0.044 - 0.14;
    return {
      x: wx,
      y: wy,
      z: arcZ + zRelief,
      delay: clamp(slotDelay + rng() * 0.042, 0, 0.97),
      edgeGlow,
    };
  };

  for (let i = 0; i < glyphData.length; i++) {
    const g = glyphData[i];
    const share = i === glyphData.length - 1
      ? Math.max(0, letterTotal - outIdx)
      : Math.round((g.weight / Math.max(1, totalWeight)) * letterTotal);

    const nEdge = Math.round(share * 0.48);
    const nBody = Math.max(0, share - nEdge);
    const eLen = g.edges.length;
    const bLen = g.bodies.length;

    for (let k = 0; k < nEdge && outIdx < count; k++) {
      const p = eLen ? g.edges[Math.floor(rng() * eLen)] : [midX, midY];
      const zRelief = (rng() - 0.5) * 0.075;
      out[outIdx++] = toWorldPoint(p[0], p[1], zRelief, g.slot.delay, 0.96);
    }

    for (let k = 0; k < nBody && outIdx < count; k++) {
      const p = bLen
        ? g.bodies[Math.floor(rng() * bLen)]
        : eLen
          ? [g.edges[Math.floor(rng() * eLen)][0], g.edges[Math.floor(rng() * eLen)][1], 0.35]
          : [midX, midY, 0.35];
      const deep = p[2] || 0;
      const thickness = 0.055 + deep * 0.145;
      const zSign = rng() < 0.5 ? 1 : -1;
      const zRelief = zSign * (0.35 + rng() * 0.65) * thickness;
      out[outIdx++] = toWorldPoint(p[0], p[1], zRelief, g.slot.delay, 0.42 + deep * 0.25);
    }
  }

  const worldH = spanY * pxToWorld;
  while (outIdx < count) {
    const ang = rng() * TAU;
    const wx = (rng() - 0.5) * (worldW + 1.15);
    const wy = centerY + (rng() - 0.5) * (worldH + 1.35) + Math.sin(ang) * 0.18;
    const arcZ = wx * wx * 0.044 - 0.14;
    const xNorm = clamp((wx + worldW * 0.58) / (worldW * 1.16), 0, 1);
    out[outIdx++] = {
      x: wx,
      y: wy,
      z: arcZ + (rng() - 0.5) * 0.85,
      delay: clamp(0.18 + xNorm * 0.78, 0, 0.98),
      edgeGlow: 0.06,
    };
  }

  return out;
}
