/* ==========================================================================
   GIẢI 3D — Bộ sinh CanvasTexture thủ công & bộ đọc màu bề mặt (textures.js)
   - Tranh sơn dầu nắp rương Hoa Hạnh Nhân Van Gogh (Impasto ngọc lam + 24 bông hoa)
   - Viền váy nắp hoa hạnh nhân
   - Thiếc đồng nâu nhám cổ điển + bản đồ roughness/bump
   - Mặt trước ổ khóa hồng satin "tree" (biểu tượng cây xanh lam + chữ viết tay)
   - Dải trục bánh số 0-9 sắc nét cho 3 trụ xoay 3D
   - Đôi trang sách mở [20, 21] vẽ thật từ nội dung Chương 5 để hạt chấm bóc đúng màu giấy & chữ
   ========================================================================== */
import * as THREE from "three";
import { TAU, createRng } from "./utils.js";

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(canvas, { srgb = true, repeat = false, anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/* Đọc màu pixel nhanh từ offscreen canvas (phục vụ lấy mẫu màu hạt chấm 1:1 theo UV) */
export function createCanvasColorSampler(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  const data = ctx.getImageData(0, 0, w, h).data;
  return function sampleUV(u, v, outColor) {
    const cu = Math.min(w - 1, Math.max(0, Math.floor(u * (w - 1))));
    // Three.js CanvasTexture có flipY = true nên v=1 nằm trên cùng (y=0)
    const cv = Math.min(h - 1, Math.max(0, Math.floor((1 - v) * (h - 1))));
    const idx = (cv * w + cu) * 4;
    outColor.setRGB(data[idx] / 255, data[idx + 1] / 255, data[idx + 2] / 255, THREE.SRGBColorSpace);
    return outColor;
  };
}

/* ==========================================================================
   1. Texture Đôi Trang Sách Mở [20, 21] — Đồng bộ font & chữ Chương 5
   ========================================================================== */
export function buildBookSpreadTexture(config) {
  const W = 1024;
  const H = 726;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext("2d");

  // Nền bìa vải buckram tối mỏng quanh 4 mép
  ctx.fillStyle = "#171411";
  ctx.fillRect(0, 0, W, H);

  const padX = 20;
  const padY = 18;
  const halfW = W * 0.5 - padX;
  const pageH = H - padY * 2;

  // Vẽ 2 trang giấy cotton ngà cổ điển (trái = 20, phải = 21)
  const drawPaper = (x, isLeft) => {
    const g = ctx.createRadialGradient(
      x + halfW * 0.5,
      padY + pageH * 0.44,
      24,
      x + halfW * 0.5,
      padY + pageH * 0.5,
      halfW * 1.15
    );
    g.addColorStop(0, "#f6f0e4");
    g.addColorStop(0.75, "#ede4d3");
    g.addColorStop(1, "#e1d4be");
    ctx.fillStyle = g;
    ctx.fillRect(x, padY, halfW, pageH);

    // Đổ bóng rãnh gáy sách mềm tự nhiên
    const gutterW = 54;
    const gg = isLeft
      ? ctx.createLinearGradient(x + halfW - gutterW, 0, x + halfW, 0)
      : ctx.createLinearGradient(x, 0, x + gutterW, 0);
    if (isLeft) {
      gg.addColorStop(0, "rgba(42, 28, 14, 0)");
      gg.addColorStop(0.65, "rgba(42, 28, 14, 0.12)");
      gg.addColorStop(1, "rgba(22, 14, 8, 0.34)");
      ctx.fillStyle = gg;
      ctx.fillRect(x + halfW - gutterW, padY, gutterW, pageH);
    } else {
      gg.addColorStop(0, "rgba(22, 14, 8, 0.34)");
      gg.addColorStop(0.35, "rgba(42, 28, 14, 0.12)");
      gg.addColorStop(1, "rgba(42, 28, 14, 0)");
      ctx.fillStyle = gg;
      ctx.fillRect(x, padY, gutterW, pageH);
    }

    // Hạt giấy cotton mịn (seeded)
    const rng = createRng(isLeft ? 2001 : 2101);
    ctx.fillStyle = "rgba(86, 68, 48, 0.035)";
    for (let i = 0; i < 600; i++) {
      ctx.fillRect(x + rng() * halfW, padY + rng() * pageH, 1.5, 1.5);
    }
  };

  drawPaper(padX, true);
  drawPaper(W * 0.5, false);

  // Tiện ích bọc dòng chữ tiếng Việt chuẩn chỉnh trên trang giấy
  const drawWrapped = (text, x, y, maxW, lineH) => {
    const words = text.split(/\s+/);
    let line = "";
    let curY = y;
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, curY);
        line = words[i];
        curY += lineH;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, x, curY);
      curY += lineH;
    }
    return curY;
  };

  const drawHeaderFooter = (x, pageNum) => {
    const mx = 42;
    ctx.fillStyle = "#6e5d4b";
    ctx.font = '500 11px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText("GIẢI", x + mx, padY + 34);
    ctx.textAlign = "right";
    ctx.fillText(`${config?.sign || "pupu’s gift"} · ${config?.author || "-dphat"}`, x + halfW - mx, padY + 34);

    ctx.strokeStyle = "rgba(62, 46, 30, 0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + mx, padY + 46);
    ctx.lineTo(x + halfW - mx, padY + 46);
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#6e5d4b";
    ctx.font = '500 12px "Lora", Georgia, serif';
    ctx.fillText(String(pageNum), x + halfW * 0.5, padY + pageH - 22);
    ctx.textAlign = "left";
  };

  // --- Trang Trái (20): Chúc mừng Chương 4 ---
  drawHeaderFooter(padX, 20);
  {
    const lx = padX + 46;
    const maxW = halfW - 92;
    let y = padY + 185;
    ctx.textAlign = "center";
    ctx.fillStyle = "#1d1712";
    ctx.font = '600 32px "Cormorant Garamond", Georgia, serif';
    ctx.fillText("Chúc mừng!", padX + halfW * 0.5, y);
    y += 42;

    ctx.font = '400 15px "Lora", Georgia, serif';
    ctx.fillStyle = "#3a2e23";
    const paras20 = [
      "Bạn đã vượt qua câu hỏi thứ tư.",
      "Bạn đã tìm được “mã” cho chính bạn, việc còn lại là chờ đợi “mã” tìm thấy bạn nữa mà thôi.",
      "Chúc bạn tuổi mới Mã đáo thành công nhé!",
      "Tiếp tục hành trình thôi nào.",
    ];
    ctx.textAlign = "left";
    for (const p of paras20) {
      y = drawWrapped(p, lx, y, maxW, 24) + 12;
    }
  }

  // --- Trang Phải (21): 5. Tìm kiếm đích đến ---
  drawHeaderFooter(W * 0.5, 21);
  {
    const rx = W * 0.5 + 46;
    const maxW = halfW - 92;
    let y = padY + 86;

    ctx.fillStyle = "#865621";
    ctx.font = '500 12px "Be Vietnam Pro", sans-serif';
    ctx.fillText("241126", rx, y);
    y += 34;

    ctx.fillStyle = "#1d1712";
    ctx.font = '600 28px "Cormorant Garamond", Georgia, serif';
    ctx.fillText("5. Tìm kiếm đích đến", rx, y);
    y += 30;

    ctx.font = '400 13.8px "Lora", Georgia, serif';
    ctx.fillStyle = "#261e17";
    const paras21 = [
      "Tôi vẫn luôn tự mình tưởng tượng ra cảm xúc của bạn khi giải từng câu hỏi, từng chương mà tôi đã xây dựng nên. Và giờ đây, chúng ta đã đi đến chương cuối cùng của hành trình Giải.",
      "Hãy nhìn lại tất cả những gì bạn đã trải qua, từng câu hỏi, từng manh mối, tất cả đều dẫn về một nơi.",
      "Đích đến cuối cùng của toàn bộ hành trình này đang ở đâu? Bạn phải tìm kiếm nó.",
      "✾ Hãy để chiếc điện thoại trở thành “người dẫn đường” cho bạn. Đừng chỉ tìm kiếm bằng đôi mắt.",
      "✾ Nếu màn hình vẫn chưa cho bạn câu trả lời, hãy thử tháo ốp lưng điện thoại ra.",
      "✾ Hãy thử tìm kiếm thật chậm. Biết đâu, dấu vết cuối cùng của hành trình đã ở bên bạn từ lúc bắt đầu.",
      "Cuối cùng, hãy tận hưởng cả hành trình này một cách trọn vẹn nhất!",
    ];
    for (const p of paras21) {
      y = drawWrapped(p, rx, y, maxW, 21) + 9;
    }
  }

  // Rãnh giữa gáy sách nhấn nét đồng nhẹ
  ctx.fillStyle = "rgba(18, 12, 7, 0.45)";
  ctx.fillRect(W * 0.5 - 2, padY, 4, pageH);

  return {
    canvas,
    texture: toTexture(canvas, { srgb: true, anisotropy: 8 }),
    sampler: createCanvasColorSampler(canvas),
  };
}

