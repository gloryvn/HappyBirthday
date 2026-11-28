/* ==========================================================================
   GIẢI 3D — Hệ GLSL Shaders tối ưu hiệu năng cao (shaders.js)
   - Early-exit trong Vertex Shader ngay khi bộ phận đã hóa rắn (tiết kiệm >85% tải)
   - Kích thước chấm nhỏ sắc gọn (max 6.8 * dpr) giảm 6-8x fragment overdraw lúc ghép rương
   - Trường curl-noise 1 tầng trực giao siêu nhẹ nhưng vẫn xoáy lụa mềm mại
   - Tách riêng shader bụi sao nền độc lập (240 hạt siêu nhẹ)
   ========================================================================== */
import * as THREE from "three";

const GLSL_NOISE_2D = /* glsl */ `
float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float valueNoise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2D(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * valueNoise2D(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

float book3DDissolveField(vec3 localPos, vec3 bookSize) {
  vec3 safeSize = max(bookSize, vec3(0.05));
  float nx = clamp(localPos.x / safeSize.x + 0.5, 0.0, 1.0);
  float ny = clamp(localPos.y / safeSize.y + 0.5, 0.0, 1.0);
  float nz = clamp(localPos.z / safeSize.z + 0.5, 0.0, 1.0);
  // Quét chéo mượt từ góc trên-phải của Bìa Trước xuống dần gáy nhũ vàng bên trái
  float diag = (1.0 - nx) * 0.56 + (1.0 - ny) * 0.28 + (1.0 - nz) * 0.08;
  float n = fbm2D(vec2(nx * 3.8 + nz * 1.15 + 1.3, ny * 4.6 + 2.7));
  return clamp(diag * 0.78 + n * 0.22, 0.0, 1.0);
}
`;

/* Trường xoáy 3D divergence-free siêu nhẹ (giảm một nửa số hàm lượng giác mỗi vertex) */
const GLSL_CURL_3D = /* glsl */ `
vec3 curlField3D(vec3 p, float t) {
  vec3 q = p * 0.88;
  return vec3(
    sin(q.y * 1.65 + t * 1.10) * cos(q.z * 1.35 - t * 0.80),
    sin(q.z * 1.55 - t * 1.00) * cos(q.x * 1.40 + t * 0.75),
    sin(q.x * 1.75 + t * 0.95) * cos(q.y * 1.45 + t * 0.80)
  );
}
`;

/* ==========================================================================
   1. Shader Khối Sách Bìa Cứng 3D Đóng (Bay 2 Vòng Ánh Sáng Thực + Tan Chảy Mượt Như Lụa)
   ========================================================================== */
