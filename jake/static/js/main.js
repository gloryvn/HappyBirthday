/* ==========================================================================
   GIẢI · HIỆN VẬT CHƯƠNG III — Jake 3D Photocard Showcase (main.js)
   Vanilla JS, CSS 3D transforms, requestAnimationFrame, Vietnamese UX.
   ========================================================================== */
(() => {
  "use strict";

  const CONFIG = {
    dragSensitivity: 0.4,   // độ xoay (deg) trên mỗi pixel kéo
    inertiaDamping: 2.6,    // càng lớn, quán tính tắt càng nhanh
    maxSpin: 900,           // deg/s tối đa khi thả chuột
    hoverTilt: 13,          // góc nghiêng tối đa theo chuột (deg)
    tiltRate: 7,            // tốc độ làm mượt (lerp) của nghiêng
    goalRate: 6.5,          // tốc độ về đích khi Lật / Đặt lại
    floatAmp: 0.011,        // biên độ lơ lửng tinh tế, tính theo bề rộng card
    tapMs: 320,             // khoảng thời gian tối đa giữa 2 lần chạm
    tapSlop: 8,             // px tối đa để vẫn tính là "chạm"
    startDate: "2024-02-06", // 06/02/2024 - mốc đếm ngày trên mặt sau
  };

  const STR = {
    hintPointer: "Kéo để xoay 360° · Nhấp đúp để đặt lại",
    hintTouch: "Kéo để xoay 360° · Chạm đúp để đặt lại",
    faceFront: "Mặt trước",
    faceBack: "Mặt sau",
  };

  const RAD = Math.PI / 180;

  const $ = (sel) => document.querySelector(sel);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const wrapDev = (a) => ((((a + 90) % 180) + 180) % 180) - 90;

  const el = {
    stage: $("#stage"),
    card: $("#card"),
    shadow: $("#shadow"),
    aura: $("#aura"),
    hint: $("#hint"),
    faceState: $("#face-state"),
    dayCount: $("#day-count"),
    flip: $("#btn-flip"),
    reset: $("#btn-reset"),
  };

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isTouch = window.matchMedia("(pointer: coarse)").matches;

  const state = {
    yaw: 0,
    pitch: 0,
    vYaw: 0,
    vPitch: 0,
    tilt: { x: 0, y: 0 },
    goal: null,
    dragging: false,
    hover: false,
    pointer: { x: 0, y: 0 },
    idle: 1,
    showingBack: false,
  };

  const size = { w: 300, h: 464 };

  function measure() {
    size.w = el.card.offsetWidth || size.w;
    size.h = el.card.offsetHeight || size.h;
  }

  function applyRatio(img) {
    if (!img.naturalWidth || !img.naturalHeight) return;
    document.documentElement.style.setProperty("--ratio", (img.naturalWidth / img.naturalHeight).toFixed(4));
    measure();
  }

  function initImages() {
    document.querySelectorAll(".face").forEach((face) => {
      const img = face.querySelector("img");
      if (!img) { face.classList.add("is-missing"); return; }
      const isFront = face.classList.contains("face--front");
      const ok = () => {
        face.classList.add("is-loaded");
        if (isFront) applyRatio(img);
        if (typeof img.decode === "function") img.decode().catch(() => {});
      };
      const fail = () => face.classList.add("is-missing");
      img.addEventListener("load", ok);
      img.addEventListener("error", fail);
      if (img.complete) (img.naturalWidth > 0 ? ok : fail)();
    });
  }

  function flipCard() {
    state.vYaw = state.vPitch = 0;
    state.goal = {
      yaw: (Math.round(state.yaw / 180) + 1) * 180,
      pitch: Math.round(state.pitch / 360) * 360,
    };
  }

  function resetCard() {
    state.vYaw = state.vPitch = 0;
    state.goal = {
      yaw: Math.round(state.yaw / 360) * 360,
      pitch: Math.round(state.pitch / 360) * 360,
    };
  }

  const Input = (() => {
    let drag = null;
    let lastTap = 0;

    function setHover(e) {
      state.pointer.x = clamp((e.clientX / window.innerWidth - 0.5) * 2, -1, 1);
      state.pointer.y = clamp((e.clientY / window.innerHeight - 0.5) * 2, -1, 1);
      state.hover = true;
    }

    function onDown(e) {
      if (e.target.closest(".controls")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (drag) return;

      drag = {
        id: e.pointerId,
        lastX: e.clientX,
        lastY: e.clientY,
        lastT: performance.now(),
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      };
      state.dragging = true;
      state.goal = null;
      state.vYaw = state.vPitch = 0;
      el.stage.classList.add("is-dragging");
      try { el.stage.setPointerCapture(e.pointerId); } catch (_) {}
    }

    function onMove(e) {
      if (drag && e.pointerId === drag.id) {
        const now = performance.now();
        const dx = e.clientX - drag.lastX;
        const dy = e.clientY - drag.lastY;
        const dt = Math.max(1, now - drag.lastT) / 1000;

        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > CONFIG.tapSlop) {
          drag.moved = true;
        }

        const dYaw = dx * CONFIG.dragSensitivity;
        const dPitch = -dy * CONFIG.dragSensitivity;
        state.yaw += dYaw;
        state.pitch += dPitch;

        const k = 0.5;
        state.vYaw = clamp(state.vYaw * (1 - k) + (dYaw / dt) * k, -CONFIG.maxSpin, CONFIG.maxSpin);
        state.vPitch = clamp(state.vPitch * (1 - k) + (dPitch / dt) * k, -CONFIG.maxSpin, CONFIG.maxSpin);

        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
        drag.lastT = now;
      } else if (e.pointerType === "mouse" && !drag) {
        setHover(e);
      }
    }

    function onUp(e) {
      if (!drag || e.pointerId !== drag.id) return;
      const now = performance.now();

      if (now - drag.lastT > 90) state.vYaw = state.vPitch = 0;

      if (e.type === "pointerup" && !drag.moved) {
        if (now - lastTap < CONFIG.tapMs) {
          lastTap = 0;
          resetCard();
        } else {
          lastTap = now;
        }
      } else {
        lastTap = 0;
      }

      state.dragging = false;
      drag = null;
      el.stage.classList.remove("is-dragging");
      try { el.stage.releasePointerCapture(e.pointerId); } catch (_) {}
      if (e.pointerType === "mouse") setHover(e);
    }

    function onKey(e) {
      if (e.target.closest("button, input, textarea")) return;
      if (e.key === "f" || e.key === "F" || e.key === " ") {
        e.preventDefault();
        flipCard();
      } else if (e.key === "r" || e.key === "R" || e.key === "Escape") {
        e.preventDefault();
        resetCard();
      }
    }

    function init() {
      el.stage.addEventListener("pointerdown", onDown);
      el.stage.addEventListener("pointermove", onMove);
      el.stage.addEventListener("pointerup", onUp);
      el.stage.addEventListener("pointercancel", onUp);
      el.stage.addEventListener("contextmenu", (e) => e.preventDefault());
      document.documentElement.addEventListener("mouseleave", () => { state.hover = false; });
      window.addEventListener("blur", () => { state.hover = false; });
      window.addEventListener("keydown", onKey);
    }

    return { init };
  })();

  const DayCounter = (() => {
    const [startYear, startMonth, startDay] = CONFIG.startDate.split("-").map(Number);
    const START = Date.UTC(startYear, startMonth - 1, startDay);
    const MS_DAY = 86400000;
    let timer = 0;

    function count() {
      const now = new Date();
      const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
      return Math.max(0, Math.round((today - START) / MS_DAY));
    }

    function schedule() {
      clearTimeout(timer);
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 250);
      timer = setTimeout(update, Math.max(1000, next - now));
    }

    function update() {
      el.dayCount.textContent = String(count());
      schedule();
    }

    function init() {
      if (!el.dayCount) return;
      update();
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) update();
      });
    }

    return { init };
  })();

  function update(dt) {
    if (state.goal) {
      const k = 1 - Math.exp(-CONFIG.goalRate * dt);
      state.yaw += (state.goal.yaw - state.yaw) * k;
      state.pitch += (state.goal.pitch - state.pitch) * k;
      if (Math.abs(state.goal.yaw - state.yaw) < 0.05 && Math.abs(state.goal.pitch - state.pitch) < 0.05) {
        state.yaw = (((state.goal.yaw % 360) + 360) % 360);
        state.pitch = (((state.goal.pitch % 360) + 360) % 360);
        state.goal = null;
      }
    } else if (!state.dragging) {
      state.yaw += state.vYaw * dt;
      state.pitch += state.vPitch * dt;
      const damp = Math.exp(-CONFIG.inertiaDamping * dt);
      state.vYaw *= damp;
      state.vPitch *= damp;
      if (Math.abs(state.vYaw) < 1) state.vYaw = 0;
      if (Math.abs(state.vPitch) < 1) state.vPitch = 0;
    }

    let tx = 0;
    let ty = 0;
    if (!state.dragging && state.hover) {
      tx = -state.pointer.y * CONFIG.hoverTilt;
      ty = state.pointer.x * CONFIG.hoverTilt;
    }
    const k = 1 - Math.exp(-CONFIG.tiltRate * dt);
    state.tilt.x += (tx - state.tilt.x) * k;
    state.tilt.y += (ty - state.tilt.y) * k;

    const idleTarget = state.dragging || state.goal ? 0.25 : 1;
    state.idle += (idleTarget - state.idle) * k;
  }

  function render(now) {
    const t = now / 1000;
    const amp = reduceMotion ? 0 : state.idle;

    const floatY = Math.sin(t * 1.05) * CONFIG.floatAmp * size.w * amp;
    const floatRX = Math.sin(t * 0.78) * 1.4 * amp;
    const floatRY = Math.cos(t * 0.62) * 1.9 * amp;

    const rx = state.pitch + state.tilt.x + floatRX;
    const ry = state.yaw + state.tilt.y + floatRY;

    el.card.style.transform =
      `translate3d(0, ${floatY.toFixed(2)}px, 0) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg)`;

    const frontNormalZ = Math.cos(rx * RAD) * Math.cos(ry * RAD);
    const isBack = frontNormalZ < -0.1;
    if (isBack !== state.showingBack) {
      state.showingBack = isBack;
      if (el.faceState) {
        el.faceState.textContent = isBack ? STR.faceBack : STR.faceFront;
      }
    }

    const devX = wrapDev(rx);
    const devY = wrapDev(ry);
    const nx = clamp(devY / 32, -1, 1);
    const ny = clamp(-devX / 32, -1, 1);
    const cosX = Math.cos(devX * RAD);
    const cosY = Math.cos(devY * RAD);
    const facing = cosX * cosY;
    const mag = Math.min(1, Math.hypot(devX, devY) / 35);

    const style = el.card.style;
    style.setProperty("--mx", `${(50 + nx * 50).toFixed(1)}%`);
    style.setProperty("--my", `${(50 + ny * 50).toFixed(1)}%`);
    style.setProperty("--sx", `${(50 - nx * 30).toFixed(1)}%`);
    style.setProperty("--glare", (facing * (0.28 + 0.72 * mag)).toFixed(3));

    const bob = floatY / Math.max(1, CONFIG.floatAmp * size.w);
    const shX = -nx * size.w * 0.14;
    const shY = size.h * 0.5 + size.w * 0.19;
    const scale = (1 + clamp(bob, -1, 1) * 0.06);
    const squash = 0.35 + 0.65 * Math.max(0, cosY);
    el.shadow.style.transform =
      `translate(calc(-50% + ${shX.toFixed(1)}px), ${shY.toFixed(1)}px) scale(${(scale * squash).toFixed(3)}, ${scale.toFixed(3)})`;
    el.shadow.style.opacity = ((0.58 + 0.34 * Math.max(0, facing)) * (1 - 0.15 * Math.max(0, -bob))).toFixed(3);

    el.aura.style.transform = `translate3d(${(nx * 22).toFixed(1)}px, ${(-ny * 22).toFixed(1)}px, 0)`;
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    update(dt);
    render(now);
    requestAnimationFrame(frame);
  }

  function init() {
    el.hint.textContent = isTouch ? STR.hintTouch : STR.hintPointer;
    initImages();
    measure();
    Input.init();
    DayCounter.init();

    el.flip.addEventListener("click", flipCard);
    el.reset.addEventListener("click", resetCard);

    window.addEventListener("resize", measure);
    document.addEventListener("visibilitychange", () => { last = performance.now(); });

    requestAnimationFrame(frame);
  }

  init();
})();