/* ==========================================================================
   1B. Bộ Texture Khối Sách Bìa Cứng 3D Đóng (6 Mặt: Bìa Trước, Bìa Sau, Gáy Nhũ Vàng, 3 Cạnh Giấy)
       Tái sử dụng 100% ảnh coverFront/coverBack đã giải mã sẵn từ đầu trang (0 KB tải thêm!)
   ========================================================================== */
function drawImageCover(ctx, img, w, h) {
  const iw = img.naturalWidth || w;
  const ih = img.naturalHeight || h;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
}

export function buildClosedBookTextures(coverFrontImg = null, coverBackImg = null, config = null) {
  const CW = 512;
  const CH = 726;

  // --- A. Mặt Bìa Trước (cover-front.jpg + rãnh ép nhiệt gáy trái French joint) ---
  const frontCanvas = makeCanvas(CW, CH);
  const fCtx = frontCanvas.getContext("2d");
  fCtx.fillStyle = "#171411";
  fCtx.fillRect(0, 0, CW, CH);
  if (coverFrontImg && coverFrontImg.naturalWidth > 32) {
    drawImageCover(fCtx, coverFrontImg, CW, CH);
  } else {
    const fg = fCtx.createLinearGradient(0, 0, CW, CH);
    fg.addColorStop(0, "#241e18");
    fg.addColorStop(1, "#120f0c");
    fCtx.fillStyle = fg;
    fCtx.fillRect(0, 0, CW, CH);
    fCtx.strokeStyle = "rgba(229, 207, 166, 0.35)";
    fCtx.lineWidth = 2;
    fCtx.strokeRect(28, 28, CW - 56, CH - 56);
    fCtx.fillStyle = "#e5cfa6";
    fCtx.textAlign = "center";
    fCtx.font = '600 84px "Cormorant Garamond", Georgia, serif';
    fCtx.fillText("Giải", CW * 0.5, CH * 0.48);
    fCtx.font = '500 15px "Be Vietnam Pro", sans-serif';
    fCtx.fillStyle = "rgba(203, 176, 130, 0.78)";
    fCtx.fillText(config?.sign || "pupu’s gift", CW * 0.5, CH * 0.56);
  }
  // Rãnh ép nhiệt gáy bên trái (khớp 1:1 CSS .closed__front::before)
  const fGroove = fCtx.createLinearGradient(0, 0, 22, 0);
  fGroove.addColorStop(0, "rgba(0, 0, 0, 0.54)");
  fGroove.addColorStop(0.42, "rgba(255, 238, 206, 0.11)");
  fGroove.addColorStop(0.72, "rgba(0, 0, 0, 0.24)");
  fGroove.addColorStop(1, "rgba(0, 0, 0, 0)");
  fCtx.fillStyle = fGroove;
  fCtx.fillRect(0, 0, 22, CH);
  fCtx.strokeStyle = "rgba(229, 207, 166, 0.16)";
  fCtx.lineWidth = 2;
  fCtx.strokeRect(1, 1, CW - 2, CH - 2);

  // --- B. Mặt Bìa Sau (cover-back.jpg + rãnh ép nhiệt gáy phải French joint) ---
  const backCanvas = makeCanvas(CW, CH);
  const bCtx = backCanvas.getContext("2d");
  bCtx.fillStyle = "#171411";
  bCtx.fillRect(0, 0, CW, CH);
  if (coverBackImg && coverBackImg.naturalWidth > 32) {
    drawImageCover(bCtx, coverBackImg, CW, CH);
  } else {
    const bg = bCtx.createLinearGradient(0, 0, CW, CH);
    bg.addColorStop(0, "#1d1813");
    bg.addColorStop(1, "#100d0a");
    bCtx.fillStyle = bg;
    bCtx.fillRect(0, 0, CW, CH);
    bCtx.strokeStyle = "rgba(203, 176, 130, 0.25)";
    bCtx.lineWidth = 1.5;
    bCtx.strokeRect(28, 28, CW - 56, CH - 56);
    bCtx.fillStyle = "rgba(229, 207, 166, 0.72)";
    bCtx.textAlign = "center";
    bCtx.font = '500 18px "Be Vietnam Pro", sans-serif';
    bCtx.fillText(`${config?.sign || "pupu’s gift"} · ${config?.author || "-dphat"}`, CW * 0.5, CH * 0.52);
  }
  const bGroove = bCtx.createLinearGradient(CW, 0, CW - 22, 0);
  bGroove.addColorStop(0, "rgba(0, 0, 0, 0.54)");
  bGroove.addColorStop(0.42, "rgba(255, 238, 206, 0.11)");
  bGroove.addColorStop(0.72, "rgba(0, 0, 0, 0.24)");
  bGroove.addColorStop(1, "rgba(0, 0, 0, 0)");
  bCtx.fillStyle = bGroove;
  bCtx.fillRect(CW - 22, 0, 22, CH);
  bCtx.strokeStyle = "rgba(229, 207, 166, 0.15)";
  bCtx.lineWidth = 2;
  bCtx.strokeRect(1, 1, CW - 2, CH - 2);

  // --- C. Gáy Sách Vải Buckram Đen Nâu Ép Nhũ Vàng "I–V · Giải · PUPU'S GIFT" ---
  const SW = 192;
  const SH = 1024;
  const spineCanvas = makeCanvas(SW, SH);
  const sCtx = spineCanvas.getContext("2d");

  const sg = sCtx.createLinearGradient(0, 0, SW, 0);
  sg.addColorStop(0, "#0b0907");
  sg.addColorStop(0.18, "#1d1813");
  sg.addColorStop(0.50, "#29221c");
  sg.addColorStop(0.82, "#1c1712");
  sg.addColorStop(1, "#0b0907");
  sCtx.fillStyle = sg;
  sCtx.fillRect(0, 0, SW, SH);

  // Vân vải buckram tinh tế + 4 gân gáy cổ điển
  const sRng = createRng(8842);
  sCtx.fillStyle = "rgba(255, 240, 210, 0.025)";
  for (let i = 0; i < 650; i++) {
    sCtx.fillRect(sRng() * SW, sRng() * SH, 1.5, 4.5);
  }
  [128, 210, SH - 210, SH - 128].forEach((ry) => {
    const rg = sCtx.createLinearGradient(0, ry - 9, 0, ry + 9);
    rg.addColorStop(0, "rgba(0, 0, 0, 0.45)");
    rg.addColorStop(0.45, "rgba(229, 207, 166, 0.18)");
    rg.addColorStop(0.55, "rgba(245, 224, 184, 0.24)");
    rg.addColorStop(1, "rgba(0, 0, 0, 0.42)");
    sCtx.fillStyle = rg;
    sCtx.fillRect(10, ry - 9, SW - 20, 18);
  });

  // Chỉ vàng đồng đầu và cuối gáy
  sCtx.fillStyle = "rgba(229, 207, 166, 0.44)";
  sCtx.fillRect(14, 34, SW - 28, 3);
  sCtx.fillRect(14, 44, SW - 28, 1.5);
  sCtx.fillRect(14, SH - 46, SW - 28, 1.5);
  sCtx.fillRect(14, SH - 37, SW - 28, 3);

  // Ký hiệu I–V ở đầu gáy
  sCtx.textAlign = "center";
  sCtx.textBaseline = "middle";
  sCtx.fillStyle = "rgba(226, 200, 152, 0.84)";
  sCtx.font = '500 28px "Be Vietnam Pro", sans-serif';
  sCtx.fillText("I–V", SW * 0.5, 88);

  // Chữ "Giải" dọc mạ vàng nổi bật giữa gáy (xoay +90° chuẩn gáy sách Việt/Âu)
  sCtx.save();
  sCtx.translate(SW * 0.5, SH * 0.46);
  sCtx.rotate(Math.PI * 0.5);
  sCtx.font = '600 94px "Cormorant Garamond", Georgia, serif';
  sCtx.fillStyle = "rgba(0, 0, 0, 0.55)";
  sCtx.fillText("G I Ả I", 2, 3);
  const foilGrad = sCtx.createLinearGradient(-150, -35, 150, 35);
  foilGrad.addColorStop(0, "#c8a974");
  foilGrad.addColorStop(0.45, "#f3dfb8");
  foilGrad.addColorStop(0.75, "#dcc08e");
  foilGrad.addColorStop(1, "#b8955d");
  sCtx.fillStyle = foilGrad;
  sCtx.fillText("G I Ả I", 0, 0);
  sCtx.restore();

  // Dòng phụ "PUPU'S GIFT" cuối gáy
  sCtx.save();
  sCtx.translate(SW * 0.5, SH * 0.78);
  sCtx.rotate(Math.PI * 0.5);
  sCtx.font = '500 22px "Be Vietnam Pro", sans-serif';
  sCtx.fillStyle = "rgba(218, 192, 146, 0.72)";
  sCtx.fillText("P U P U ’ S   G I F T", 0, 0);
  sCtx.restore();

  // --- D. Cạnh Ruột Giấy Ngà Xếp Lớp (Cạnh Phải Fore-Edge + Cạnh Trên/Dưới) ---
  const drawPageStack = (w, h, verticalStripes) => {
    const c = makeCanvas(w, h);
    const g = c.getContext("2d");
    const rng = createRng(verticalStripes ? 5101 : 5102);
    g.fillStyle = "#ebe1cd";
    g.fillRect(0, 0, w, h);

    const steps = verticalStripes ? w : h;
    for (let p = 0; p < steps; p += 2) {
      const shade = 212 + Math.floor(rng() * 34);
      const r = Math.min(250, shade + 8);
      const gr = Math.min(244, shade);
      const b = Math.max(168, shade - 18);
      g.fillStyle = `rgb(${r},${gr},${b})`;
      if (verticalStripes) g.fillRect(p, 0, 2, h);
      else g.fillRect(0, p, w, 2);
    }

    // Bóng hắt nhẹ sát mép trong của bìa cứng trước & sau
    if (verticalStripes) {
      const sL = g.createLinearGradient(0, 0, 18, 0);
      sL.addColorStop(0, "rgba(28, 20, 12, 0.45)");
      sL.addColorStop(1, "rgba(28, 20, 12, 0)");
      g.fillStyle = sL;
      g.fillRect(0, 0, 18, h);
      const sR = g.createLinearGradient(w, 0, w - 18, 0);
      sR.addColorStop(0, "rgba(28, 20, 12, 0.45)");
      sR.addColorStop(1, "rgba(28, 20, 12, 0)");
      g.fillStyle = sR;
      g.fillRect(w - 18, 0, 18, h);
    } else {
      const sT = g.createLinearGradient(0, 0, 0, 18);
      sT.addColorStop(0, "rgba(28, 20, 12, 0.45)");
      sT.addColorStop(1, "rgba(28, 20, 12, 0)");
      g.fillStyle = sT;
      g.fillRect(0, 0, w, 18);
      const sB = g.createLinearGradient(0, h, 0, h - 18);
      sB.addColorStop(0, "rgba(28, 20, 12, 0.45)");
      sB.addColorStop(1, "rgba(28, 20, 12, 0)");
      g.fillStyle = sB;
      g.fillRect(0, h - 18, w, 18);
    }

    return {
      canvas: c,
      texture: toTexture(c, { srgb: true, anisotropy: 4 }),
      sampler: createCanvasColorSampler(c),
    };
  };

  const pageFore = drawPageStack(192, 768, true);
  const pageTop = drawPageStack(512, 192, false);

  // Viền mép bìa vải buckram mỏng (3mm của 2 tấm bìa cứng)
  const clothCanvas = makeCanvas(64, 64);
  const clCtx = clothCanvas.getContext("2d");
  const clg = clCtx.createLinearGradient(0, 0, 64, 64);
  clg.addColorStop(0, "#1d1814");
  clg.addColorStop(0.5, "#15110e");
  clg.addColorStop(1, "#221c16");
  clCtx.fillStyle = clg;
  clCtx.fillRect(0, 0, 64, 64);

  return {
    front: {
      canvas: frontCanvas,
      texture: toTexture(frontCanvas, { srgb: true, anisotropy: 8 }),
      sampler: createCanvasColorSampler(frontCanvas),
    },
    back: {
      canvas: backCanvas,
      texture: toTexture(backCanvas, { srgb: true, anisotropy: 8 }),
      sampler: createCanvasColorSampler(backCanvas),
    },
    spine: {
      canvas: spineCanvas,
      texture: toTexture(spineCanvas, { srgb: true, anisotropy: 8 }),
      sampler: createCanvasColorSampler(spineCanvas),
    },
    pageFore,
    pageTop,
    cloth: {
      canvas: clothCanvas,
      texture: toTexture(clothCanvas, { srgb: true, anisotropy: 2 }),
      sampler: createCanvasColorSampler(clothCanvas),
    },
  };
}