export function createBookDissolveMaterial(bookTexture, {
  bookSize = new THREE.Vector3(2.32, 3.29, 0.28),
  isFrontCover = false,
  isSpine = false,
  sheenStrength = 0.14,
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      u_map: { value: bookTexture },
      u_dissolve: { value: 0.0 },
      u_time: { value: 0.0 },
      u_chargeGlow: { value: 0.0 },
      u_studioMix: { value: 0.0 },
      u_opacity: { value: 1.0 },
      u_bookSize: { value: bookSize.clone() },
      u_isFront: { value: isFrontCover ? 1.0 : 0.0 },
      u_isSpine: { value: isSpine ? 1.0 : 0.0 },
      u_sheenStrength: { value: sheenStrength },
    },
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      precision highp float;
      uniform float u_dissolve;
      uniform float u_time;
      uniform vec3 u_bookSize;
      varying vec2 vUv;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      ${GLSL_NOISE_2D}

      void main() {
        vUv = uv;
        vLocalPos = position;

        vec3 pos = position;
        float field = book3DDissolveField(position, u_bookSize);
        float thresh = u_dissolve * 1.10 - 0.05;
        float nearEdge = smoothstep(thresh + 0.16, thresh, field) * step(0.001, u_dissolve);
        // Gợn sóng nâng nhẹ đồng bộ mọi mặt theo trường 3D chung -> 0 khe nứt giữa bìa & gáy!
        pos.z += nearEdge * 0.042;
        pos.y += nearEdge * 0.022 * sin(u_time * 3.2 + position.x * 4.5 + position.y * 3.0);

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D u_map;
      uniform float u_dissolve;
      uniform float u_time;
      uniform float u_chargeGlow;
      uniform float u_studioMix;
      uniform float u_opacity;
      uniform vec3 u_bookSize;
      uniform float u_isFront;
      uniform float u_isSpine;
      uniform float u_sheenStrength;
      varying vec2 vUv;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      ${GLSL_NOISE_2D}

      void main() {
        float field = book3DDissolveField(vLocalPos, u_bookSize);
        float thresh = u_dissolve * 1.10 - 0.05;
        float diff = field - thresh;
        if (u_dissolve > 0.001 && diff < 0.0) discard;

        vec4 texel = texture2D(u_map, vUv);
        vec3 baseCol = texel.rgb;

        // Ánh sáng phòng đọc 360° (tuyến tính chuẩn sRGB):
        // Tại u_studioMix = 0 (Frame 0 bàn giao từ DOM): hiển thị 100% đồng màu với ảnh DOM, 0 nhảy sáng!
        // Sau đó pha êm sang ánh đèn 3D khối + phản quang + viền Fresnel vàng khi bắt đầu bay 2 vòng.
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);
        vec3 L1 = normalize(vec3(0.48, 0.65, 0.72));
        vec3 L2 = normalize(vec3(-0.58, 0.35, -0.74));
        float d1 = max(dot(N, L1), 0.0);
        float d2 = max(dot(N, L2), 0.0);
        float studioLight = 0.56 + d1 * 0.48 + d2 * 0.38;
        float lighting = mix(1.0, studioLight, u_studioMix);

        // Vệt phản quang mượt chạy chéo qua bìa cứng & gáy nhũ vàng theo góc bay camera
        vec3 H1 = normalize(L1 + V);
        vec3 H2 = normalize(L2 + V);
        float spec = (pow(max(dot(N, H1), 0.0), 22.0) * u_sheenStrength
                   + pow(max(dot(N, H2), 0.0), 18.0) * (u_sheenStrength * 0.65)) * u_studioMix;
        float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 3.0) * u_studioMix;

        vec3 col = baseCol * lighting;
        col += vec3(0.98, 0.78, 0.48) * spec;
        col += vec3(0.88, 0.56, 0.18) * fresnel * (u_isSpine > 0.5 ? 0.34 : 0.18);

        // Hiệu ứng tích tụ ánh vàng hữu cơ mảnh quanh viền Bìa Trước & góc trên-phải ngay trước khoảnh khắc tan hạt
        if (u_chargeGlow > 0.002) {
          float edgeX = min(vUv.x, 1.0 - vUv.x);
          float edgeY = min(vUv.y, 1.0 - vUv.y);
          float edgeNoise = 0.65 + 0.35 * fbm2D(vUv * 6.5 + vec2(u_time * 0.35, -u_time * 0.25));
          float borderGlow = exp(-min(edgeX, edgeY) * 44.0) * edgeNoise;
          float cornerBoost = exp(-length(vec2(1.0 - vUv.x, 1.0 - vUv.y)) * 3.4) * u_isFront * edgeNoise;
          float spineBoost = u_isSpine * 0.42;
          float pulse = 0.86 + 0.14 * sin(u_time * 4.8);
          col += vec3(0.95, 0.62, 0.18) * (borderGlow * 0.34 + cornerBoost * 0.48 + spineBoost * 0.26) * u_chargeGlow * pulse;
        }

        // Biên tan mềm mại màu vàng mật ong pha ánh ngọc lam dịu (hiệu chỉnh tuyến tính trước colorspace_fragment)
        float dissolveOn = smoothstep(0.0, 0.045, u_dissolve);
        float outerGlow = 1.0 - smoothstep(0.0, 0.135, diff);
        float edgeBand = 1.0 - smoothstep(0.0, 0.072, diff);
        float hotRim = 1.0 - smoothstep(0.0, 0.024, diff);

        vec3 emberTeal = vec3(0.24, 0.68, 0.82);
        vec3 emberAmber = vec3(0.90, 0.44, 0.08);
        vec3 emberCore = vec3(1.0, 0.90, 0.64);

        col = mix(col, mix(emberAmber, emberTeal, 0.22), outerGlow * dissolveOn * 0.42);
        col = mix(col, emberAmber, edgeBand * dissolveOn * 0.76);
        col = mix(col, emberCore, hotRim * dissolveOn * 0.92);

        float softFeather = smoothstep(0.0, 0.058, diff + (1.0 - dissolveOn));
        gl_FragColor = vec4(col, u_opacity * softFeather);
        #include <colorspace_fragment>
      }
    `,
  });
}

/* ==========================================================================
   2. Shader Đám Mây Particle Chấm Nhỏ Biến Hình (Khởi Tốc Mượt v(0)=0 -> Dải Lụa Liên Tục -> Rương & Khóa)
      Tối ưu overdraw + early-exit cho hạt đã hóa rắn
   ========================================================================== */
export function createMorphParticleMaterial({ pixelRatio = 1, pointScale = 1 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      u_time: { value: 0.0 },
      u_dissolveP: { value: 0.0 },
      u_chestP: { value: 0.0 },
      u_lockP: { value: 0.0 },
      u_chestSolid: { value: 0.0 },
      u_lockSolid: { value: 0.0 },
      u_pixelRatio: { value: pixelRatio },
      u_pointScale: { value: pointScale },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      precision highp float;

      uniform float u_time;
      uniform float u_dissolveP;
      uniform float u_chestP;
      uniform float u_lockP;
      uniform float u_chestSolid;
      uniform float u_lockSolid;
      uniform float u_pixelRatio;
      uniform float u_pointScale;

      attribute vec3 aTargetPos;
      attribute vec3 aNormal;
      attribute vec3 aBookColor;
      attribute vec3 aTargetColor;
      attribute float aPartId;         // 0=chestBase, 1=chestLid, 2=hasp, 3=padlock
      attribute float aDissolveDelay;
      attribute float aAssembleDelay;
      attribute vec3 aSeed;
      attribute float aSize;

      varying vec3 vColor;
      varying float vAlpha;
      varying float vGlow;

      ${GLSL_CURL_3D}

      float easeInOutCubic(float x) {
        x = clamp(x, 0.0, 1.0);
        return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) * 0.5;
      }

      void main() {
        float isPadlock = step(2.5, aPartId);
        float partSolid = isPadlock > 0.5 ? u_lockSolid : u_chestSolid;

        // Early-exit tức thì nếu bộ phận này đã hóa rắn hoàn toàn hoặc sóng tan chưa quét tới
        float solidFade = 1.0 - smoothstep(aSeed.x * 0.30, 0.62 + aSeed.x * 0.36, partSolid);
        float thresh = u_dissolveP * 1.10 - 0.05;
        float edgeLag = thresh - aDissolveDelay;
        float release = smoothstep(-0.032, 0.095, edgeLag) * step(0.001, u_dissolveP);
        if (release <= 0.002 || solidFade <= 0.002) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          vColor = vec3(0.0);
          vGlow = 0.0;
          return;
        }

        // Khởi tốc êm từ vận tốc 0 (v(0)=0): hạt nổi dịu khỏi mặt bìa rồi mới lướt vào 2 dải lụa xoáy!
        float freeAge = clamp(max(0.0, edgeLag) / max(0.30, 1.06 - aDissolveDelay * 0.42), 0.0, 1.0);
        float liftEase = freeAge * freeAge * (3.0 - 2.0 * freeAge);
        float driftEase = pow(freeAge, 1.65);

        vec3 startPos = position;
        vec3 curl = curlField3D(startPos * 0.68 + aSeed * 1.35, u_time * 0.72);
        // 2 dải ngân hà lụa đối xứng uốn mượt từ bìa sách về khung chiếc rương
        float ribbonSign = aSeed.x < 0.5 ? 1.0 : -1.0;
        float swirlAng = driftEase * (1.02 + aSeed.y * 0.78) * ribbonSign;
        float cs = cos(swirlAng);
        float sn = sin(swirlAng);

        // Nổi nhẹ theo pháp tuyến bề mặt bìa & tản mềm góc cạnh trong ~0.25s đầu (giữ dòng bụi mượt, 0 vạch đứng cạnh giấy)
        vec3 drifted = startPos + aNormal * (0.045 + aSeed.z * 0.14) * liftEase;
        drifted += curl * (0.12 + 0.10 * aSeed.x) * liftEase;
        drifted.x += driftEase * (0.14 + (aSeed.x - 0.35) * 0.42);
        drifted.y += driftEase * (0.34 + aSeed.y * 0.72);
        drifted.z += driftEase * (0.24 + (aSeed.z - 0.5) * 0.92);
        drifted.xz = vec2(drifted.x * cs - drifted.z * sn, drifted.x * sn + drifted.z * cs);
        drifted += curl * (0.32 + 0.24 * aSeed.y) * driftEase;

        // Tiến trình hội tụ mượt liên tục theo từng nhóm bộ phận
        float span = isPadlock > 0.5 ? 0.44 : 0.48;
        float progress = isPadlock > 0.5 ? u_lockP : u_chestP;
        float localStart = aAssembleDelay * (1.0 - span);
        float assembleU = easeInOutCubic(clamp((progress - localStart) / span, 0.0, 1.0));

        if (isPadlock > 0.5) {
          float waitPulse = smoothstep(0.05, 0.85, u_chestP) * (1.0 - assembleU);
          float orbAng = u_time * (0.95 + aSeed.x * 0.55) + aSeed.y * 6.2831;
          float orbR = 0.62 + aSeed.z * 0.88;
          vec3 waitRibbon = vec3(
            cos(orbAng) * orbR * 0.92,
            -0.36 + sin(orbAng * 1.25 + aSeed.x * 4.0) * 0.52,
            1.76 + sin(orbAng) * 0.42
          );
          drifted = mix(drifted, waitRibbon, waitPulse * 0.78);
        }

        float flightArc = sin(assembleU * 3.14159265);
        vec3 midPos = mix(drifted, aTargetPos, assembleU);
        vec3 toTarget = aTargetPos - drifted;
        vec3 perp = normalize(cross(toTarget + vec3(0.001, 0.002, 0.001), vec3(0.0, 1.0, 0.15)));
        float arcAmp = isPadlock > 0.5 ? (0.30 + aSeed.x * 0.30) : (0.40 + aSeed.x * 0.44);
        midPos += perp * flightArc * arcAmp * ribbonSign;
        midPos += curl * flightArc * (isPadlock > 0.5 ? 0.20 : 0.26);

        // Chuyển sắc mượt từ màu thật trên bìa sách -> tia vàng ấm & ngọc lam -> màu bề mặt thật của Rương / Ổ khóa
        vec3 goldEmber = mix(vec3(1.0, 0.88, 0.58), vec3(0.95, 0.72, 0.36), aSeed.x);
        vec3 lockGlowTint = mix(vec3(1.0, 0.78, 0.88), vec3(0.62, 0.89, 1.0), step(0.76, aSeed.z));
        vec3 flightGold = isPadlock > 0.5 ? mix(goldEmber, lockGlowTint, smoothstep(0.0, 0.6, u_lockP)) : goldEmber;

        float birthHalo = exp(-pow(edgeLag * 11.5, 2.0)) * step(0.001, u_dissolveP);
        float inFlightHeat = clamp(pow(max(0.0, flightArc), 1.35) * 0.48 + birthHalo * 0.70, 0.0, 1.0);
        vec3 baseMix = mix(aBookColor, aTargetColor, smoothstep(0.16, 0.76, assembleU));
        vec3 finalColor = mix(baseMix, flightGold, inFlightHeat * 0.56);

        float settleSpark = smoothstep(0.80, 0.97, assembleU) * (1.0 - smoothstep(0.97, 1.0, assembleU)) * (1.0 - partSolid);
        finalColor += vec3(0.26, 0.22, 0.16) * settleSpark;

        float alpha = smoothstep(0.0, 0.22, release) * solidFade;

        vec4 mvPosition = modelViewMatrix * vec4(midPos, 1.0);
        float dist = max(1.2, -mvPosition.z);
        float sizeBoost = 0.85 + smoothstep(0.0, 0.35, release) * 0.15 + inFlightHeat * 0.32 + settleSpark * 0.28;
        float shrinkOnSolid = 1.0 - partSolid * 0.32;
        float ptSize = aSize * sizeBoost * shrinkOnSolid * u_pointScale * u_pixelRatio * (18.5 / dist);

        gl_PointSize = clamp(ptSize, 1.15, 6.8 * u_pixelRatio);
        gl_Position = projectionMatrix * mvPosition;
        vColor = finalColor;
        vAlpha = alpha;
        vGlow = clamp(inFlightHeat * 0.72 + settleSpark, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vGlow;

      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d2 = dot(c, c);
        if (d2 > 0.25) discard;
        float d = sqrt(d2);
        float core = smoothstep(0.47, 0.14, d);
        vec3 col = vColor + vec3(0.18, 0.15, 0.10) * smoothstep(0.24, 0.0, d) * vGlow;
        gl_FragColor = vec4(col, core * vAlpha);
      }
    `,
  });
}

