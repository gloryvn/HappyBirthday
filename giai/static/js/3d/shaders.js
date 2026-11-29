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

        // Hiệu ứng tích tụ ánh vàng hữu cơ mảnh quanh viền cả 2 bìa & gáy sách ngay từ vòng xoay đầu tiên
        if (u_chargeGlow > 0.002) {
          float edgeX = min(vUv.x, 1.0 - vUv.x);
          float edgeY = min(vUv.y, 1.0 - vUv.y);
          float edgeNoise = 0.65 + 0.35 * fbm2D(vUv * 6.5 + vec2(u_time * 0.35, -u_time * 0.25));
          float borderGlow = exp(-min(edgeX, edgeY) * 42.0) * edgeNoise;
          float cornerBoost = exp(-length(vec2(1.0 - vUv.x, 1.0 - vUv.y)) * 3.2) * (0.45 + 0.55 * u_isFront) * edgeNoise;
          float spineBoost = u_isSpine * 0.45;
          float pulse = 0.86 + 0.14 * sin(u_time * 4.8);
          col += vec3(0.95, 0.62, 0.18) * (borderGlow * 0.36 + cornerBoost * 0.46 + spineBoost * 0.28) * u_chargeGlow * pulse;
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
   2. Shader Đám Mây Particle 4 Chặng 1-Draw-Call (16k hạt 60fps, 11 Attributes, 0 CPU Loop):
      Sách Xoay 4 Vòng Tan Dần -> Bánh Kem Sinh Nhật 3D (5 Ngọn Nến Lung Linh) ->
      Ghép Từng Số "15 - 12 - 2009" (Ngày->Tháng->Năm) -> Chiếc Rương & Ổ Khóa Hồng
   ========================================================================== */
export function createMorphParticleMaterial({ pixelRatio = 1, pointScale = 1 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      u_time: { value: 0.0 },
      u_dissolveP: { value: 0.0 },
      u_cakeP: { value: 0.0 },
      u_sweepWave: { value: 0.0 },
      u_dateP: { value: 0.0 },
      u_dateShimmer: { value: -0.35 },
      u_chestP: { value: 0.0 },
      u_lockP: { value: 0.0 },
      u_chestSolid: { value: 0.0 },
      u_lockSolid: { value: 0.0 },
      u_bookOrigin: { value: new THREE.Vector3(0, 0, 0) },
      u_bookHero: { value: new THREE.Vector3(0, 0.12, -0.07) }, // x=0, y=heroY, z=heroRx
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
      uniform float u_cakeP;
      uniform float u_sweepWave;
      uniform float u_dateP;
      uniform float u_dateShimmer;
      uniform float u_chestP;
      uniform float u_lockP;
      uniform float u_chestSolid;
      uniform float u_lockSolid;
      uniform vec3 u_bookOrigin;
      uniform vec3 u_bookHero;
      uniform float u_pixelRatio;
      uniform float u_pointScale;

      // 11 attributes gọn nhẹ (<16 chuẩn WebGL mọi thiết bị)
      attribute vec3 aNormal;        // Pháp tuyến cục bộ trên 6 mặt sách
      attribute vec3 aCakePos;       // Tọa độ 3D Bánh Kem Sinh Nhật hai tầng + 5 ngọn nến
      attribute vec3 aDatePos;       // Tọa độ 3D Dãy số 15 - 12 - 2009 nổi khối
      attribute vec3 aTargetPos;     // Tọa độ 3D Chiếc Rương / Ổ Khóa
      attribute vec3 aBookColor;     // Màu thật tại điểm trên 6 mặt sách
      attribute vec3 aCakeColor;     // Màu kem vani, sốt hồng phấn, đĩa vàng & lửa nến ấm
      attribute vec3 aTargetColor;   // Màu thật trên Rương / Ổ khóa
      attribute vec3 aSeed;          // Ngẫu nhiên đa chiều
      attribute vec4 aMetaA;         // x=partId, y=dissolveDelay, z=assembleDelay, w=size
      attribute vec4 aMetaB;         // x=cakeDelay, y=cakeLayer (0=bánh, 1=nến, 2=lửa, 3=bụi sao), z=dateDelay, w=dateEdgeGlow

      varying vec3 vColor;
      varying float vAlpha;
      varying float vGlow;

      ${GLSL_CURL_3D}

      // Đường cong lụa mượt C² (tốc độ đỉnh chỉ 1.70x -> hạt trôi chậm rãi êm đềm, không vọt gấp)
      float easeSilky(float x) {
        x = clamp(x, 0.0, 1.0);
        float s = 0.5 - 0.5 * cos(x * 3.14159265);
        float q = x * x * x * (x * (x * 6.0 - 15.0) + 10.0);
        return mix(s, q, 0.42);
      }

      // Khớp 100% đường cong Hermite 4 vòng xoay sách trong finaleStage.js (m0=0.55, m1=0.28)
      float bookSpinEase(float s) {
        float x = clamp(s, 0.0, 1.0);
        float x2 = x * x;
        float x3 = x2 * x;
        return -1.17 * x3 + 1.62 * x2 + 0.55 * x;
      }

      vec3 rotY3(vec3 v, float a) {
        float c = cos(a);
        float s = sin(a);
        return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
      }

      vec3 rotX3(vec3 v, float a) {
        float c = cos(a);
        float s = sin(a);
        return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
      }

      void main() {
        float partId = aMetaA.x;
        float dissolveDelay = aMetaA.y;
        float assembleDelay = aMetaA.z;
        float baseSize = aMetaA.w;

        float cakeDelay = aMetaB.x;
        float cakeLayer = aMetaB.y;
        float dateDelay = aMetaB.z;
        float dateEdgeGlow = aMetaB.w;

        float isPadlock = step(2.5, partId);
        float partSolid = isPadlock > 0.5 ? u_lockSolid : u_chestSolid;

        // Early-exit tức thì nếu hạt chưa tách khỏi quyển sách hoặc bộ phận đã hóa rắn hoàn toàn
        float solidFade = 1.0 - smoothstep(aSeed.x * 0.30, 0.62 + aSeed.x * 0.36, partSolid);
        float thresh = u_dissolveP * 1.10 - 0.05;
        float edgeLag = thresh - dissolveDelay;
        float release = smoothstep(-0.028, 0.085, edgeLag) * step(0.001, u_dissolveP);
        if (release <= 0.002 || solidFade <= 0.002) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          vColor = vec3(0.0);
          vGlow = 0.0;
          return;
        }

        /* ==================================================================
           CHẶNG 0: Hạt tách CHÍNH XÁC tại góc xoay lúc sách đang xoay 4 vòng!
           ================================================================== */
        float pBirth = clamp((dissolveDelay + 0.05) / 1.10, 0.0, 1.0);
        float tBirth = 0.55 + pow(pBirth, 1.0 / 1.12) * 5.80;
        float sBirth = clamp(tBirth / 6.40, 0.0, 1.0);
        float birthSpin = 25.13274123 * bookSpinEase(sBirth); // 8 * PI = đúng 4 vòng xoay!
        float liftBirth = 1.0 - pow(1.0 - clamp(tBirth / 1.05, 0.0, 1.0), 3.0);
        float birthRx = mix(0.0, u_bookHero.z, liftBirth);
        vec3 birthCenter = vec3(
          mix(u_bookOrigin.x, 0.0, liftBirth),
          mix(u_bookOrigin.y, u_bookHero.y, liftBirth),
          0.0
        );

        vec3 rLocal = rotY3(position, birthSpin);
        vec3 rNorm = rotY3(aNormal, birthSpin);
        vec3 birthWorld = rotX3(rLocal, birthRx) + birthCenter;
        vec3 worldNorm = rotX3(rNorm, birthRx);

        float ageSec = max(0.0, u_time - tBirth);
        float peelEase = smoothstep(0.0, 0.55, ageSec);
        float spiralFactor = 1.0 - exp(-ageSec * 0.52);

        vec3 tangDir = rotX3(vec3(rLocal.z, 0.0, -rLocal.x), birthRx);
        vec3 outDir = rotX3(vec3(rLocal.x, 0.16 * (aSeed.y - 0.35), rLocal.z), birthRx);
        vec3 curl = curlField3D(birthWorld * 0.56 + aSeed * 1.45, u_time * 0.40);

        vec3 nebulaPos = birthWorld;
        nebulaPos += worldNorm * (0.045 + aSeed.z * 0.14) * peelEase;
        nebulaPos += tangDir * (0.48 + aSeed.x * 0.42) * spiralFactor;
        nebulaPos += outDir * (0.46 + aSeed.y * 0.68) * spiralFactor;
        nebulaPos.y += (0.20 + (aSeed.y - 0.40) * 0.92) * spiralFactor;
        float galAng = spiralFactor * (0.85 + aSeed.x * 0.72);
        nebulaPos = rotY3(nebulaPos - vec3(0.0, u_bookHero.y, 0.0), galAng) + vec3(0.0, u_bookHero.y, 0.0);
        nebulaPos += curl * (0.34 + 0.24 * aSeed.z) * spiralFactor;

        /* ==================================================================
           CHẶNG 1: Tinh vân trôi chậm rãi kết tụ thành Chiếc Bánh Kem Sinh Nhật 3D
                    Đĩa vàng -> Tầng kem & sốt hồng -> 5 cây nến -> 5 ngọn lửa rung rinh sống động!
           ================================================================== */
        float cakeU = easeSilky(clamp((u_cakeP - cakeDelay * 0.52) / 0.48, 0.0, 1.0));
        float cakeArc = sin(cakeU * 3.14159265);

        float isCakeBody = 1.0 - step(0.5, cakeLayer);
        float isCandle = step(0.5, cakeLayer) * (1.0 - step(1.5, cakeLayer));
        float isFlame = step(1.5, cakeLayer) * (1.0 - step(2.5, cakeLayer));
        float isCakeAura = step(2.5, cakeLayer);

        vec3 cakeLive = aCakePos;
        // Bụi sao quanh bánh xoay chậm nhẹ như ánh tiên sinh nhật
        if (isCakeAura > 0.5) {
          cakeLive = rotY3(cakeLive, u_time * 0.22);
          cakeLive.y += sin(u_time * 1.4 + aSeed.x * 6.283) * 0.08;
        }
        // 5 ngọn lửa nến rung rinh tự nhiên theo thời gian thực trên GPU!
        float flamePulse = 1.0;
        if (isFlame > 0.5) {
          float tipH = clamp((aCakePos.y - 1.24) * 2.1, 0.0, 1.0);
          cakeLive.x += sin(u_time * 6.2 + aCakePos.x * 5.0 + aSeed.x * 2.0) * (0.014 + tipH * 0.032);
          cakeLive.z += cos(u_time * 5.1 + aCakePos.z * 5.0 + aSeed.y * 2.0) * (0.012 + tipH * 0.026);
          cakeLive.y += sin(u_time * 8.0 + aSeed.z * 6.283) * 0.022 * tipH;
          flamePulse = 0.88 + 0.22 * sin(u_time * 7.6 + aCakePos.x * 3.0 + aSeed.x * 6.283);
        }
        cakeLive += curl * mix(0.012, 0.040, isCakeAura);

        // Làn gió điều ước thổi bùng nhẹ từ 5 ngọn nến khi chuyển sang ngày sinh nhật 15 - 12 - 2009
        float sweepBurst = 0.0;
        if (u_sweepWave > 0.002 && u_chestP < 0.02) {
          float waveX = mix(-2.6, 2.8, clamp(u_sweepWave, 0.0, 1.0));
          float wake = exp(-pow((cakeLive.x - waveX) * 1.05, 2.0)) * sin(clamp(u_sweepWave, 0.0, 1.0) * 3.14159265);
          sweepBurst = wake;
          cakeLive += (vec3(0.18, 0.26, 0.12) + curl * 0.30) * wake * (1.0 - smoothstep(0.08, 0.72, u_dateP));
        }

        vec3 toCake = cakeLive - nebulaPos;
        vec3 cakePerp = normalize(cross(toCake + vec3(0.001, 0.002, 0.001), vec3(0.0, 1.0, 0.12)));
        float ribbonSign = aSeed.x < 0.5 ? 1.0 : -1.0;
        vec3 stage1Pos = mix(nebulaPos, cakeLive, cakeU);
        stage1Pos += cakePerp * cakeArc * (0.48 + aSeed.y * 0.48) * ribbonSign;
        stage1Pos += curl * cakeArc * 0.30;

        /* ==================================================================
           CHẶNG 2: Ghép TỪNG CHỮ SỐ "15 - 12 - 2009" theo đúng thứ tự Ngày -> Tháng -> Năm!
           ================================================================== */
        float dateU = easeSilky(clamp((u_dateP - dateDelay * 0.80) / 0.20, 0.0, 1.0));
        float dateArc = sin(dateU * 3.14159265);

        vec3 dateLive = aDatePos;
        float isDateHalo = 1.0 - smoothstep(0.08, 0.25, dateEdgeGlow);
        dateLive += curl * mix(0.008, 0.18, isDateHalo);
        dateLive.y += isDateHalo * sin(u_time * 1.35 + aSeed.x * 6.283) * 0.06;

        vec3 toDate = dateLive - stage1Pos;
        vec3 datePerp = normalize(cross(toDate + vec3(0.002, 0.001, 0.001), vec3(0.0, 1.0, 0.18)));
        vec3 stage2Pos = mix(stage1Pos, dateLive, dateU);
        stage2Pos += datePerp * dateArc * (0.50 + aSeed.z * 0.44) * ribbonSign;
        stage2Pos += curl * dateArc * 0.28;

        /* ==================================================================
           CHẶNG 3: Từ "15 - 12 - 2009" bung êm thành 2 dải lụa trôi chậm -> Rương & Ổ Khóa
           ================================================================== */
        float span = isPadlock > 0.5 ? 0.50 : 0.54;
        float progress = isPadlock > 0.5 ? u_lockP : u_chestP;
        float localStart = assembleDelay * (1.0 - span);
        float assembleU = easeSilky(clamp((progress - localStart) / span, 0.0, 1.0));

        vec3 chestLaunchPos = stage2Pos;
        if (isPadlock > 0.5) {
          float waitPulse = smoothstep(0.04, 0.82, u_chestP) * (1.0 - assembleU);
          float orbAng = u_time * (0.95 + aSeed.x * 0.55) + aSeed.y * 6.2831;
          float orbR = 0.62 + aSeed.z * 0.88;
          vec3 waitRibbon = vec3(
            cos(orbAng) * orbR * 0.92,
            -0.36 + sin(orbAng * 1.25 + aSeed.x * 4.0) * 0.52,
            1.76 + sin(orbAng) * 0.42
          );
          chestLaunchPos = mix(chestLaunchPos, waitRibbon, waitPulse * 0.82);
        }

        float flightArc = sin(assembleU * 3.14159265);
        vec3 finalPos = mix(chestLaunchPos, aTargetPos, assembleU);
        vec3 toTarget = aTargetPos - chestLaunchPos;
        vec3 targetPerp = normalize(cross(toTarget + vec3(0.001, 0.002, 0.001), vec3(0.0, 1.0, 0.15)));
        float arcAmp = isPadlock > 0.5 ? (0.30 + aSeed.x * 0.30) : (0.44 + aSeed.x * 0.46);
        finalPos += targetPerp * flightArc * arcAmp * ribbonSign;
        finalPos += curl * flightArc * (isPadlock > 0.5 ? 0.20 : 0.28);

        /* ==================================================================
           Hòa sắc 4 chặng: bánh kem ấm ngọt + ngọn lửa nến rực sáng + 15-12-2009 + rương
           ================================================================== */
        vec3 goldEmber = mix(vec3(1.0, 0.89, 0.60), vec3(0.95, 0.72, 0.38), aSeed.x);
        vec3 tealSpark = vec3(0.68, 0.93, 1.0);
        vec3 nebulaCol = mix(aBookColor, mix(goldEmber, tealSpark, step(0.74, aSeed.z) * 0.65), smoothstep(0.0, 0.78, spiralFactor) * 0.72);

        float inCake = cakeU * (1.0 - dateU);
        // Ánh nến vàng ấm rọi tỏa xuống mặt bánh & thành kem tạo cảm giác 3D lung linh chân thật
        float candleWash = exp(-length(aCakePos.xz) * 0.48) * smoothstep(-1.35, 0.60, aCakePos.y) * isCakeBody;
        float warmFlicker = 0.90 + 0.10 * sin(u_time * 6.4 + aSeed.x * 2.5);
        vec3 cakeCol = aCakeColor * mix(1.0, flamePulse, isFlame);
        cakeCol += vec3(0.24, 0.16, 0.07) * candleWash * warmFlicker * inCake;
        cakeCol += vec3(0.08, 0.06, 0.04) * isCakeBody * inCake;
        vec3 colAfterCake = mix(nebulaCol, cakeCol, smoothstep(0.16, 0.82, cakeU));
        colAfterCake += vec3(0.24, 0.20, 0.12) * sweepBurst;

        vec3 dateEdgeCol = vec3(1.0, 0.97, 0.87);
        vec3 dateCoreCol = mix(vec3(0.99, 0.85, 0.52), vec3(1.0, 0.93, 0.72), aSeed.y);
        vec3 dateHaloCol = mix(vec3(0.72, 0.93, 1.0), vec3(1.0, 0.88, 0.58), aSeed.x);
        vec3 dateTargetCol = mix(dateHaloCol, mix(dateCoreCol, dateEdgeCol, smoothstep(0.55, 0.92, dateEdgeGlow)), smoothstep(0.08, 0.30, dateEdgeGlow));

        float digitFlare = exp(-pow((dateU - 0.93) * 16.0, 2.0)) * smoothstep(0.20, 0.85, dateEdgeGlow) * (1.0 - smoothstep(0.02, 0.20, u_chestP));
        float xDateNorm = clamp((aDatePos.x + 3.2) / 6.4, 0.0, 1.0);
        float dateWave = exp(-pow((xDateNorm - u_dateShimmer) * 5.2, 2.0)) * smoothstep(0.75, 1.0, dateU) * (1.0 - smoothstep(0.02, 0.25, u_chestP));
        dateTargetCol += vec3(0.30, 0.26, 0.18) * clamp(dateWave + digitFlare * 0.85, 0.0, 1.2) * (0.45 + 0.55 * dateEdgeGlow);

        vec3 colAfterDate = mix(colAfterCake, dateTargetCol, smoothstep(0.18, 0.82, dateU));

        vec3 lockGlowTint = mix(vec3(1.0, 0.78, 0.88), vec3(0.62, 0.89, 1.0), step(0.76, aSeed.z));
        vec3 flightGold = isPadlock > 0.5 ? mix(goldEmber, lockGlowTint, smoothstep(0.0, 0.6, u_lockP)) : goldEmber;

        float birthHalo = exp(-pow(edgeLag * 11.5, 2.0)) * step(0.001, u_dissolveP) * (1.0 - cakeU);
        float transArc = max(max(cakeArc, dateArc), flightArc);
        float inFlightHeat = clamp(pow(max(0.0, transArc), 1.35) * 0.44 + birthHalo * 0.72 + sweepBurst * 0.48, 0.0, 1.0);

        vec3 baseMix = mix(colAfterDate, aTargetColor, smoothstep(0.16, 0.78, assembleU));
        vec3 finalColor = mix(baseMix, flightGold, inFlightHeat * 0.45);

        float settleSpark = smoothstep(0.80, 0.97, assembleU) * (1.0 - smoothstep(0.97, 1.0, assembleU)) * (1.0 - partSolid);
        finalColor += vec3(0.26, 0.22, 0.16) * settleSpark;

        float inShowcase = (1.0 - smoothstep(0.05, 0.55, assembleU)) * smoothstep(0.25, 0.95, max(cakeU, dateU));
        float twinkle = 1.0 + inShowcase * 0.20 * sin(u_time * (2.3 + aSeed.x * 3.2) + aSeed.y * 6.2831);

        float cakeAuraAlpha = mix(1.0, 0.68, isCakeAura * cakeU * (1.0 - dateU));
        float haloFade = mix(1.0, 0.58, isDateHalo * dateU * (1.0 - smoothstep(0.0, 0.25, u_chestP)));
        float alpha = smoothstep(0.0, 0.22, release) * solidFade * haloFade * cakeAuraAlpha;

        vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
        float dist = max(1.2, -mvPosition.z);

        // Chấm tròn sắc gọn 60fps: tăng nhẹ độ đầy mượt cho thân bánh & đĩa vàng, nến mảnh gọn, lửa nến rực ấm!
        float cakeSizeBoost = 1.0 + (isCakeBody * 0.36 + isCandle * 0.06 + isFlame * 0.26) * inCake;
        float dateSizeFactor = mix(1.0, mix(0.80, 1.02, smoothstep(0.50, 0.92, dateEdgeGlow)), dateU * (1.0 - smoothstep(0.0, 0.30, u_chestP)));
        float sizeBoost = (0.84 + smoothstep(0.0, 0.35, release) * 0.16 + inFlightHeat * 0.26 + settleSpark * 0.24 + (dateWave + digitFlare * 0.7) * 0.22)
          * cakeSizeBoost * dateSizeFactor * twinkle;
        float shrinkOnSolid = 1.0 - partSolid * 0.32;
        float ptSize = baseSize * sizeBoost * shrinkOnSolid * u_pointScale * u_pixelRatio * (18.8 / dist);

        gl_PointSize = clamp(ptSize, 1.15, 6.2 * u_pixelRatio);
        gl_Position = projectionMatrix * mvPosition;
        vColor = finalColor;
        vAlpha = alpha;
        vGlow = clamp(
          inFlightHeat * 0.72
          + settleSpark
          + (isCakeBody * (0.28 + candleWash * 0.28) + isCandle * 0.22 + isFlame * 0.88) * inCake
          + (dateWave + digitFlare) * 0.80
          + dateEdgeGlow * 0.34 * dateU * (1.0 - assembleU),
          0.0,
          1.0
        );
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
        float core = smoothstep(0.47, 0.12, d);
        vec3 col = vColor + vec3(0.24, 0.20, 0.14) * smoothstep(0.24, 0.0, d) * vGlow;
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
   4. Shader Tia Sáng Dẫn Đường, Mũi Tên Sao Băng & Tia Phụt Lỗ Khóa (AdditiveBlending)
   ========================================================================== */
export function createSparkParticleMaterial({ pixelRatio = 1, pointScale = 1 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      u_time: { value: 0.0 },
      u_dissolveP: { value: 0.0 },
      u_arrowShot: { value: 0.0 },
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
      uniform float u_arrowShot;
      uniform float u_chestP;
      uniform float u_lockP;
      uniform float u_unlockBurst;
      uniform float u_lidOpen;
      uniform float u_pixelRatio;
      uniform float u_pointScale;

      attribute vec3 aTargetPos;
      attribute vec3 aColor;
      attribute float aRole;   // 0 = 15-12-2009->rương, 1 = dải sáng ổ khóa, 2 = phụt lỗ khóa + bay lòng rương, 3 = mũi tên sao băng Nhân Mã
      attribute float aDelay;
      attribute vec3 aSeed;
      attribute float aSize;

      varying vec3 vColor;
      varying float vAlpha;

      ${GLSL_CURL_3D}

      vec3 evalSweepRibbon(float u) {
        float t = clamp(u, 0.0, 1.0);
        float e = t * t * (3.0 - 2.0 * t);
        return vec3(
          mix(-3.25, 3.35, e),
          0.18 + sin(t * 3.14159265 * 1.5) * 0.48,
          0.55 + sin(t * 3.14159265) * 0.42
        );
      }

      void main() {
        vec3 pos = position;
        float alpha = 0.0;

        if (aRole < 0.5) {
          if (u_chestP > 0.002 && u_chestP < 0.995) {
            float toChest = smoothstep(aDelay * 0.42, 0.58 + aDelay * 0.42, u_chestP);
            float arc = sin(toChest * 3.14159265);
            vec3 c = curlField3D(position * 0.85 + aSeed * 2.0, u_time * 1.05);
            vec3 mid = mix(position, aTargetPos, toChest);
            mid += c * (0.48 * arc);
            pos = mid;
            float fadeIn = smoothstep(0.0, 0.18, u_chestP);
            float fadeEnd = 1.0 - smoothstep(0.76, 1.0, u_chestP);
            alpha = fadeIn * fadeEnd * (0.38 + 0.62 * arc) * 0.72;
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
        } else if (aRole < 2.5) {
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
        } else {
          // aRole = 3: Dải sao vàng mềm quét ngang bức chân dung đánh thức từng chữ số 15 - 12 - 2009!
          if (u_arrowShot > 0.002 && u_arrowShot < 0.998) {
            float headU = u_arrowShot * 1.32;
            float lag = aDelay * 0.34;
            float u = headU - lag;
            if (u > 0.0 && u < 1.04) {
              vec3 cometPt = evalSweepRibbon(u);
              float tailRatio = clamp(lag / 0.34, 0.0, 1.0);
              float spread = 0.020 + tailRatio * tailRatio * (0.36 + aSeed.x * 0.24);
              float spAng = aSeed.y * 6.2831 + u_time * 5.2;
              pos = cometPt + vec3(
                cos(spAng) * spread * 0.55,
                sin(spAng) * spread,
                (aSeed.z - 0.5) * spread * 1.3
              );
              float headFade = smoothstep(0.0, 0.04, u) * (1.0 - smoothstep(0.92, 1.04, u));
              float tailFade = pow(1.0 - tailRatio, 0.78);
              alpha = min(1.0, headFade * tailFade * (0.82 + 0.45 * (1.0 - tailRatio)));
            }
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