/* ==========================================================================
   2. Texture Nắp Rương Tranh Hoa Hạnh Nhân Van Gogh (Almond Blossom)
   ========================================================================== */
function drawAlmondBlossom(ctx, cx, cy, scale, rotDeg, tint = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotDeg * Math.PI) / 180);
  ctx.scale(scale, scale);

  const pA = tint === 0 ? "#fcf6ea" : tint === 1 ? "#e8f2eb" : "#faeee4";
  const pB = tint === 0 ? "#efe5d1" : tint === 1 ? "#d1e4d8" : "#eddcd6";
  const edge = tint === 2 ? "#e2b2b6" : "#d3cab9";

  // 5 cánh hoa hạnh nhân mềm mại
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * 72 * Math.PI) / 180);
    ctx.fillStyle = i % 2 === 0 ? pA : pB;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -4.5);
    ctx.bezierCurveTo(9, -9, 14, -24, 5.2, -32);
    ctx.bezierCurveTo(2.4, -29, 0, -28, -2.8, -31.5);
    ctx.bezierCurveTo(-13.5, -24.5, -9.2, -9.5, 0, -4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Tâm đài hoa màu hồng đỏ nâu
  ctx.fillStyle = "#d98587";
  ctx.beginPath();
  ctx.arc(0, 0, 8.2, 0, TAU);
  ctx.fill();

  // Nhụy mảnh & đầu phấn vàng mật ong
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate(((i * 60 + 18) * Math.PI) / 180);
    ctx.strokeStyle = "#f9f2e1";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -13.5);
    ctx.stroke();
    ctx.fillStyle = "#e8b35c";
    ctx.beginPath();
    ctx.arc(0, -14.2, 2.0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = "#7c3335";
  ctx.beginPath();
  ctx.arc(0, 0, 3.8, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawSideBlossom(ctx, cx, cy, scale, rotDeg) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotDeg * Math.PI) / 180);
  ctx.scale(scale, scale);

  ctx.fillStyle = "#f7f1e3";
  ctx.strokeStyle = "#d5c6bd";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.bezierCurveTo(-18, -15, -9, -28, 0, -29);
  ctx.bezierCurveTo(9, -28, 18, -15, 14, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "rgba(238, 218, 215, 0.88)";
  ctx.beginPath();
  ctx.moveTo(-9, 1.5);
  ctx.bezierCurveTo(-11, -11, -5, -22, 0.5, -23.5);
  ctx.bezierCurveTo(7, -22, 11, -11, 9, 1.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#4d7867";
  ctx.beginPath();
  ctx.moveTo(-9, 1);
  ctx.quadraticCurveTo(0, 9, 9, 1);
  ctx.quadraticCurveTo(3.5, 13, -3.5, 13);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBudPair(ctx, cx, cy, scale, rotDeg) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotDeg * Math.PI) / 180);
  ctx.scale(scale, scale);

  ctx.fillStyle = "#f3ded9";
  ctx.strokeStyle = "#caa7a8";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(-7, -8, 6.5, 10, -0.2, 0, TAU);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#dce8df";
  ctx.strokeStyle = "#9cb8aa";
  ctx.beginPath();
  ctx.ellipse(6.5, -4, 5.6, 8.8, 0.25, 0, TAU);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#466c5b";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-11, 1);
  ctx.quadraticCurveTo(0, 8, 11, 1.5);
  ctx.stroke();
  ctx.restore();
}