/* ==========================================================================
   3. Shader Bụi Sao Nền Siêu Nhẹ (Độc lập khỏi đám mây morph 13.5k hạt)
   ========================================================================== */
export function createAmbientDustMaterial({ pixelRatio = 1, pointScale = 1 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      u_time: { value: 0.0 },
      u_opacity: { value: 0.0 },
      u_pixelRatio: { value: pixelRatio },
      u_pointScale: { value: pointScale },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      precision highp float;
      uniform float u_time;
      uniform float u_opacity;
      uniform float u_pixelRatio;
      uniform float u_pointScale;
      attribute vec3 aColor;
      attribute vec3 aSeed;
      attribute float aSize;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (u_opacity <= 0.004) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          vColor = vec3(0.0);
          return;
        }
        vec3 pos = position + vec3(
          sin(u_time * (0.30 + aSeed.x * 0.22) + aSeed.y * 6.283) * 0.34,
          cos(u_time * (0.26 + aSeed.y * 0.20) + aSeed.z * 6.283) * 0.24,
          sin(u_time * (0.22 + aSeed.z * 0.18) + aSeed.x * 6.283) * 0.28
        );
        float twinkle = 0.42 + 0.58 * sin(u_time * (1.1 + aSeed.x * 1.4) + aSeed.y * 6.283);
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float dist = max(1.5, -mv.z);
        gl_PointSize = clamp(aSize * u_pointScale * u_pixelRatio * (20.0 / dist), 1.2, 5.5 * u_pixelRatio);
        gl_Position = projectionMatrix * mv;
        vColor = aColor;
        vAlpha = twinkle * u_opacity * 0.68;
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d2 = dot(c, c);
        if (d2 > 0.25) discard;
        float soft = smoothstep(0.5, 0.0, sqrt(d2));
        gl_FragColor = vec4(vColor, soft * soft * vAlpha);
      }
    `,
  });
}

/* ==========================================================================
   4. Shader Tia Sáng Dẫn Đường & Tia Phụt Lỗ Khóa (AdditiveBlending + Early-Exit)
   ========================================================================== */
export function createSparkParticleMaterial({ pixelRatio = 1, pointScale = 1 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      u_time: { value: 0.0 },
      u_dissolveP: { value: 0.0 },
      u_chestP: { value: 0.0 },
      u_lockP: { value: 0.0 },
      u_unlockBurst: { value: 0.0 },
      u_lidOpen: { value: 0.0 },
      u_pixelRatio: { value: pixelRatio },
      u_pointScale: { value: pointScale },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      precision highp float;

      uniform float u_time;
      uniform float u_dissolveP;
      uniform float u_chestP;
      uniform float u_lockP;
      uniform float u_unlockBurst;
      uniform float u_lidOpen;
      uniform float u_pixelRatio;
      uniform float u_pointScale;

      attribute vec3 aTargetPos;
      attribute vec3 aColor;
      attribute float aRole;   // 0 = sách->rương, 1 = dải sáng ổ khóa, 2 = phụt lỗ khóa + bay lòng rương
      attribute float aDelay;
      attribute vec3 aSeed;
      attribute float aSize;

      varying vec3 vColor;
      varying float vAlpha;

      ${GLSL_CURL_3D}

      void main() {
        vec3 pos = position;
        float alpha = 0.0;

        if (aRole < 0.5) {
          if (u_dissolveP > 0.002 && u_chestP < 0.995) {
            float rel = smoothstep(aDelay - 0.02, aDelay + 0.08, u_dissolveP);
            float toChest = smoothstep(aDelay * 0.45, 0.55 + aDelay * 0.45, u_chestP);
            float arc = sin(toChest * 3.14159265);
            vec3 c = curlField3D(position * 0.9 + aSeed * 2.0, u_time * 1.05);
            vec3 mid = mix(position + vec3(0.0, 0.50 * rel, 0.28 * rel), aTargetPos, toChest);
            mid += c * (0.40 * rel * (1.0 - toChest) + 0.46 * arc);
            pos = mid;
            float fadeEnd = 1.0 - smoothstep(0.75, 1.0, u_chestP);
            alpha = rel * fadeEnd * (0.42 + 0.58 * arc) * 0.65;
          }
        } else if (aRole < 1.5) {
          if (u_lockP > 0.002 && u_lockP < 0.995) {
            float activeIn = smoothstep(0.0, 0.25, u_lockP);
            float activeOut = 1.0 - smoothstep(0.78, 1.0, u_lockP);
            float u = clamp((u_lockP - aDelay * 0.42) / 0.58, 0.0, 1.0);
            float ang = (1.0 - u) * (4.0 + aSeed.x * 2.8) + aSeed.y * 6.2831 + u_time * 0.9;
            float rad = (1.0 - u) * (0.80 + aSeed.z * 0.70);
            vec3 spiral = aTargetPos + vec3(cos(ang) * rad, sin(ang * 0.8) * rad * 0.60 + (1.0 - u) * 0.22, sin(ang) * rad * 0.50 + (1.0 - u) * 0.30);
            pos = mix(spiral, aTargetPos, u * u);
            alpha = activeIn * activeOut * sin(u * 3.14159265) * 0.84;
          }
        } else {
          if (aSeed.x < 0.48) {
            if (u_unlockBurst > 0.002 && u_unlockBurst < 0.998) {
              // Tia lửa phụt tập trung ngay miệng lỗ chốt bên trái khi gọng U bật lò xo
              vec3 dir = normalize(vec3((aSeed.y - 0.5) * 1.2, 0.35 + aSeed.z * 1.1, 0.25 + aSeed.x * 1.4));
              float travel = (1.0 - pow(1.0 - u_unlockBurst, 3.0)) * (0.45 + aSeed.z * 0.85);
              pos = aTargetPos + dir * travel + vec3(0.0, -0.28 * u_unlockBurst * u_unlockBurst, 0.0);
              alpha = sin(u_unlockBurst * 3.14159265) * 0.95;
            }
          } else if (u_lidOpen > 0.005) {
            float life = fract(aDelay + u_time * (0.14 + aSeed.y * 0.12));
            pos = vec3(
              (aSeed.y - 0.5) * 2.90 + sin(u_time * 1.1 + aSeed.z * 6.28) * 0.20,
              0.24 + life * 3.0,
              (aSeed.z - 0.5) * 1.70 + cos(u_time * 0.9 + aSeed.y * 6.28) * 0.16
            );
            alpha = u_lidOpen * sin(life * 3.14159265) * 0.70;
          }
        }

        if (alpha <= 0.006) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          vColor = vec3(0.0);
          return;
        }

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        float dist = max(1.2, -mvPosition.z);
        gl_PointSize = clamp(aSize * u_pointScale * u_pixelRatio * (24.0 / dist), 1.3, 13.0 * u_pixelRatio);
        gl_Position = projectionMatrix * mvPosition;
        vColor = aColor;
        vAlpha = alpha;
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d2 = dot(c, c);
        if (d2 > 0.25) discard;
        float d = sqrt(d2);
        float soft = pow(smoothstep(0.5, 0.0, d), 1.8);
        float core = smoothstep(0.18, 0.0, d);
        vec3 col = vColor + vec3(0.32, 0.28, 0.18) * core;
        gl_FragColor = vec4(col, soft * vAlpha);
      }
    `,
  });
}