/* Chuyển ảnh thực tế đã tải trước sang CanvasTexture + bộ lấy mẫu màu hạt 1:1 */
function buildTextureFromImage(img, targetW, targetH, { srgb = true, repeat = false, anisotropy = 8 } = {}) {
  const w = img.naturalWidth || targetW;
  const h = img.naturalHeight || targetH;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  return {
    canvas,
    texture: toTexture(canvas, { srgb, repeat, anisotropy }),
    sampler: srgb ? createCanvasColorSampler(canvas) : null,
  };
}

export function buildAlmondLidTexture(preloadedImg = null) {
  if (preloadedImg && preloadedImg.naturalWidth > 64) {
    return buildTextureFromImage(preloadedImg, 1024, 688, { srgb: true, repeat: false, anisotropy: 8 });
  }

  const W = 1024;
  const H = 704;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext("2d");
  const rng = createRng(189002);

  // Nền trời men ngọc lam sâu kiểu Van Gogh
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#62a6b8");
  bg.addColorStop(0.32, "#42889c");
  bg.addColorStop(0.68, "#2b677b");
  bg.addColorStop(1, "#1c4a5b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Nét cọ sơn dầu impasto đan chéo
  for (let i = 0; i < 340; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const len = 34 + rng() * 92;
    const ang = -0.35 + (rng() - 0.5) * 0.45;
    const w = 4 + rng() * 14;
    const roll = rng();
    ctx.strokeStyle =
      roll < 0.38
        ? `rgba(176, 232, 240, ${(0.06 + rng() * 0.12).toFixed(3)})`
        : roll < 0.72
          ? `rgba(22, 66, 84, ${(0.08 + rng() * 0.14).toFixed(3)})`
          : `rgba(116, 188, 198, ${(0.07 + rng() * 0.12).toFixed(3)})`;
    ctx.lineWidth = w;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Các cành hạnh nhân gân guốc (vẽ 3 lớp: viền tối -> thân nâu -> sáng phản quang)
  const branches = [
    { w: 22, pts: [[68, 520], [230, 410], [420, 290], [640, 250], [875, 220]] },
    { w: 17, pts: [[260, 390], [390, 465], [530, 560], [740, 595]] },
    { w: 15, pts: [[450, 280], [585, 365], [750, 405], [910, 360]] },
    { w: 11, pts: [[190, 430], [275, 305], [375, 190]] },
    { w: 10, pts: [[560, 265], [685, 175], [815, 145]] },
    { w: 9, pts: [[375, 455], [270, 560], [185, 615]] },
  ];

  const strokeBranch = (pts, width, color, dy = 0) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1] + dy);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) * 0.5;
      const my = (pts[i][1] + pts[i + 1][1]) * 0.5 + dy;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1] + dy, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last[0], last[1] + dy);
    ctx.stroke();
  };

  branches.forEach((b) => strokeBranch(b.pts, b.w, "#2f1b0d", 3));
  branches.forEach((b) => strokeBranch(b.pts, b.w * 0.64, "#5f3e20", 0));
  branches.forEach((b) => strokeBranch(b.pts, b.w * 0.24, "#a67d4c", -2.5));

  // Chồi nụ, hoa nghiêng & 24 bông hoa hạnh nhân nở rộ
  const buds = [
    [355, 175, 1.0, -16],
    [695, 155, 0.95, 22],
    [475, 425, 0.92, 42],
    [825, 430, 0.98, -20],
    [655, 575, 1.0, 12],
    [225, 595, 0.9, -28],
  ];
  const sides = [
    [135, 470, 1.0, -28],
    [295, 240, 0.9, 18],
    [595, 345, 0.96, -14],
    [715, 505, 0.96, 26],
    [910, 290, 0.92, 34],
  ];
  const full = [
    [265, 310, 1.12, 12, 0],
    [395, 225, 1.24, -18, 1],
    [485, 340, 1.02, 24, 2],
    [170, 410, 1.05, 30, 0],
    [235, 485, 0.95, -14, 1],
    [345, 430, 1.15, 44, 0],
    [560, 235, 1.18, -8, 0],
    [655, 265, 1.05, 16, 2],
    [740, 310, 1.22, 22, 0],
    [845, 345, 1.04, -25, 1],
    [620, 445, 1.26, 8, 0],
    [435, 505, 1.06, 36, 2],
    [535, 565, 1.12, 19, 0],
    [775, 465, 1.04, -32, 0],
    [880, 215, 0.96, 15, 1],
    [795, 175, 0.90, -40, 2],
    [140, 560, 0.96, -12, 1],
    [315, 555, 1.06, 28, 0],
  ];

  buds.forEach(([x, y, s, r]) => drawBudPair(ctx, x, y, s, r));
  sides.forEach(([x, y, s, r]) => drawSideBlossom(ctx, x, y, s, r));
  full.forEach(([x, y, s, r, t]) => drawAlmondBlossom(ctx, x, y, s, r, t));

  // Viền phản quang men ngọc nhẹ ôm chu vi nắp
  ctx.strokeStyle = "rgba(190, 238, 248, 0.35)";
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, W - 10, H - 10);

  return {
    canvas,
    texture: toTexture(canvas, { srgb: true, anisotropy: 8 }),
    sampler: createCanvasColorSampler(canvas),
  };
}

/* Texture dải váy nắp xung quanh — ưu tiên ảnh tách phẳng thực tế (liền 4 cạnh) */
export function buildLidSkirtTexture(preloadedImg = null) {
  if (preloadedImg && preloadedImg.naturalWidth > 64) {
    return buildTextureFromImage(preloadedImg, 2048, 144, { srgb: true, repeat: true, anisotropy: 8 });
  }

  const W = 1024;
  const H = 160;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext("2d");

  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, "#1c4a5c");
  g.addColorStop(0.28, "#31758b");
  g.addColorStop(0.55, "#4c98af");
  g.addColorStop(0.82, "#2b677b");
  g.addColorStop(1, "#1c4a5c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "#366664";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(40, 96);
  ctx.bezierCurveTo(220, 62, 420, 120, 640, 74);
  ctx.bezierCurveTo(790, 48, 910, 98, 990, 82);
  ctx.stroke();

  const blossoms = [
    [95, 86, 0.74, -18, 1],
    [165, 92, 0.92, 12, 1],
    [240, 80, 1.0, -24, 0],
    [325, 96, 0.84, 28, 1],
    [410, 86, 0.72, 8, 2],
    [590, 82, 0.82, -14, 0],
    [680, 94, 0.94, 16, 1],
    [775, 82, 0.82, -22, 0],
    [875, 92, 0.78, 18, 2],
  ];
  blossoms.forEach(([x, y, s, r, t]) => drawAlmondBlossom(ctx, x, y, s, r, t));

  // Viền sáng mảnh mép dưới nắp
  ctx.fillStyle = "rgba(182, 234, 244, 0.35)";
  ctx.fillRect(0, H - 5, W, 5);

  return {
    canvas,
    texture: toTexture(canvas, { srgb: true, repeat: true, anisotropy: 4 }),
    sampler: createCanvasColorSampler(canvas),
  };
}