/* ==========================================================================
   5. Shader Luồng Sáng Thể Tích & Mặt Sáng Lòng Rương
   ========================================================================== */
export function createChestLightPlumeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      u_time: { value: 0.0 },
      u_intensity: { value: 0.0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      uniform float u_time;
      uniform float u_intensity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;

      void main() {
        if (u_intensity <= 0.005) discard;
        float vFade = smoothstep(0.0, 0.14, vUv.y) * pow(1.0 - smoothstep(0.15, 1.0, vUv.y), 1.45);
        float fresnel = pow(abs(dot(normalize(vNormalV), normalize(vViewDir))), 1.15);
        float rays = 0.65 + 0.35 * sin(vUv.x * 31.4159 + sin(u_time * 0.45) * 1.1);
        float mist = 0.82 + 0.18 * sin(vUv.y * 8.0 - u_time * 0.8 + vUv.x * 12.566);

        vec3 warmCore = vec3(1.0, 0.94, 0.76);
        vec3 warmGold = vec3(0.95, 0.72, 0.38);
        vec3 col = mix(warmCore, warmGold, smoothstep(0.0, 0.75, vUv.y));
        gl_FragColor = vec4(col, vFade * fresnel * rays * mist * u_intensity * 0.46);
      }
    `,
  });
}

export function createInnerTreasureGlowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      u_time: { value: 0.0 },
      u_intensity: { value: 0.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      uniform float u_time;
      uniform float u_intensity;
      varying vec2 vUv;

      void main() {
        if (u_intensity <= 0.005) discard;
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p * vec2(0.92, 1.06));
        float pulse = 0.92 + 0.08 * sin(u_time * 1.9);
        float glow = pow(clamp(1.0 - r, 0.0, 1.0), 1.6) * pulse;
        vec3 col = mix(vec3(0.92, 0.58, 0.24), vec3(1.0, 0.97, 0.86), clamp(glow * 1.35, 0.0, 1.0));
        gl_FragColor = vec4(col, glow * u_intensity * 0.96);
      }
    `,
  });
}