/* Bản đồ nổi nét cọ sơn dầu trên nắp thiếc (kênh dữ liệu tuyến tính NoColorSpace) */
export function buildLidBumpTexture(preloadedImg = null) {
  if (preloadedImg && preloadedImg.naturalWidth > 32) {
    return buildTextureFromImage(preloadedImg, 512, 344, { srgb: false, repeat: false, anisotropy: 4 }).texture;
  }
  const S = 256;
  const canvas = makeCanvas(S, S);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, S, S);
  const rng = createRng(4419);
  for (let i = 0; i < 420; i++) {
    const v = Math.round(112 + rng() * 32);
    ctx.strokeStyle = `rgb(${v},${v},${v})`;
    ctx.lineWidth = 2 + rng() * 3;
    ctx.beginPath();
    const x = rng() * S;
    const y = rng() * S;
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rng() - 0.5) * 28, y + (rng() - 0.5) * 18);
    ctx.stroke();
  }
  return toTexture(canvas, { srgb: false, repeat: true, anisotropy: 4 });
}

/* ==========================================================================
   3. Texture Thân Rương Thiếc Sơn Đen Nhám Mịn (Satin Matte Charcoal-Black Tin)
      Lấy mẫu màu chính xác từ ảnh thật (#201f20 — mịn satin, không sọc nâu gỉ)
   ========================================================================== */
export function buildAntiqueTinTextures() {
  const W = 512;
  const H = 512;
  const colorCanvas = makeCanvas(W, H);
  const cCtx = colorCanvas.getContext("2d");
  const roughCanvas = makeCanvas(W, H);
  const rCtx = roughCanvas.getContext("2d");
  const rng = createRng(7741);

  // Tông đen than satin chuẩn ảnh thực tế, giữ đủ sắc độ trung gian để khối 3D nổi rõ trên nền phòng đọc tối
  const g = cCtx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#242326");
  g.addColorStop(0.14, "#2f2e32");
  g.addColorStop(0.84, "#2a292d");
  g.addColorStop(1, "#212024");
  cCtx.fillStyle = g;
  cCtx.fillRect(0, 0, W, H);

  // Bản đồ độ nhám sơn tĩnh điện mịn (giá trị ~0.36..0.44 tuyến tính)
  rCtx.fillStyle = "#626262";
  rCtx.fillRect(0, 0, W, H);

  // Hạt sơn tĩnh điện siêu mịn (powder-coat micro-grain) — tạo độ chân thực khi bắt sáng góc nghiêng
  for (let i = 0; i < 1800; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const sz = 1.2 + rng() * 2.2;
    const v = rng() < 0.5 ? 255 : 0;
    cCtx.fillStyle = `rgba(${v},${v},${v},0.012)`;
    cCtx.fillRect(x, y, sz, sz);

    const rv = Math.round(86 + rng() * 28);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, y, sz * 1.4, sz * 1.4);
  }

  // Bóng khe mảnh rất nhẹ ngay sát mép trên (dưới váy nắp)
  const topAO = cCtx.createLinearGradient(0, 0, 0, 26);
  topAO.addColorStop(0, "rgba(0, 0, 0, 0.36)");
  topAO.addColorStop(1, "rgba(0, 0, 0, 0)");
  cCtx.fillStyle = topAO;
  cCtx.fillRect(0, 0, W, 26);

  return {
    colorCanvas,
    map: toTexture(colorCanvas, { srgb: true, repeat: true, anisotropy: 4 }),
    roughnessMap: toTexture(roughCanvas, { srgb: false, repeat: true, anisotropy: 4 }),
    sampler: createCanvasColorSampler(colorCanvas),
  };
}

/* ==========================================================================
   4. Texture Mặt Trước Ổ Khóa Hồng Phấn "tree" (Chuẩn ảnh chụp cận cảnh 1 & 2)
   ========================================================================== */
export function buildPadlockFaceTexture() {
  const W = 512;
  const H = 512;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext("2d");

  // Nền hồng phấn pastel đúc bóng mềm chuẩn ảnh thật (#fcdbe9 -> #f5c0d8 -> #e8a4c4)
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#fde1ee");
  bg.addColorStop(0.38, "#f6c4db");
  bg.addColorStop(0.76, "#eeaec9");
  bg.addColorStop(1, "#e299ba");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Ánh bóng đúc nhựa/satin nhẹ góc trên-trái
  const sheen = ctx.createRadialGradient(W * 0.30, H * 0.22, 16, W * 0.34, H * 0.28, W * 0.56);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.34)");
  sheen.addColorStop(0.55, "rgba(255, 236, 246, 0.06)");
  sheen.addColorStop(1, "rgba(186, 102, 142, 0.08)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  // Biểu tượng cây xanh da trời 3 tầng bầu bĩnh (#4d8df2 lấy mẫu trực tiếp từ ảnh 2)
  ctx.save();
  ctx.translate(W * 0.285, H * 0.175);
  ctx.scale(5.2, 5.45);

  ctx.fillStyle = "#4c8cf2";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(4.6, 0.2, 7.6, 4.6, 6.6, 10.6);
  ctx.bezierCurveTo(10.8, 12.8, 11.6, 20.0, 7.8, 25.0);
  ctx.bezierCurveTo(12.8, 28.4, 13.0, 39.2, 6.4, 44.6);
  ctx.bezierCurveTo(3.2, 47.0, -3.2, 47.0, -6.4, 44.6);
  ctx.bezierCurveTo(-13.0, 39.2, -12.8, 28.4, -7.8, 25.0);
  ctx.bezierCurveTo(-11.6, 20.0, -10.8, 12.8, -6.6, 10.6);
  ctx.bezierCurveTo(-7.6, 4.6, -4.6, 0.2, 0, 0);
  ctx.closePath();
  ctx.fill();

  // Thân cây xanh gọn ở đáy
  ctx.fillRect(-1.35, 43.2, 2.7, 11.2);

  // Gân thân & 4 nhánh chéo trắng mềm + các vệt chấm nét đứt trắng chuẩn ảnh 2
  ctx.strokeStyle = "#f9fcff";
  ctx.lineCap = "round";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(0, 9.5);
  ctx.lineTo(0, 49.5);
  ctx.stroke();

  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, 17.5); ctx.lineTo(-3.6, 12.8);
  ctx.moveTo(0, 24.5); ctx.lineTo(4.0, 19.4);
  ctx.moveTo(0, 32.0); ctx.lineTo(-4.8, 26.8);
  ctx.moveTo(0, 38.2); ctx.lineTo(4.6, 33.2);
  ctx.stroke();

  ctx.lineWidth = 0.95;
  const ticks = [
    [-3.4, 6.6, -3.4, 9.2],
    [3.4, 6.8, 3.4, 9.4],
    [-6.0, 17.6, -6.0, 20.4],
    [6.0, 17.0, 6.0, 19.8],
    [-6.8, 31.8, -6.8, 34.8],
    [6.6, 31.2, 6.6, 34.2],
    [-4.2, 39.5, -5.6, 41.2],
    [4.2, 39.5, 5.6, 41.2],
  ];
  ctx.beginPath();
  ticks.forEach(([x0, y0, x1, y1]) => {
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
  });
  ctx.stroke();
  ctx.restore();

  // Chữ viết tay "tree" mảnh nhẹ nghiêng duyên dáng màu trắng sữa dưới 3 ô bánh xe
  const drawTreeWord = (ox, oy, stroke, width) => {
    ctx.save();
    ctx.translate(W * 0.505 + ox, H * 0.745 + oy);
    ctx.scale(4.85, 4.85);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(3.0, 0.8);
    ctx.lineTo(0.8, 9.6);
    ctx.quadraticCurveTo(0.5, 11.7, 2.8, 11.3);
    ctx.moveTo(-1.0, 4.3);
    ctx.lineTo(4.8, 3.9);
    ctx.moveTo(7.6, 11.2);
    ctx.lineTo(8.8, 5.0);
    ctx.quadraticCurveTo(10.5, 4.0, 12.4, 5.2);
    ctx.moveTo(14.0, 8.2);
    ctx.quadraticCurveTo(18.8, 8.0, 18.8, 5.6);
    ctx.quadraticCurveTo(18.8, 4.3, 16.5, 4.5);
    ctx.quadraticCurveTo(14.0, 4.9, 13.8, 8.0);
    ctx.quadraticCurveTo(13.8, 11.2, 17.2, 10.9);
    ctx.quadraticCurveTo(18.8, 10.7, 19.9, 9.4);
    ctx.moveTo(21.8, 8.2);
    ctx.quadraticCurveTo(26.6, 8.0, 26.6, 5.6);
    ctx.quadraticCurveTo(26.6, 4.3, 24.3, 4.5);
    ctx.quadraticCurveTo(21.8, 4.9, 21.6, 8.0);
    ctx.quadraticCurveTo(21.6, 11.2, 25.0, 10.9);
    ctx.quadraticCurveTo(26.8, 10.6, 28.0, 9.0);
    ctx.stroke();
    ctx.restore();
  };
  drawTreeWord(1.0, 1.5, "rgba(160, 82, 118, 0.22)", 2.0);
  drawTreeWord(0, 0, "#fffcfe", 1.85);

  return {
    canvas,
    texture: toTexture(canvas, { srgb: true, anisotropy: 8 }),
    sampler: createCanvasColorSampler(canvas),
  };
}

/* ==========================================================================
   5. Texture Dải Bánh Xe Kim Loại Bạc Chrome Khía Răng & Số Khắc Chìm Sắc Nét (0–9)
      Tăng cỡ chữ lớn, đậm tương phản cao để đọc rõ cả ở góc cận cảnh lẫn Epilogue
   ========================================================================== */
export function buildDialWheelTexture() {
  const W = 128;
  const H = 1024;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#5c626d";
  ctx.fillRect(0, 0, W, H);

  const cellH = H / 10;
  for (let d = 0; d < 10; d++) {
    const y0 = d * cellH;
    const cy = y0 + cellH * 0.5;

    // Nền kim loại bạc sáng satin đều hơn ở vùng giữa để chữ số khắc tối nổi bật tuyệt đối
    const g = ctx.createLinearGradient(0, y0, W, y0);
    g.addColorStop(0, "#757c88");
    g.addColorStop(0.14, "#cfd6e0");
    g.addColorStop(0.35, "#f2f5f9");
    g.addColorStop(0.50, "#ffffff");
    g.addColorStop(0.65, "#f2f5f9");
    g.addColorStop(0.86, "#ccd3de");
    g.addColorStop(1, "#6d7480");
    ctx.fillStyle = g;
    ctx.fillRect(2, y0 + 5, W - 4, cellH - 10);

    // Rãnh khía ngang gọn sắc ở đúng mép chia ô số (nhường tối đa diện tích cho chữ số lớn)
    ctx.fillStyle = "#262b34";
    ctx.fillRect(0, y0, W, 5);
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fillRect(4, y0 + 5, W - 8, 2.5);
    ctx.fillStyle = "rgba(32, 36, 44, 0.42)";
    ctx.fillRect(4, y0 + cellH - 7.5, W - 8, 2.5);

    // Viền bóng nhẹ 2 mép đứng tạo khối trụ bánh xe kim loại
    ctx.fillStyle = "rgba(18, 22, 28, 0.28)";
    ctx.fillRect(0, y0, 5, cellH);
    ctx.fillRect(W - 5, y0, 5, cellH);

    // Chữ số khắc chìm cỡ lớn, nét dày đen tuyền + viền sáng chạm khắc mảnh -> cực kỳ dễ nhìn!
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '900 78px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.lineJoin = "round";

    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.fillText(String(d), W * 0.5, cy + 4.5);

    ctx.strokeStyle = "#090b0f";
    ctx.lineWidth = 3.2;
    ctx.strokeText(String(d), W * 0.5, cy + 2);
    ctx.fillStyle = "#0b0d12";
    ctx.fillText(String(d), W * 0.5, cy + 2);
  }

  return {
    canvas,
    texture: toTexture(canvas, { srgb: true, repeat: true, anisotropy: 8 }),
  };
}

/* ==========================================================================
   6. Texture Bóng Tiếp Xúc & Quầng Ánh Bàn Gỗ Dưới Chiếc Rương
   ========================================================================== */
export function buildFloorShadowTexture() {
  const S = 512;
  const canvas = makeCanvas(S, S);
  const ctx = canvas.getContext("2d");
  const r = S * 0.5;

  // Quầng mặt bàn ấm siêu dịu bao ngoài giúp tách sạch đường chân hộp thiếc đen khỏi nền tối
  const glow = ctx.createRadialGradient(r, r, r * 0.25, r, r, r);
  glow.addColorStop(0, "rgba(110, 88, 64, 0.22)");
  glow.addColorStop(0.62, "rgba(86, 68, 50, 0.14)");
  glow.addColorStop(0.85, "rgba(56, 44, 34, 0.05)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, S, S);

  // Bóng tiếp xúc đậm gọn ngay dưới đáy rương
  const g = ctx.createRadialGradient(r, r, r * 0.06, r, r, r * 0.64);
  g.addColorStop(0, "rgba(2, 1, 1, 0.94)");
  g.addColorStop(0.55, "rgba(4, 3, 2, 0.72)");
  g.addColorStop(0.84, "rgba(6, 5, 4, 0.20)");
  g.addColorStop(1, "rgba(6, 5, 4, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  return toTexture(canvas, { srgb: true, anisotropy: 2 });
}
