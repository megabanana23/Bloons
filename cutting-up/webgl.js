// Cutting Up Racer — Zero-Dependency WebGL 3D Low-Poly Renderer & 2D FX Overlay
// Coordinate convention in GL space: +X Right, +Y Up, -Z Forward (sim +z maps to GL -z)

import {
  VEHICLE_MAP,
  MAPS,
  PAINT_FINISHES,
  UNDERGLOW_OPTIONS,
  RIM_FINISHES,
  getPartsForVehicle,
  computeVehicleStats,
} from './vehicles.js';
import { LANE_WIDTH } from './simulation.js';

// ==================== MATRIX & VECTOR MATH ====================

function mat4Identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

function mat4Multiply(a, b, out = new Float32Array(16)) {
  const o = out;
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4], b1 = b[col * 4 + 1], b2 = b[col * 4 + 2], b3 = b[col * 4 + 3];
    o[col * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    o[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    o[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    o[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return o;
}

function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  const m = new Float32Array(16);
  m[0] = xx; m[1] = yx; m[2] = zx; m[3] = 0;
  m[4] = xy; m[5] = yy; m[6] = zy; m[7] = 0;
  m[8] = xz; m[9] = yz; m[10] = zz; m[11] = 0;
  m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  m[15] = 1;
  return m;
}

function mat4TRS(tx, ty, tz, rx, ry, rz, sx = 1, sy = 1, sz = 1) {
  const cx = Math.cos(rx), sinx = Math.sin(rx);
  const cy = Math.cos(ry), siny = Math.sin(ry);
  const cz = Math.cos(rz), sinz = Math.sin(rz);

  // R = Ry * Rx * Rz
  const m00 = cy * cz + siny * sinx * sinz;
  const m01 = cy * -sinz + siny * sinx * cz;
  const m02 = siny * cx;

  const m10 = cx * sinz;
  const m11 = cx * cz;
  const m12 = -sinx;

  const m20 = -siny * cz + cy * sinx * sinz;
  const m21 = siny * sinz + cy * sinx * cz;
  const m22 = cy * cx;

  const m = new Float32Array(16);
  m[0] = m00 * sx; m[1] = m10 * sx; m[2] = m20 * sx; m[3] = 0;
  m[4] = m01 * sy; m[5] = m11 * sy; m[6] = m21 * sy; m[7] = 0;
  m[8] = m02 * sz; m[9] = m12 * sz; m[10] = m22 * sz; m[11] = 0;
  m[12] = tx;      m[13] = ty;      m[14] = tz;      m[15] = 1;
  return m;
}

function projectPoint(viewProj, x, y, z, width, height) {
  const cx = viewProj[0] * x + viewProj[4] * y + viewProj[8] * z + viewProj[12];
  const cy = viewProj[1] * x + viewProj[5] * y + viewProj[9] * z + viewProj[13];
  const cw = viewProj[3] * x + viewProj[7] * y + viewProj[11] * z + viewProj[15];
  if (cw <= 0.1) return null;
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  if (Math.abs(ndcX) > 1.2 || Math.abs(ndcY) > 1.2) return null;
  return {
    x: (ndcX * 0.5 + 0.5) * width,
    y: (0.5 - ndcY * 0.5) * height,
    depth: cw,
  };
}

// ==================== GEOMETRY BUILDER ====================

class MeshBuilder {
  constructor() {
    this.data = [];
  }

  pushTri(p0, p1, p2, col, emissive = 0, spec = 0.25, normalOverride = null) {
    let nx, ny, nz;
    if (normalOverride) {
      [nx, ny, nz] = normalOverride;
    } else {
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
      nx = uy * vz - uz * vy;
      ny = uz * vx - ux * vz;
      nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
    }
    const r = col[0], g = col[1], b = col[2];
    this.data.push(
      p0[0], p0[1], p0[2], nx, ny, nz, r, g, b, emissive, spec,
      p1[0], p1[1], p1[2], nx, ny, nz, r, g, b, emissive, spec,
      p2[0], p2[1], p2[2], nx, ny, nz, r, g, b, emissive, spec
    );
  }

  addQuad(p0, p1, p2, p3, col, emissive = 0, spec = 0.25) {
    this.pushTri(p0, p1, p2, col, emissive, spec);
    this.pushTri(p0, p2, p3, col, emissive, spec);
  }

  // Axis-aligned box centered at (cx, cy, cz) with full size (w, h, d)
  addBox(cx, cy, cz, w, h, d, col, emissive = 0, spec = 0.28) {
    const x0 = cx - w * 0.5, x1 = cx + w * 0.5;
    const y0 = cy - h * 0.5, y1 = cy + h * 0.5;
    const z0 = cz - d * 0.5, z1 = cz + d * 0.5;
    // +Z (rear in forward=-Z)
    this.addQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, emissive, spec);
    // -Z (front)
    this.addQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col, emissive, spec);
    // +Y (top)
    this.addQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col, emissive, spec);
    // -Y (bottom)
    this.addQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col, emissive, spec);
    // +X (right)
    this.addQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col, emissive, spec);
    // -X (left)
    this.addQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col, emissive, spec);
  }

  // Tapered cabin / hood prism: bottom rect (w0, d0) at y0, top rect (w1, d1) shifted by zShift at y1
  addTaperedBox(cx, y0, y1, cz, w0, d0, w1, d1, zShift, col, emissive = 0, spec = 0.4) {
    const bx0 = cx - w0 * 0.5, bx1 = cx + w0 * 0.5;
    const bz0 = cz - d0 * 0.5, bz1 = cz + d0 * 0.5;
    const tx0 = cx - w1 * 0.5, tx1 = cx + w1 * 0.5;
    const tz0 = cz + zShift - d1 * 0.5, tz1 = cz + zShift + d1 * 0.5;

    // Top
    this.addQuad([tx0, y1, tz1], [tx1, y1, tz1], [tx1, y1, tz0], [tx0, y1, tz0], col, emissive, spec);
    // Rear (+Z)
    this.addQuad([bx0, y0, bz1], [bx1, y0, bz1], [tx1, y1, tz1], [tx0, y1, tz1], col, emissive, spec);
    // Front (-Z)
    this.addQuad([bx1, y0, bz0], [bx0, y0, bz0], [tx0, y1, tz0], [tx1, y1, tz0], col, emissive, spec);
    // Right (+X)
    this.addQuad([bx1, y0, bz1], [bx1, y0, bz0], [tx1, y1, tz0], [tx1, y1, tz1], col, emissive, spec);
    // Left (-X)
    this.addQuad([bx0, y0, bz0], [bx0, y0, bz1], [tx0, y1, tz1], [tx0, y1, tz0], col, emissive, spec);
  }

  // Wheel aligned on X axis (left-right axle), centered at (cx, cy, cz), with optional camber
  addWheel(cx, cy, cz, radius, width, tireCol, rimCol, camberRad = 0, segments = 10, wheelStyle = 'split5') {
    const hw = width * 0.5;
    const rimR = radius * 0.64;
    const sideSign = cx >= 0 ? 1 : -1;
    const tilt = camberRad * sideSign;
    const cosT = Math.cos(tilt), sinT = Math.sin(tilt);

    const pt = (lx, ly, lz) => [
      cx + lx * cosT - ly * sinT,
      cy + lx * sinT + ly * cosT,
      cz + lz,
    ];

    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);

      const p0L = pt(-hw, s0 * radius, c0 * radius);
      const p1L = pt(-hw, s1 * radius, c1 * radius);
      const p0R = pt(hw, s0 * radius, c0 * radius);
      const p1R = pt(hw, s1 * radius, c1 * radius);

      // Tread
      this.addQuad(p0L, p0R, p1R, p1L, tireCol, 0, 0.12);

      // Sidewalls + Rims on outer face
      const outerX = sideSign > 0 ? hw : -hw;
      const innerX = -outerX;
      const r0O = pt(outerX, s0 * rimR, c0 * rimR);
      const r1O = pt(outerX, s1 * rimR, c1 * rimR);
      const o0 = sideSign > 0 ? p0R : p0L;
      const o1 = sideSign > 0 ? p1R : p1L;
      const hub = pt(outerX + sideSign * 0.015, 0, 0);

      // Tire sidewall ring
      if (sideSign > 0) {
        this.addQuad(o0, o1, r1O, r0O, tireCol, 0, 0.10);
        // Rim face alternating spoke contrast
        const spokeShade = wheelStyle === 'turbofan'
          ? 0.96
          : (i % 2 === 0 ? 1.0 : 0.42);
        const rc = [rimCol[0] * spokeShade, rimCol[1] * spokeShade, rimCol[2] * spokeShade];
        this.pushTri(hub, r0O, r1O, rc, 0, 0.72);
      } else {
        this.addQuad(o1, o0, r0O, r1O, tireCol, 0, 0.10);
        const spokeShade = wheelStyle === 'turbofan'
          ? 0.96
          : (i % 2 === 0 ? 1.0 : 0.42);
        const rc = [rimCol[0] * spokeShade, rimCol[1] * spokeShade, rimCol[2] * spokeShade];
        this.pushTri(hub, r1O, r0O, rc, 0, 0.72);
      }

      // Inner cap
      const cIn = pt(innerX, 0, 0);
      if (sideSign > 0) this.pushTri(cIn, p1L, p0L, tireCol, 0, 0.05);
      else this.pushTri(cIn, p0R, p1R, tireCol, 0, 0.05);
    }
  }

  // Cone / pyramid pointing along +Y (used for pine trees & mountain peaks)
  addCone(cx, y0, cz, radius, height, col, sides = 6, spec = 0.12) {
    const apex = [cx, y0 + height, cz];
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const p0 = [cx + Math.cos(a0) * radius, y0, cz + Math.sin(a0) * radius];
      const p1 = [cx + Math.cos(a1) * radius, y0, cz + Math.sin(a1) * radius];
      this.pushTri(p0, p1, apex, col, 0, spec);
    }
  }

  // Disc / octagon flat on Y plane
  addDisc(cx, y, cz, radius, col, emissive = 0, spec = 0.25, sides = 24) {
    const center = [cx, y, cz];
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const p0 = [cx + Math.cos(a0) * radius, y, cz + Math.sin(a0) * radius];
      const p1 = [cx + Math.cos(a1) * radius, y, cz + Math.sin(a1) * radius];
      this.pushTri(center, p1, p0, col, emissive, spec);
    }
  }

  toFloat32Array() {
    return new Float32Array(this.data);
  }
}

// ==================== SHADERS ====================

const SKY_VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.9999, 1.0);
}
`;

const SKY_FS = `
precision mediump float;
varying vec2 vUv;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uSunColor;
uniform vec2 uSunScreen;
uniform float uNightStars;
uniform float uTime;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  float t = clamp((vUv.y - 0.36) / 0.64, 0.0, 1.0);
  vec3 col = mix(uSkyHorizon, uSkyTop, pow(t, 0.85));

  // Sun / Moon disc & soft atmospheric glow
  vec2 d = (vUv - uSunScreen) * vec2(1.75, 1.0);
  float dist = length(d);
  float halo = exp(-dist * 5.2) * 0.42;
  float disc = smoothstep(0.055, 0.038, dist);
  col += uSunColor * (halo + disc * 0.95);

  // Subtle stars on night maps
  if (uNightStars > 0.1 && vUv.y > 0.52) {
    vec2 cell = floor(vUv * vec2(140.0, 75.0));
    float h = hash(cell);
    if (h > 0.992) {
      float tw = 0.65 + 0.35 * sin(uTime * 2.5 + h * 90.0);
      col += vec3(0.75, 0.82, 1.0) * tw * uNightStars * smoothstep(0.52, 0.72, vUv.y);
    }
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

const WORLD_VS = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute vec2 aMat;

uniform mat4 uViewProj;
uniform mat4 uModel;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vColor;
varying vec2 vMat;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  vColor = aColor;
  vMat = aMat;
  gl_Position = uViewProj * wp;
}
`;

const WORLD_FS = `
precision mediump float;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vColor;
varying vec2 vMat;

uniform vec3 uEyePos;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uAmbient;
uniform vec3 uFogColor;
uniform float uFogStart;
uniform float uFogEnd;
uniform vec3 uTintColor;
uniform float uWetness;

void main() {
  vec3 baseCol = vColor * uTintColor;
  float emissive = vMat.x;
  float specStr = vMat.y;

  vec3 N = normalize(vNormal);
  vec3 L = normalize(uLightDir);
  vec3 V = normalize(uEyePos - vWorldPos);
  vec3 H = normalize(L + V);

  float ndotl = max(dot(N, L), 0.0);
  float hemi = N.y * 0.5 + 0.5;
  vec3 amb = mix(uAmbient * 0.62, uAmbient * 1.15, hemi);
  vec3 diff = uLightColor * ndotl * 0.85;

  float shininess = mix(14.0, 52.0, clamp(specStr + uWetness * 0.4, 0.0, 1.0));
  float spec = pow(max(dot(N, H), 0.0), shininess) * (specStr + uWetness * 0.25);

  vec3 lit = baseCol * (amb + diff) + uLightColor * spec * 0.65;
  // Subtle cool rim light on dark silhouettes
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.14 * (1.0 - emissive);
  lit += uLightColor * rim;

  vec3 col = mix(lit, baseCol * (1.0 + emissive * 0.55), emissive);

  // Atmospheric distance fog
  float dist = length(uEyePos - vWorldPos);
  float fogF = clamp((dist - uFogStart) / max(1.0, uFogEnd - uFogStart), 0.0, 1.0);
  // Keep strong emissive beacons slightly visible through fog
  fogF *= (1.0 - emissive * 0.35);
  col = mix(col, uFogColor, fogF * fogF);

  gl_FragColor = vec4(col, 1.0);
}
`;

// ==================== PROCEDURAL VEHICLE MESH BUILDERS ====================

function buildPlayerVehicleMesh(vehicleId, custom) {
  const v = VEHICLE_MAP[vehicleId] || VEHICLE_MAP.hot_hatch;
  const stats = computeVehicleStats(v.id, custom);
  const parts = getPartsForVehicle(v);
  const mb = new MeshBuilder();

  const paintObj = PAINT_FINISHES.find((p) => p.id === custom.paint) || PAINT_FINISHES[0];
  const paint = paintObj.rgb;
  const paintSpec = paintObj.spec;
  const rimObj = RIM_FINISHES.find((r) => r.id === custom.rimFinish) || RIM_FINISHES[0];
  const rimCol = rimObj.rgb;
  const glowObj = UNDERGLOW_OPTIONS.find((u) => u.id === custom.underglow) || UNDERGLOW_OPTIONS[0];
  const tintObj = parts.windowTints.find((t) => t.id === custom.windowTint) || parts.windowTints[0];
  const glassCol = tintObj.rgb;

  const darkTrim = [0.11, 0.12, 0.16];
  const tireCol = [0.09, 0.09, 0.12];
  const tailCol = [1.0, 0.16, 0.18];
  const headCol = [0.96, 0.98, 1.0];
  const pipeCol = custom.exhaust === 'titanium' ? [0.58, 0.68, 0.92] : [0.72, 0.76, 0.84];

  const drop = stats.rideHeightDrop || 0;
  const camberRad = (stats.camberDeg || 0) * Math.PI / 180;
  const trackOut = stats.trackOut || 0;

  if (v.isBike) {
    // ===== MOTORCYCLE + TUCKED RIDER =====
    const isSuper = v.id === 'superbike';
    const baseY = Math.max(0.02, 0.10 - drop * 0.5);

    // Underglow / engine accent LED
    if (glowObj.rgb) {
      mb.addBox(0, 0.03, 0, 0.96, 0.02, 2.1, glowObj.rgb, 0.92, 0.1);
      mb.addBox(0, baseY + 0.44, 0.05, 0.34, 0.18, 0.55, glowObj.rgb, 0.85, 0.1);
    }

    // Two motorcycle wheels
    mb.addWheel(0, 0.33, -0.78, 0.33, 0.16, tireCol, rimCol, 0, 12, custom.wheelStyle);
    mb.addWheel(0, 0.34, 0.76, 0.34, 0.21, tireCol, rimCol, 0, 12, custom.wheelStyle);

    // Swingarm & engine block
    mb.addBox(0, baseY + 0.34, 0.24, 0.36, 0.34, 0.96, darkTrim, 0, 0.35);
    mb.addBox(0, baseY + 0.32, 0.56, 0.32, 0.10, 0.66, [0.35, 0.38, 0.44], 0, 0.6);

    // Sculpted fuel tank & lower fairing
    mb.addTaperedBox(0, baseY + 0.44, baseY + 0.86, -0.18, 0.48, 0.95, 0.38, 0.68, 0.06, paint, 0, paintSpec);
    if (isSuper) {
      mb.addTaperedBox(0, baseY + 0.26, baseY + 0.78, -0.42, 0.54, 0.78, 0.44, 0.58, -0.04, paint, 0, paintSpec);
    } else {
      mb.addBox(0, baseY + 0.54, -0.44, 0.44, 0.32, 0.48, paint, 0, paintSpec);
    }

    // Front forks & windscreen
    mb.addBox(-0.14, baseY + 0.64, -0.66, 0.06, 0.62, 0.08, [0.76, 0.64, 0.26], 0, 0.7);
    mb.addBox(0.14, baseY + 0.64, -0.66, 0.06, 0.62, 0.08, [0.76, 0.64, 0.26], 0, 0.7);
    mb.addBox(0, baseY + 0.88, -0.56, 0.68, 0.06, 0.08, darkTrim, 0, 0.4);
    mb.addTaperedBox(0, baseY + 0.78, baseY + 1.06, -0.56, 0.38, 0.32, 0.24, 0.12, 0.12, [0.10, 0.14, 0.22], 0, 0.8);

    // MotoGP Aero Winglets (groundEffects)
    if (custom.groundEffects) {
      mb.addBox(-0.34, baseY + 0.68, -0.52, 0.26, 0.04, 0.24, [0.14, 0.15, 0.18], 0, 0.5);
      mb.addBox(0.34, baseY + 0.68, -0.52, 0.26, 0.04, 0.24, [0.14, 0.15, 0.18], 0, 0.5);
    }

    // Tail section + optional tail tidy / cowl / track aero
    const tailLen = custom.spoiler === 'gtwing' ? 0.88 : (custom.spoiler === 'ducktail' ? 0.78 : 0.68);
    mb.addTaperedBox(0, baseY + 0.64, baseY + 0.86, 0.56, 0.34, tailLen, 0.22, tailLen * 0.78, 0.08, paint, 0, paintSpec);
    if (custom.spoiler === 'gtwing') {
      mb.addBox(0, baseY + 0.90, 0.88, 0.46, 0.05, 0.20, darkTrim, 0, 0.5);
    }

    // Side exhaust pipe
    const pipeR = custom.exhaust === 'titanium' ? 0.12 : 0.09;
    mb.addBox(0.24, baseY + 0.42, 0.58, pipeR, pipeR, 0.72, pipeCol, 0, 0.8);

    // Headlight & sharp LED taillight
    mb.addBox(0, baseY + 0.72, -0.78, 0.28, 0.11, 0.06, headCol, 1.0, 0.2);
    mb.addBox(0, baseY + 0.78, 0.92, 0.24, 0.08, 0.06, tailCol, 1.0, 0.2);

    // Rider tucked in aerodynamic racing stance + customizable helmet & visor!
    const suitCol = [0.13, 0.14, 0.18];
    const suitAccent = paint;
    // Torso leaned forward
    mb.addTaperedBox(0, baseY + 0.78, baseY + 1.18, 0.12, 0.44, 0.68, 0.38, 0.46, -0.18, suitCol, 0, 0.25);
    mb.addBox(0, baseY + 1.08, 0.06, 0.26, 0.14, 0.36, suitAccent, 0, 0.4); // racing hump
    // Legs hugging tank
    mb.addBox(-0.24, baseY + 0.62, 0.16, 0.14, 0.34, 0.52, suitCol, 0, 0.2);
    mb.addBox(0.24, baseY + 0.62, 0.16, 0.14, 0.34, 0.52, suitCol, 0, 0.2);
    // Helmet shell & iridescent visor
    const shellCol = tintObj.shell || [0.14, 0.16, 0.20];
    mb.addTaperedBox(0, baseY + 1.14, baseY + 1.44, -0.24, 0.30, 0.34, 0.24, 0.26, -0.02, shellCol, 0, 0.75);
    mb.addBox(0, baseY + 1.27, -0.39, 0.25, 0.11, 0.07, glassCol, 0.28, 0.95);
    return mb.toFloat32Array();
  }

  // ===== 4-WHEEL CARS (11 DISTINCT SILHOUETTES) =====
  const W = v.dimensions.width;
  const L = v.dimensions.length;
  const H = v.dimensions.height;
  const style = v.bodyStyle;

  const wheelR = style === 'suv4x4' ? 0.44 : (style === 'supercar' || style === 'track_rs' ? 0.35 : 0.34);
  const wheelW = style === 'supercar' || style === 'track_rs' || style === 'muscle' ? 0.28 : 0.24;
  const wheelZFront = -L * 0.31;
  const wheelZRear = L * 0.31;
  const wheelX = W * 0.46 + trackOut;

  const bodyBaseY = Math.max(0.14, (style === 'suv4x4' ? 0.42 : 0.26) - drop);
  const beltH = style === 'suv4x4' ? 0.64 : (style === 'supercar' || style === 'track_rs' ? 0.44 : 0.52);
  const beltY = bodyBaseY + beltH;
  const roofH = Math.max(0.36, H - beltY + 0.04);

  // Underglow Neon LED ground pool
  if (glowObj.rgb) {
    mb.addBox(0, 0.03, 0, W + 0.32, 0.02, L + 0.24, glowObj.rgb, 0.95, 0.05);
  }

  // 4 Wheels
  mb.addWheel(-wheelX, wheelR, wheelZFront, wheelR, wheelW, tireCol, rimCol, camberRad, 10, custom.wheelStyle);
  mb.addWheel(wheelX, wheelR, wheelZFront, wheelR, wheelW, tireCol, rimCol, camberRad, 10, custom.wheelStyle);
  mb.addWheel(-wheelX, wheelR, wheelZRear, wheelR, wheelW * 1.08, tireCol, rimCol, camberRad, 10, custom.wheelStyle);
  mb.addWheel(wheelX, wheelR, wheelZRear, wheelR, wheelW * 1.08, tireCol, rimCol, camberRad, 10, custom.wheelStyle);

  // Lower chassis / main body hull
  mb.addBox(0, bodyBaseY + beltH * 0.5, 0, W, beltH, L, paint, 0, paintSpec);

  // Sculpted hood & rear deck accents per silhouette
  if (style === 'hatch') {
    // Hot Hatch: steep tall rear hatch + sporty front lip
    mb.addTaperedBox(0, beltY, beltY + roofH, 0.34, W * 0.88, L * 0.58, W * 0.76, L * 0.44, 0.16, paint, 0, paintSpec);
    mb.addTaperedBox(0, beltY + 0.02, beltY + roofH - 0.04, 0.34, W * 0.90, L * 0.54, W * 0.78, L * 0.40, 0.16, glassCol, 0, 0.88);
    mb.addBox(0, beltY + roofH - 0.02, L * 0.42, W * 0.78, 0.06, 0.22, darkTrim, 0, 0.4);
  } else if (style === 'ute') {
    // Ute: forward cab + open recessed rear pickup bed
    mb.addTaperedBox(0, beltY, beltY + roofH, -0.58, W * 0.88, L * 0.36, W * 0.78, L * 0.26, -0.05, paint, 0, paintSpec);
    mb.addTaperedBox(0, beltY + 0.02, beltY + roofH - 0.04, -0.58, W * 0.90, L * 0.32, W * 0.80, L * 0.22, -0.05, glassCol, 0, 0.86);
    mb.addBox(0, beltY - 0.06, L * 0.24, W * 0.78, 0.14, L * 0.42, darkTrim, 0, 0.2);
  } else if (style === 'suv4x4') {
    // Boxy 4x4: tall cabin, roof rails, rear-mounted spare tire!
    mb.addTaperedBox(0, beltY, beltY + roofH, 0.26, W * 0.92, L * 0.64, W * 0.86, L * 0.56, 0.08, paint, 0, paintSpec);
    mb.addTaperedBox(0, beltY + 0.03, beltY + roofH - 0.06, 0.26, W * 0.94, L * 0.60, W * 0.88, L * 0.52, 0.08, glassCol, 0, 0.86);
    mb.addBox(-W * 0.36, beltY + roofH + 0.05, 0.28, 0.07, 0.07, L * 0.50, darkTrim, 0, 0.4);
    mb.addBox(W * 0.36, beltY + roofH + 0.05, 0.28, 0.07, 0.07, L * 0.50, darkTrim, 0, 0.4);
    mb.addBox(0, beltY + 0.12, L * 0.52, 0.72, 0.72, 0.22, tireCol, 0, 0.15);
    mb.addBox(0, beltY + 0.12, L * 0.54, 0.42, 0.42, 0.22, rimCol, 0, 0.65);
  } else if (style === 'supercar' || style === 'track_rs') {
    // Low mid-engine wedge + side air intakes + engine bay louvers
    mb.addTaperedBox(0, beltY - 0.04, beltY + roofH, -0.08, W * 0.84, L * 0.54, W * 0.66, L * 0.32, 0.02, paint, 0, paintSpec);
    mb.addTaperedBox(0, beltY - 0.02, beltY + roofH - 0.04, -0.08, W * 0.86, L * 0.50, W * 0.68, L * 0.28, 0.02, glassCol, 0, 0.92);
    // Side intakes
    mb.addBox(-W * 0.49, bodyBaseY + beltH * 0.52, 0.36, 0.08, 0.26, 0.86, darkTrim, 0, 0.3);
    mb.addBox(W * 0.49, bodyBaseY + beltH * 0.52, 0.36, 0.08, 0.26, 0.86, darkTrim, 0, 0.3);
    // Rear engine bay deck
    mb.addBox(0, beltY + 0.02, L * 0.27, W * 0.62, 0.05, L * 0.26, darkTrim, 0, 0.45);
  } else {
    // Classic, Muscle, Euro Sedan, Aussie Muscle, JDM, Rotary — sculpted sports coupe/sedan greenhouse
    const cabShift = style === 'rotary' || style === 'jdm' ? 0.14 : 0.18;
    const cabLen = style === 'sedan' || style === 'aussie' ? L * 0.54 : L * 0.48;
    mb.addTaperedBox(0, beltY, beltY + roofH, cabShift, W * 0.86, cabLen, W * 0.74, cabLen * 0.68, 0.06, paint, 0, paintSpec);
    mb.addTaperedBox(0, beltY + 0.02, beltY + roofH - 0.04, cabShift, W * 0.88, cabLen - 0.14, W * 0.76, cabLen * 0.62, 0.06, glassCol, 0, 0.88);
    if (style === 'muscle' || style === 'classic') {
      // Hood power bulge / blower scoop!
      mb.addBox(0, beltY + 0.06, -L * 0.24, W * 0.34, 0.11, L * 0.26, darkTrim, 0, 0.5);
    }
  }

  // Front grille & rear diffuser
  mb.addBox(0, bodyBaseY + 0.16, -L * 0.502, W * 0.66, 0.20, 0.06, darkTrim, 0, 0.35);
  mb.addBox(0, bodyBaseY + 0.10, L * 0.502, W * 0.82, 0.19, 0.08, darkTrim, 0, 0.35);
  // License plate
  mb.addBox(0, bodyBaseY + 0.24, L * 0.506, 0.44, 0.12, 0.03, [0.90, 0.92, 0.96], 0.15, 0.2);

  // Twin or quad exhaust tips
  const quad = custom.exhaust === 'titanium' || style === 'supercar' || style === 'euro_sedan';
  const tipOffset = W * 0.28;
  if (quad) {
    for (const sx of [-1, 1]) {
      mb.addBox(sx * (tipOffset - 0.07), bodyBaseY + 0.08, L * 0.52, 0.10, 0.09, 0.16, pipeCol, 0, 0.85);
      mb.addBox(sx * (tipOffset + 0.07), bodyBaseY + 0.08, L * 0.52, 0.10, 0.09, 0.16, pipeCol, 0, 0.85);
    }
  } else {
    mb.addBox(-tipOffset, bodyBaseY + 0.08, L * 0.52, 0.13, 0.10, 0.16, pipeCol, 0, 0.85);
    mb.addBox(tipOffset, bodyBaseY + 0.08, L * 0.52, 0.13, 0.10, 0.16, pipeCol, 0, 0.85);
  }

  // Emissive LED Headlights & Taillights
  mb.addBox(-W * 0.34, beltY - 0.12, -L * 0.505, W * 0.24, 0.11, 0.04, headCol, 1.0, 0.2);
  mb.addBox(W * 0.34, beltY - 0.12, -L * 0.505, W * 0.24, 0.11, 0.04, headCol, 1.0, 0.2);

  if (style === 'supercar' || style === 'rotary' || style === 'track_rs') {
    // Sleek full-width LED light bar + dual corner blades
    mb.addBox(0, beltY - 0.10, L * 0.506, W * 0.86, 0.07, 0.04, tailCol, 1.0, 0.2);
    mb.addBox(-W * 0.35, beltY - 0.14, L * 0.506, W * 0.22, 0.10, 0.04, tailCol, 1.0, 0.2);
    mb.addBox(W * 0.35, beltY - 0.14, L * 0.506, W * 0.22, 0.10, 0.04, tailCol, 1.0, 0.2);
  } else {
    mb.addBox(-W * 0.33, beltY - 0.12, L * 0.506, W * 0.27, 0.13, 0.04, tailCol, 1.0, 0.2);
    mb.addBox(W * 0.33, beltY - 0.12, L * 0.506, W * 0.27, 0.13, 0.04, tailCol, 1.0, 0.2);
  }

  // Carbon Ground Effects Kit (front lip splitter + side skirts + rear diffuser fins)
  if (custom.groundEffects) {
    const cf = [0.10, 0.11, 0.14];
    mb.addBox(0, bodyBaseY - 0.02, -L * 0.53, W + 0.10, 0.05, 0.24, cf, 0, 0.5);
    mb.addBox(-W * 0.52, bodyBaseY - 0.01, 0, 0.10, 0.06, L * 0.88, cf, 0, 0.5);
    mb.addBox(W * 0.52, bodyBaseY - 0.01, 0, 0.10, 0.06, L * 0.88, cf, 0, 0.5);
    mb.addBox(0, bodyBaseY - 0.01, L * 0.52, W + 0.06, 0.07, 0.18, cf, 0, 0.5);
  }

  // 3D Rear Spoilers
  const spoiler = custom.spoiler || (style === 'track_rs' ? 'gtwing' : 'none');
  const spY = style === 'hatch' ? beltY + roofH : beltY;
  const spZ = L * 0.45;
  if (spoiler === 'lip') {
    mb.addBox(0, spY + 0.04, spZ + 0.04, W * 0.84, 0.06, 0.18, darkTrim, 0, 0.55);
  } else if (spoiler === 'ducktail') {
    mb.addTaperedBox(0, spY, spY + 0.16, spZ, W * 0.88, 0.24, W * 0.84, 0.12, 0.08, paint, 0, paintSpec);
  } else if (spoiler === 'gtwing') {
    const wingH = style === 'hatch' ? 0.20 : 0.34;
    mb.addBox(-W * 0.28, spY + wingH * 0.5, spZ, 0.06, wingH, 0.18, darkTrim, 0, 0.4);
    mb.addBox(W * 0.28, spY + wingH * 0.5, spZ, 0.06, wingH, 0.18, darkTrim, 0, 0.4);
    mb.addBox(0, spY + wingH, spZ + 0.03, W * 1.04, 0.05, 0.28, darkTrim, 0, 0.55);
    mb.addBox(-W * 0.52, spY + wingH, spZ + 0.03, 0.04, 0.18, 0.32, paint, 0, paintSpec);
    mb.addBox(W * 0.52, spY + wingH, spZ + 0.03, 0.04, 0.18, 0.32, paint, 0, paintSpec);
  }

  return mb.toFloat32Array();
}

function buildTrafficMeshes(arch) {
  // Returns { bodyData, detailData } so body can be tinted per traffic instance!
  const body = new MeshBuilder();
  const detail = new MeshBuilder();
  const W = arch.width, L = arch.length, H = arch.height;
  const white = [1, 1, 1];
  const glass = [0.11, 0.14, 0.20];
  const dark = [0.10, 0.11, 0.15];
  const rim = [0.68, 0.72, 0.78];
  const tail = [1.0, 0.16, 0.18];
  const head = [0.98, 0.99, 1.0];

  const wheelR = arch.type === 'semi' || arch.type === 'box_truck' ? 0.46 : 0.35;
  const wheelZ1 = -L * 0.32, wheelZ2 = L * 0.32;

  detail.addWheel(-W * 0.46, wheelR, wheelZ1, wheelR, 0.26, dark, rim, 0, 8);
  detail.addWheel(W * 0.46, wheelR, wheelZ1, wheelR, 0.26, dark, rim, 0, 8);
  detail.addWheel(-W * 0.46, wheelR, wheelZ2, wheelR, 0.26, dark, rim, 0, 8);
  detail.addWheel(W * 0.46, wheelR, wheelZ2, wheelR, 0.26, dark, rim, 0, 8);

  if (arch.type === 'semi') {
    // Extra rear trailer axle
    detail.addWheel(-W * 0.46, wheelR, L * 0.19, wheelR, 0.26, dark, rim, 0, 8);
    detail.addWheel(W * 0.46, wheelR, L * 0.19, wheelR, 0.26, dark, rim, 0, 8);
    // Tractor cab at front (-Z)
    detail.addBox(0, 1.38, -L * 0.38, W * 0.92, 1.95, 2.45, [0.24, 0.27, 0.34], 0, 0.4);
    detail.addBox(0, 1.72, -L * 0.48, W * 0.84, 0.72, 0.12, glass, 0, 0.8);
    // Long painted cargo container trailer
    body.addBox(0, 1.96, 0.92, W, 2.55, L - 2.65, white, 0, 0.3);
    detail.addBox(0, 0.62, 0.92, W * 0.88, 0.28, L - 2.9, dark, 0, 0.2);
  } else if (arch.type === 'box_truck') {
    // Cab + box cargo
    detail.addBox(0, 1.24, -L * 0.35, W * 0.90, 1.68, 2.0, [0.85, 0.88, 0.92], 0, 0.35);
    detail.addBox(0, 1.54, -L * 0.49, W * 0.82, 0.65, 0.10, glass, 0, 0.8);
    body.addBox(0, 1.66, 0.95, W, 2.15, L - 2.2, white, 0, 0.25);
    detail.addBox(0, 0.54, 0.95, W * 0.86, 0.24, L - 2.4, dark, 0, 0.2);
  } else if (arch.type === 'van') {
    body.addBox(0, 1.15, 0, W, 1.68, L, white, 0, 0.35);
    detail.addBox(0, 1.48, -L * 0.495, W * 0.86, 0.64, 0.08, glass, 0, 0.8);
    detail.addBox(0, 1.48, L * 0.495, W * 0.80, 0.56, 0.08, glass, 0, 0.8);
  } else if (arch.type === 'pickup') {
    body.addBox(0, 0.68, 0, W, 0.68, L, white, 0, 0.42);
    body.addTaperedBox(0, 1.02, H, -0.45, W * 0.88, L * 0.38, W * 0.80, L * 0.28, -0.05, white, 0, 0.42);
    detail.addTaperedBox(0, 1.05, H - 0.05, -0.45, W * 0.90, L * 0.34, W * 0.82, L * 0.24, -0.05, glass, 0, 0.85);
    detail.addBox(0, 0.96, L * 0.24, W * 0.82, 0.16, L * 0.42, dark, 0, 0.2);
  } else if (arch.type === 'suv') {
    body.addBox(0, 0.68, 0, W, 0.68, L, white, 0, 0.44);
    body.addTaperedBox(0, 1.02, H, 0.22, W * 0.90, L * 0.64, W * 0.82, L * 0.54, 0.06, white, 0, 0.44);
    detail.addTaperedBox(0, 1.05, H - 0.05, 0.22, W * 0.92, L * 0.60, W * 0.84, L * 0.50, 0.06, glass, 0, 0.85);
  } else {
    // Sedan
    body.addBox(0, 0.58, 0, W, 0.54, L, white, 0, 0.48);
    body.addTaperedBox(0, 0.85, H, 0.14, W * 0.86, L * 0.52, W * 0.74, L * 0.36, 0.04, white, 0, 0.48);
    detail.addTaperedBox(0, 0.88, H - 0.04, 0.14, W * 0.88, L * 0.48, W * 0.76, L * 0.32, 0.04, glass, 0, 0.86);
  }

  // Headlights (-Z) & Taillights (+Z)
  const lightY = arch.type === 'semi' || arch.type === 'box_truck' ? 0.74 : 0.70;
  detail.addBox(-W * 0.34, lightY, -L * 0.505, W * 0.22, 0.14, 0.05, head, 1.0, 0.2);
  detail.addBox(W * 0.34, lightY, -L * 0.505, W * 0.22, 0.14, 0.05, head, 1.0, 0.2);
  detail.addBox(-W * 0.34, lightY, L * 0.505, W * 0.24, 0.14, 0.05, tail, 1.0, 0.2);
  detail.addBox(W * 0.34, lightY, L * 0.505, W * 0.24, 0.14, 0.05, tail, 1.0, 0.2);

  return {
    bodyData: body.toFloat32Array(),
    detailData: detail.toFloat32Array(),
  };
}

function buildRoadChunkMesh(map, trafficMode, chunkLen = 40) {
  const mb = new MeshBuilder();
  const isTwoWay = trafficMode === 'twoway';
  const laneCount = isTwoWay ? 4 : 3;
  const halfRoad = (laneCount * LANE_WIDTH) * 0.5 + 0.55;
  const roadCol = map.roadColor;
  const groundCol = map.groundColor;
  const barrierCol = map.barrierColor;
  const halfZ = chunkLen * 0.5;

  // Wide surrounding terrain floor
  mb.addQuad(
    [-110, -0.08, halfZ], [110, -0.08, halfZ],
    [110, -0.08, -halfZ], [-110, -0.08, -halfZ],
    groundCol, 0, 0.06
  );

  // Main highway asphalt deck
  mb.addQuad(
    [-halfRoad, 0, halfZ], [halfRoad, 0, halfZ],
    [halfRoad, 0, -halfZ], [-halfRoad, 0, -halfZ],
    roadCol, 0, 0.38
  );

  // Subtle darker tire-wear lane tracks
  const wearCol = [roadCol[0] * 0.86, roadCol[1] * 0.86, roadCol[2] * 0.88];
  const halfLanes = (laneCount - 1) / 2;
  for (let i = 0; i < laneCount; i++) {
    const lx = (i - halfLanes) * LANE_WIDTH;
    mb.addQuad(
      [lx - 1.0, 0.005, halfZ], [lx + 1.0, 0.005, halfZ],
      [lx + 1.0, 0.005, -halfZ], [lx - 1.0, 0.005, -halfZ],
      wearCol, 0, 0.44
    );
  }

  // Outer shoulder solid lines
  const edgeX = halfRoad - 0.52;
  const edgeCol = map.id === 'canyon' ? [0.95, 0.84, 0.55] : [0.88, 0.91, 0.96];
  for (const sx of [-1, 1]) {
    const ex = sx * edgeX;
    mb.addQuad(
      [ex - 0.08, 0.015, halfZ], [ex + 0.08, 0.015, halfZ],
      [ex + 0.08, 0.015, -halfZ], [ex - 0.08, 0.015, -halfZ],
      edgeCol, 0.15, 0.2
    );
  }

  // Lane divider lines
  if (isTwoWay) {
    // Solid double yellow center line separating oncoming (-X) and forward (+X)
    const yellow = [0.98, 0.78, 0.18];
    for (const dx of [-0.14, 0.14]) {
      mb.addQuad(
        [dx - 0.07, 0.018, halfZ], [dx + 0.07, 0.018, halfZ],
        [dx + 0.07, 0.018, -halfZ], [dx - 0.07, 0.018, -halfZ],
        yellow, 0.22, 0.2
      );
    }
  }

  // Dashed lane lines
  const dashPositions = isTwoWay ? [-LANE_WIDTH, LANE_WIDTH] : [-LANE_WIDTH * 0.5, LANE_WIDTH * 0.5];
  const dashCol = [0.90, 0.93, 0.98];
  for (const lx of dashPositions) {
    for (let z = -halfZ + 3; z < halfZ; z += 10) {
      mb.addQuad(
        [lx - 0.07, 0.016, z + 2.4], [lx + 0.07, 0.016, z + 2.4],
        [lx + 0.07, 0.016, z - 2.4], [lx - 0.07, 0.016, z - 2.4],
        dashCol, 0.18, 0.2
      );
    }
  }

  // Concrete Jersey Barriers on both edges + emissive marker lights!
  const bX = halfRoad + 0.25;
  mb.addBox(-bX, 0.44, 0, 0.60, 0.88, chunkLen, barrierCol, 0, 0.18);
  mb.addBox(bX, 0.44, 0, 0.60, 0.88, chunkLen, barrierCol, 0, 0.18);

  const leftMarker = map.id === 'city' ? [1.0, 0.66, 0.22] : [1.0, 0.78, 0.32];
  const rightMarker = map.id === 'city' ? [0.24, 0.86, 1.0] : [0.85, 0.94, 1.0];
  for (let z = -halfZ + 5; z < halfZ; z += 10) {
    mb.addBox(-bX + 0.31, 0.58, z, 0.04, 0.11, 1.15, leftMarker, 0.95, 0.1);
    mb.addBox(bX - 0.31, 0.58, z, 0.04, 0.11, 1.15, rightMarker, 0.95, 0.1);
  }

  // Roadside highway streetlamps every 40m
  const poleCol = [0.28, 0.32, 0.40];
  const lampCol = map.id === 'canyon' ? [1.0, 0.82, 0.54] : [0.94, 0.96, 1.0];
  for (const sx of [-1, 1]) {
    const px = sx * (bX + 0.4);
    mb.addBox(px, 3.6, 0, 0.18, 7.2, 0.18, poleCol, 0, 0.35);
    mb.addBox(px - sx * 1.1, 7.1, 0, 2.3, 0.16, 0.18, poleCol, 0, 0.35);
    mb.addBox(px - sx * 1.9, 6.98, 0, 0.68, 0.12, 0.30, lampCol, 1.0, 0.1);
  }

  return mb.toFloat32Array();
}

function buildSceneryChunkMesh(map, trafficMode, variantIdx, chunkLen = 40) {
  const mb = new MeshBuilder();
  const isTwoWay = trafficMode === 'twoway';
  const laneCount = isTwoWay ? 4 : 3;
  const edge = (laneCount * LANE_WIDTH) * 0.5 + 1.5;

  // Deterministic pseudo-random per variant
  let s = (variantIdx + 1) * 7919 + map.id.charCodeAt(0) * 97;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  if (map.id === 'city') {
    // Downtown skyscrapers flanking both sides with dense emissive window rows
    const winPalettes = [
      [1.0, 0.86, 0.45],
      [0.84, 0.92, 1.0],
      [0.34, 0.86, 1.0],
      [1.0, 0.68, 0.40],
    ];
    for (const sx of [-1, 1]) {
      for (let b = 0; b < 3; b++) {
        const bw = 7 + rand() * 8;
        const bd = 9 + rand() * 8;
        const bh = 16 + rand() * 34;
        const bx = sx * (edge + 5.5 + bw * 0.5 + rand() * 14);
        const bz = -chunkLen * 0.5 + 6 + b * 13 + (rand() - 0.5) * 3;
        const shade = 0.08 + rand() * 0.08;
        mb.addBox(bx, bh * 0.5, bz, bw, bh, bd, [shade, shade + 0.02, shade + 0.07], 0, 0.15);

        // Glowing window strips facing the highway
        const wCol = winPalettes[Math.floor(rand() * winPalettes.length)];
        const faceX = bx - sx * (bw * 0.5 + 0.06);
        for (let wy = 4; wy < bh - 2; wy += 3.2) {
          if (rand() < 0.25) continue;
          mb.addBox(faceX, wy, bz, 0.08, 0.95, bd * 0.72, wCol, 0.92, 0.1);
        }
      }
    }

    // Elevated left-side monorail / overpass deck
    const railX = -(edge + 4.4);
    mb.addBox(railX, 5.2, 0, 2.2, 0.7, chunkLen, [0.18, 0.20, 0.28], 0, 0.2);
    mb.addBox(railX, 2.6, 0, 0.9, 5.2, 1.1, [0.15, 0.17, 0.24], 0, 0.2);

    // Periodic green Bayshore highway gantry sign!
    if (variantIdx % 3 === 0) {
      const span = edge * 2 + 1.2;
      mb.addBox(-edge - 0.4, 4.4, 0, 0.36, 8.8, 0.36, [0.34, 0.38, 0.46], 0, 0.35);
      mb.addBox(edge + 0.4, 4.4, 0, 0.36, 8.8, 0.36, [0.34, 0.38, 0.46], 0, 0.35);
      mb.addBox(0, 8.4, 0, span, 0.36, 0.36, [0.38, 0.42, 0.50], 0, 0.35);
      // Green illuminated highway route sign
      mb.addBox(0, 7.8, 0.22, 8.2, 1.85, 0.18, [0.06, 0.52, 0.32], 0.58, 0.15);
      mb.addBox(-1.6, 8.05, 0.33, 3.6, 0.28, 0.04, [0.95, 0.98, 0.96], 0.95, 0.1);
      mb.addBox(2.1, 8.05, 0.33, 2.2, 0.28, 0.04, [1.0, 0.86, 0.34], 0.95, 0.1);
      mb.addBox(0, 7.42, 0.33, 5.4, 0.18, 0.04, [0.85, 0.96, 0.90], 0.85, 0.1);
    }
  } else if (map.id === 'canyon') {
    // Stepped terracotta Red Rock mesas + saguaro cacti + desert boulders
    for (const sx of [-1, 1]) {
      const mx = sx * (edge + 24 + rand() * 16);
      const mh = 14 + rand() * 22;
      const mw = 18 + rand() * 14;
      const md = 20 + rand() * 14;
      const mz = (rand() - 0.5) * 14;
      mb.addTaperedBox(mx, 0, mh * 0.58, mz, mw, md, mw * 0.78, md * 0.80, 0, [0.64, 0.28, 0.17], 0, 0.08);
      mb.addTaperedBox(mx, mh * 0.58, mh, mz, mw * 0.72, md * 0.74, mw * 0.56, md * 0.58, 0, [0.76, 0.36, 0.22], 0, 0.08);

      // Saguaro cacti along roadside desert floor
      for (let c = 0; c < 3; c++) {
        const cx = sx * (edge + 3.5 + rand() * 10);
        const cz = -chunkLen * 0.5 + 5 + c * 13 + (rand() - 0.5) * 5;
        const ch = 2.6 + rand() * 1.8;
        const cCol = [0.18, 0.42, 0.22];
        mb.addBox(cx, ch * 0.5, cz, 0.45, ch, 0.45, cCol, 0, 0.1);
        mb.addBox(cx + 0.55, ch * 0.58, cz, 0.65, 0.34, 0.34, cCol, 0, 0.1);
        mb.addBox(cx + 0.78, ch * 0.78, cz, 0.34, 0.9, 0.34, cCol, 0, 0.1);
        mb.addBox(cx - 0.52, ch * 0.46, cz, 0.58, 0.32, 0.32, cCol, 0, 0.1);
        mb.addBox(cx - 0.74, ch * 0.66, cz, 0.32, 0.85, 0.32, cCol, 0, 0.1);
      }
    }
  } else {
    // Alpine Mountain Pass: towering snow-capped peaks + snowy pines + warm wood cabins!
    for (const sx of [-1, 1]) {
      // Towering blue-slate mountain with white snow cap
      const mx = sx * (edge + 26 + rand() * 18);
      const mh = 26 + rand() * 24;
      const mr = 18 + rand() * 12;
      const mz = (rand() - 0.5) * 12;
      mb.addCone(mx, -0.5, mz, mr, mh, [0.18, 0.24, 0.34], 5, 0.10);
      mb.addCone(mx, mh * 0.56, mz, mr * 0.44, mh * 0.46, [0.88, 0.93, 0.98], 5, 0.15);

      // Layered pine trees
      for (let t = 0; t < 4; t++) {
        const tx = sx * (edge + 3.2 + rand() * 12);
        const tz = -chunkLen * 0.5 + 4 + t * 9.5 + (rand() - 0.5) * 3;
        const th = 4.5 + rand() * 3.5;
        mb.addBox(tx, 0.8, tz, 0.42, 1.6, 0.42, [0.30, 0.20, 0.14], 0, 0.08);
        mb.addCone(tx, 1.2, tz, 1.85, th * 0.55, [0.10, 0.26, 0.20], 6, 0.08);
        mb.addCone(tx, 1.2 + th * 0.34, tz, 1.40, th * 0.52, [0.12, 0.31, 0.24], 6, 0.08);
        mb.addCone(tx, 1.2 + th * 0.62, tz, 0.95, th * 0.42, [0.82, 0.89, 0.96], 6, 0.12);
      }

      // Cozy alpine wooden cabin on select chunks
      if ((variantIdx + (sx > 0 ? 1 : 0)) % 3 === 0) {
        const kx = sx * (edge + 7.5);
        const kz = 4;
        mb.addBox(kx, 1.4, kz, 4.4, 2.8, 3.8, [0.36, 0.23, 0.15], 0, 0.1);
        mb.addCone(kx, 2.8, kz, 3.4, 2.0, [0.86, 0.91, 0.96], 4, 0.15);
        mb.addBox(kx - sx * 2.24, 1.5, kz, 0.08, 0.85, 1.2, [1.0, 0.80, 0.38], 0.95, 0.1);
      }
    }
  }

  return mb.toFloat32Array();
}

function buildGarageStageMesh() {
  const mb = new MeshBuilder();
  // Dark matte showroom floor
  mb.addDisc(0, -0.04, 0, 26, [0.06, 0.07, 0.11], 0, 0.35, 32);
  // Elevated turntable plinth
  mb.addDisc(0, 0.0, 0, 3.65, [0.13, 0.15, 0.21], 0, 0.55, 32);
  // Glowing outer rim ring segments
  const segs = 32;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const r0 = 3.56, r1 = 3.68;
    mb.addQuad(
      [Math.cos(a0) * r0, 0.015, Math.sin(a0) * r0],
      [Math.cos(a0) * r1, 0.015, Math.sin(a0) * r1],
      [Math.cos(a1) * r1, 0.015, Math.sin(a1) * r1],
      [Math.cos(a1) * r0, 0.015, Math.sin(a1) * r0],
      [0.95, 0.42, 0.28], 0.9, 0.1
    );
  }
  // Studio backdrop pillars
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const px = Math.cos(a) * 11.5;
    const pz = Math.sin(a) * 11.5;
    mb.addBox(px, 3.2, pz, 0.65, 6.4, 0.65, [0.14, 0.16, 0.23], 0, 0.3);
    mb.addBox(px * 0.96, 3.6, pz * 0.96, 0.12, 4.4, 0.12, [0.22, 0.78, 0.98], 0.85, 0.1);
  }
  return mb.toFloat32Array();
}

function buildCockpitMesh(isBike, paintRgb) {
  const dash = new MeshBuilder();
  const wheel = new MeshBuilder();
  const dark = [0.09, 0.10, 0.14];
  const carbon = [0.14, 0.16, 0.21];
  const glove = [0.18, 0.19, 0.24];
  const accent = [0.95, 0.36, 0.24];

  if (isBike) {
    // Sportbike fairing nose + windscreen frame + triple clamp
    dash.addTaperedBox(0, -0.34, -0.14, -0.68, 0.68, 0.50, 0.54, 0.36, -0.04, paintRgb, 0, 0.7);
    dash.addBox(0, -0.19, -0.64, 0.34, 0.14, 0.08, dark, 0, 0.4);
    dash.addBox(0, -0.17, -0.60, 0.24, 0.08, 0.02, [0.12, 0.82, 0.96], 0.9, 0.1);
    // Clip-on handlebars + gloved hands (rotates slightly in wheel mesh)
    wheel.addBox(0, 0, 0, 0.76, 0.05, 0.06, carbon, 0, 0.5);
    wheel.addBox(-0.32, 0.01, 0.04, 0.14, 0.09, 0.12, glove, 0, 0.2);
    wheel.addBox(0.32, 0.01, 0.04, 0.14, 0.09, 0.12, glove, 0, 0.2);
  } else {
    // Car dashboard cowl + A-pillars + roof brow + smooth continuous racing steering wheel
    dash.addBox(0, -0.44, -0.62, 1.80, 0.24, 0.44, dark, 0, 0.2);
    dash.addBox(0, -0.27, -0.58, 0.44, 0.12, 0.24, carbon, 0, 0.3);
    // Crisp glowing instrument cluster centered nicely away from bottom-left HUD
    dash.addBox(-0.085, -0.275, -0.455, 0.12, 0.055, 0.012, [0.16, 0.78, 0.98], 0.9, 0.1);
    dash.addBox(0.085, -0.275, -0.455, 0.12, 0.055, 0.012, [1.0, 0.54, 0.20], 0.9, 0.1);
    // A-pillars & top windshield frame
    dash.addBox(-0.84, 0.10, -0.46, 0.075, 0.88, 0.14, dark, 0, 0.2);
    dash.addBox(0.84, 0.10, -0.46, 0.075, 0.88, 0.14, dark, 0, 0.2);
    dash.addBox(0, 0.53, -0.40, 1.76, 0.09, 0.22, dark, 0, 0.2);
    // Hood visible past windshield
    dash.addBox(0, -0.35, -1.46, 1.54, 0.06, 1.08, paintRgb, 0, 0.65);

    // Smooth continuous racing steering wheel rim (connected quads around circle, no gaps!)
    const segs = 28;
    const rOut = 0.155;
    const rIn = 0.128;
    const dHalf = 0.014;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const midA = (a0 + a1) * 0.5;
      const isTop = Math.sin(midA) > 0.94 && Math.abs(Math.cos(midA)) < 0.26;
      const col = isTop ? accent : dark;
      const em = isTop ? 0.55 : 0;

      // Front face (+Z toward driver)
      wheel.addQuad(
        [c0 * rIn, s0 * rIn, dHalf], [c0 * rOut, s0 * rOut, dHalf],
        [c1 * rOut, s1 * rOut, dHalf], [c1 * rIn, s1 * rIn, dHalf],
        col, em, 0.35
      );
      // Outer rim face
      wheel.addQuad(
        [c0 * rOut, s0 * rOut, dHalf], [c0 * rOut, s0 * rOut, -dHalf],
        [c1 * rOut, s1 * rOut, -dHalf], [c1 * rOut, s1 * rOut, dHalf],
        col, em, 0.35
      );
      // Inner rim face
      wheel.addQuad(
        [c1 * rIn, s1 * rIn, dHalf], [c1 * rIn, s1 * rIn, -dHalf],
        [c0 * rIn, s0 * rIn, -dHalf], [c0 * rIn, s0 * rIn, dHalf],
        col, em, 0.35
      );
    }
    // 3 sleek sport spokes & center boss
    wheel.addBox(0, 0, 0.004, 0.072, 0.068, 0.028, carbon, 0, 0.4);
    wheel.addBox(0, -0.07, 0.002, 0.026, 0.12, 0.018, carbon, 0, 0.4);
    wheel.addBox(-0.07, 0, 0.002, 0.12, 0.026, 0.018, carbon, 0, 0.4);
    wheel.addBox(0.07, 0, 0.002, 0.12, 0.026, 0.018, carbon, 0, 0.4);
    // Compact gloved hands at 9 & 3 o'clock
    wheel.addBox(-0.142, 0, 0.014, 0.044, 0.068, 0.044, glove, 0, 0.2);
    wheel.addBox(0.142, 0, 0.014, 0.044, 0.068, 0.044, glove, 0, 0.2);
  }

  return {
    dashData: dash.toFloat32Array(),
    wheelData: wheel.toFloat32Array(),
  };
}

function buildFlameMesh() {
  const mb = new MeshBuilder();
  mb.addTaperedBox(0, 0, 0.18, 0, 0.16, 0.16, 0.03, 0.03, 0, [1.0, 0.52, 0.10], 1.0, 0);
  mb.addTaperedBox(0, 0, 0.34, 0, 0.10, 0.10, 0.02, 0.02, 0, [1.0, 0.92, 0.55], 1.0, 0);
  return mb.toFloat32Array();
}

// ==================== MAIN WEBGL RENDERER ====================

export class CuttingUpRenderer {
  constructor(glCanvas, fxCanvas) {
    this.glCanvas = glCanvas;
    this.fxCanvas = fxCanvas;
    this.fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;
    this.gl = null;
    this.ready = false;

    this.buffers = new Map();
    this.playerCacheKey = '';
    this.roadCacheKey = '';
    this.trafficBuffers = {};
    this.cockpitCacheKey = '';

    this.rainDrops = Array.from({ length: 120 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 16 + Math.random() * 26,
      speed: 1.5 + Math.random() * 1.1,
    }));

    this.garageYaw = 0.58;
    this.garagePitch = 0.22;
    this.garageAutoSpin = true;
    this.camLagX = 0;

    this.initGL();
  }

  initGL() {
    const gl = this.glCanvas.getContext('webgl', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    }) || this.glCanvas.getContext('experimental-webgl');

    if (!gl) {
      this.ready = false;
      return;
    }
    this.gl = gl;

    this.skyProg = this.createProgram(SKY_VS, SKY_FS);
    this.worldProg = this.createProgram(WORLD_VS, WORLD_FS);
    if (!this.skyProg || !this.worldProg) {
      this.ready = false;
      return;
    }

    // Fullscreen sky quad
    this.skyVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    // Pre-build static shared meshes (traffic archetypes, garage turntable, flames)
    const archs = [
      { type: 'sedan', width: 1.84, length: 4.35, height: 1.38 },
      { type: 'suv', width: 1.98, length: 4.72, height: 1.74 },
      { type: 'pickup', width: 1.98, length: 5.15, height: 1.72 },
      { type: 'van', width: 2.02, length: 5.10, height: 2.15 },
      { type: 'box_truck', width: 2.26, length: 6.9, height: 2.85 },
      { type: 'semi', width: 2.38, length: 11.4, height: 3.35 },
    ];
    for (const a of archs) {
      const m = buildTrafficMeshes(a);
      this.trafficBuffers[a.type] = {
        body: this.uploadBuffer(m.bodyData),
        detail: this.uploadBuffer(m.detailData),
      };
    }

    this.garageStageBuf = this.uploadBuffer(buildGarageStageMesh());
    this.flameBuf = this.uploadBuffer(buildFlameMesh());

    // Brake light glow bar + blinker glow cubes
    const brakeMb = new MeshBuilder();
    brakeMb.addBox(-0.62, 0, 0, 0.56, 0.16, 0.08, [1.0, 0.12, 0.12], 1.0, 0);
    brakeMb.addBox(0.62, 0, 0, 0.56, 0.16, 0.08, [1.0, 0.12, 0.12], 1.0, 0);
    this.brakeBuf = this.uploadBuffer(brakeMb.toFloat32Array());

    const blinkMb = new MeshBuilder();
    blinkMb.addBox(0, 0, 0, 0.24, 0.16, 0.12, [1.0, 0.68, 0.08], 1.0, 0);
    this.blinkerBuf = this.uploadBuffer(blinkMb.toFloat32Array());

    // Rival car mesh
    this.rivalBuf = this.uploadBuffer(buildPlayerVehicleMesh('jdm', {
      paint: 'pearl_white',
      spoiler: 'gtwing',
      groundEffects: true,
      underglow: 'cyan',
      rimFinish: 'gold',
      windowTint: 'dark_smoke',
      exhaust: 'titanium',
    }));

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    this.ready = true;
  }

  compileShader(type, src) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  createProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  uploadBuffer(floatData, existing = null) {
    const gl = this.gl;
    const vbo = existing ? existing.vbo : gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, floatData, gl.STATIC_DRAW);
    return { vbo, count: floatData.length / 11 };
  }

  resize(quality = 'high') {
    const dprMax = quality === 'low' ? 1.0 : (quality === 'medium' ? 1.25 : (quality === 'ultra' ? 2.0 : 1.6));
    const dpr = Math.min(window.devicePixelRatio || 1, dprMax);
    const w = Math.max(1, Math.floor(this.glCanvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.glCanvas.clientHeight * dpr));
    if (this.glCanvas.width !== w || this.glCanvas.height !== h) {
      this.glCanvas.width = w;
      this.glCanvas.height = h;
    }
    if (this.fxCanvas) {
      const fw = Math.max(1, Math.floor(this.fxCanvas.clientWidth * Math.min(window.devicePixelRatio || 1, 1.5)));
      const fh = Math.max(1, Math.floor(this.fxCanvas.clientHeight * Math.min(window.devicePixelRatio || 1, 1.5)));
      if (this.fxCanvas.width !== fw || this.fxCanvas.height !== fh) {
        this.fxCanvas.width = fw;
        this.fxCanvas.height = fh;
      }
    }
    if (this.gl) {
      this.gl.viewport(0, 0, w, h);
    }
  }

  ensurePlayerMesh(vehicleId, custom) {
    const key = vehicleId + ':' + JSON.stringify(custom);
    if (key === this.playerCacheKey && this.playerBuf) return;
    this.playerCacheKey = key;
    this.playerBuf = this.uploadBuffer(buildPlayerVehicleMesh(vehicleId, custom), this.playerBuf);

    const v = VEHICLE_MAP[vehicleId] || VEHICLE_MAP.hot_hatch;
    const paintObj = PAINT_FINISHES.find((p) => p.id === custom.paint) || PAINT_FINISHES[0];
    const cockpitKey = `${v.isBike ? 'b' : 'c'}:${paintObj.id}`;
    if (cockpitKey !== this.cockpitCacheKey) {
      this.cockpitCacheKey = cockpitKey;
      const ck = buildCockpitMesh(v.isBike, paintObj.rgb);
      this.cockpitDashBuf = this.uploadBuffer(ck.dashData, this.cockpitDashBuf);
      this.cockpitWheelBuf = this.uploadBuffer(ck.wheelData, this.cockpitWheelBuf);
    }
  }

  ensureMapMeshes(map, trafficMode) {
    const key = `${map.id}:${trafficMode}`;
    if (key === this.roadCacheKey && this.roadBuf) return;
    this.roadCacheKey = key;
    this.roadBuf = this.uploadBuffer(buildRoadChunkMesh(map, trafficMode, 40), this.roadBuf);
    this.sceneryBufs = [];
    for (let i = 0; i < 6; i++) {
      this.sceneryBufs.push(this.uploadBuffer(buildSceneryChunkMesh(map, trafficMode, i, 40)));
    }
  }

  drawSky(map, time, sunScreen = [0.58, 0.69]) {
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.skyProg);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVbo);
    const aPos = gl.getAttribLocation(this.skyProg, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    gl.uniform3fv(gl.getUniformLocation(this.skyProg, 'uSkyTop'), map.skyTop);
    gl.uniform3fv(gl.getUniformLocation(this.skyProg, 'uSkyHorizon'), map.skyHorizon);
    gl.uniform3fv(gl.getUniformLocation(this.skyProg, 'uSunColor'), map.sunColor);
    gl.uniform2fv(gl.getUniformLocation(this.skyProg, 'uSunScreen'), sunScreen);
    gl.uniform1f(gl.getUniformLocation(this.skyProg, 'uNightStars'), map.id === 'city' ? 1.0 : 0.0);
    gl.uniform1f(gl.getUniformLocation(this.skyProg, 'uTime'), time);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
  }

  beginWorldPass(viewProj, eyePos, map, wetness = 0) {
    const gl = this.gl;
    const p = this.worldProg;
    gl.useProgram(p);
    this.uModelLoc = gl.getUniformLocation(p, 'uModel');
    this.uTintLoc = gl.getUniformLocation(p, 'uTintColor');
    this.aPosLoc = gl.getAttribLocation(p, 'aPos');
    this.aNormLoc = gl.getAttribLocation(p, 'aNormal');
    this.aColLoc = gl.getAttribLocation(p, 'aColor');
    this.aMatLoc = gl.getAttribLocation(p, 'aMat');

    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uViewProj'), false, viewProj);
    gl.uniform3fv(gl.getUniformLocation(p, 'uEyePos'), eyePos);
    gl.uniform3fv(gl.getUniformLocation(p, 'uLightDir'), map.lightDir);
    gl.uniform3fv(gl.getUniformLocation(p, 'uLightColor'), map.lightColor);
    gl.uniform3fv(gl.getUniformLocation(p, 'uAmbient'), map.ambientColor);
    gl.uniform3fv(gl.getUniformLocation(p, 'uFogColor'), map.fogColor);
    gl.uniform1f(gl.getUniformLocation(p, 'uFogStart'), map.fogStart);
    gl.uniform1f(gl.getUniformLocation(p, 'uFogEnd'), map.fogEnd);
    gl.uniform1f(gl.getUniformLocation(p, 'uWetness'), wetness);
  }

  drawBuffer(buf, modelMat, tint = [1, 1, 1]) {
    if (!buf || !buf.count) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.vbo);
    const stride = 11 * 4;
    gl.enableVertexAttribArray(this.aPosLoc);
    gl.vertexAttribPointer(this.aPosLoc, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(this.aNormLoc);
    gl.vertexAttribPointer(this.aNormLoc, 3, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(this.aColLoc);
    gl.vertexAttribPointer(this.aColLoc, 3, gl.FLOAT, false, stride, 6 * 4);
    gl.enableVertexAttribArray(this.aMatLoc);
    gl.vertexAttribPointer(this.aMatLoc, 2, gl.FLOAT, false, stride, 9 * 4);

    gl.uniformMatrix4fv(this.uModelLoc, false, modelMat);
    gl.uniform3fv(this.uTintLoc, tint);
    gl.drawArrays(gl.TRIANGLES, 0, buf.count);
  }

  // ==================== RENDER DRIVING HIGHWAY SCENE ====================

  renderDriving(sim, cameraMode, settings, time, dt) {
    if (!this.ready) return;
    this.resize(settings.quality || 'high');
    const gl = this.gl;
    const map = sim.map;
    const p = sim.player;
    const isRain = sim.weatherId === 'rain';

    this.ensurePlayerMesh(sim.vehicleId, sim.custom);
    this.ensureMapMeshes(map, sim.trafficMode);

    gl.clearColor(map.fogColor[0], map.fogColor[1], map.fogColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const sunScreen = map.id === 'canyon' ? [0.48, 0.59] : (map.id === 'alpine' ? [0.68, 0.72] : [0.64, 0.74]);
    this.drawSky(map, time, sunScreen);

    // Camera FOV warp & sense of speed
    const speedKmh = p.speedMs * 3.6;
    const sosMap = { off: 0, subtle: 0.45, arcade: 1.0, intense: 1.65 };
    const sos = settings.reducedMotion ? 0 : (sosMap[settings.senseOfSpeed] ?? 1.0);
    const speedNorm = Math.max(0, Math.min(1.2, (speedKmh - 90) / 240));
    const baseFov = settings.baseFov || 65;
    const dynFov = (baseFov + speedNorm * 14 * sos) * Math.PI / 180;
    const aspect = this.glCanvas.width / Math.max(1, this.glCanvas.height);

    // Smooth camera lateral tracking + high-speed / crash shake
    this.camLagX += (p.x - this.camLagX) * Math.min(1, dt * 11);
    const microShake = sos * speedNorm * speedNorm * 0.022;
    const shakeAmp = sim.crashShake * 0.28 + microShake + (p.scrapeTimer > 0 ? 0.05 : 0);
    const shakeX = (Math.sin(time * 53) * 0.6 + Math.cos(time * 37) * 0.4) * shakeAmp;
    const shakeY = (Math.cos(time * 47) * 0.6 + Math.sin(time * 61) * 0.4) * shakeAmp;

    const hoodOffset = (settings.hoodHeightCm || 0) * 0.01;
    const glPlayerZ = -p.z;

    let eye, target;
    let up = [0, 1, 0];

    if (cameraMode === 'hood') {
      const h = (sim.stats.isBike ? 1.18 : p.height * 0.78) + hoodOffset;
      eye = [p.x + shakeX * 0.4, h + shakeY * 0.4, glPlayerZ - p.length * 0.14];
      target = [p.x + p.vx * 0.14, h - 0.18, glPlayerZ - 48];
    } else if (cameraMode === 'cockpit') {
      const h = (sim.stats.isBike ? 1.24 : p.height * 0.80) + hoodOffset;
      eye = [p.x + (sim.stats.isBike ? 0 : -0.28) + shakeX * 0.35, h + shakeY * 0.35, glPlayerZ + 0.12];
      target = [p.x + (sim.stats.isBike ? 0 : -0.24) + p.vx * 0.16, h - 0.12, glPlayerZ - 46];
      if (sim.stats.isBike) {
        const lean = p.roll * 0.52;
        up = [Math.sin(lean), Math.cos(lean), 0];
      }
    } else {
      // Chase cam
      const dist = sim.stats.isBike ? 4.4 : 5.8 + speedNorm * 0.55 * sos;
      const height = sim.stats.isBike ? 1.85 : (p.height + 0.92);
      const cx = this.camLagX * 0.72 + p.x * 0.28 + shakeX;
      eye = [cx, height + shakeY, glPlayerZ + dist];
      target = [p.x + p.vx * 0.08, 1.05, glPlayerZ - 26];
    }

    const proj = mat4Perspective(dynFov, aspect, 0.15, 340);
    const view = mat4LookAt(eye, target, up);
    const viewProj = mat4Multiply(proj, view);

    this.beginWorldPass(viewProj, eye, map, isRain ? 0.85 : 0.0);

    // 1. Draw endless repeating highway & scenery chunks
    const chunkLen = 40;
    const baseChunkIdx = Math.floor(p.z / chunkLen);
    const maxChunksAhead = settings.quality === 'low' ? 6 : 8;
    for (let c = baseChunkIdx - 1; c <= baseChunkIdx + maxChunksAhead; c++) {
      const glZ = -(c * chunkLen + chunkLen * 0.5);
      const m = mat4TRS(0, 0, glZ, 0, 0, 0);
      this.drawBuffer(this.roadBuf, m);
      const scIdx = ((c % this.sceneryBufs.length) + this.sceneryBufs.length) % this.sceneryBufs.length;
      this.drawBuffer(this.sceneryBufs[scIdx], m);
    }

    // 2. Draw NPC Traffic Vehicles
    const blinkOn = Math.floor(time * 5.5) % 2 === 0;
    for (const car of sim.traffic) {
      const tb = this.trafficBuffers[car.type] || this.trafficBuffers.sedan;
      const rotY = car.isOncoming ? Math.PI : 0;
      const laneYaw = Math.max(-0.18, Math.min(0.18, (car.targetX - car.x) * 0.12));
      const m = mat4TRS(car.x, 0, -car.z, 0, rotY - laneYaw, 0);
      this.drawBuffer(tb.body, m, car.color);
      this.drawBuffer(tb.detail, m);

      // Blinking turn indicator before lane change
      if (car.blinker !== 0 && blinkOn) {
        const bx = car.x + car.blinker * (car.width * 0.44);
        const bm = mat4TRS(bx, 0.72, -(car.z - car.length * 0.51), 0, 0, 0);
        this.drawBuffer(this.blinkerBuf, bm);
      }
    }

    // 3. Draw Optional Street Rivals
    const rivalLabels = [];
    for (const rival of sim.rivals) {
      const rm = mat4TRS(rival.x, 0, -rival.z, 0, -rival.yaw, 0);
      this.drawBuffer(this.rivalBuf, rm, rival.paint);
      const projPt = projectPoint(viewProj, rival.x, 1.95, -rival.z, this.fxCanvas.width, this.fxCanvas.height);
      if (projPt && projPt.depth < 140) {
        rivalLabels.push({ name: rival.name, distM: Math.round(rival.z - p.z), x: projPt.x, y: projPt.y });
      }
    }

    // 4. Draw Player Vehicle (in Chase & Hood cam) OR 3D Cockpit (in 1st-Person cam)
    if (cameraMode !== 'cockpit') {
      const playerMat = mat4TRS(p.x, 0, glPlayerZ, 0, -p.yaw, p.roll);
      this.drawBuffer(this.playerBuf, playerMat);

      // Extra glowing brake light flare when braking
      if (p.braking && !sim.stats.isBike) {
        const bm = mat4TRS(p.x, p.height * 0.56, glPlayerZ + p.length * 0.515, 0, -p.yaw, p.roll);
        this.drawBuffer(this.brakeBuf, bm);
      }

      // 3D Pops & Bangs Exhaust Flames!
      if (p.flameTimer > 0) {
        const flicker = 0.75 + Math.sin(time * 75) * 0.35;
        const offsets = sim.stats.isBike ? [0.24] : [-p.width * 0.28, p.width * 0.28];
        for (const ox of offsets) {
          const fm = mat4TRS(
            p.x + ox,
            sim.stats.isBike ? 0.48 : 0.32,
            glPlayerZ + p.length * 0.53,
            Math.PI * 0.5,
            -p.yaw,
            0,
            flicker,
            flicker * 1.4,
            flicker
          );
          this.drawBuffer(this.flameBuf, fm);
        }
      }
    } else {
      // 1st-Person 3D Cockpit Interior rendered right in front of the driver eye!
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const ckProj = mat4Perspective(62 * Math.PI / 180, aspect, 0.05, 10);
      const ckView = mat4LookAt([0, 0, 0], [0, -0.05, -1], [0, 1, 0]);
      const ckVP = mat4Multiply(ckProj, ckView);
      this.beginWorldPass(ckVP, [0, 0, 0], map, 0);

      const bobY = Math.sin(time * 22) * 0.002 * speedNorm;
      const dashMat = mat4TRS(0, bobY, 0, 0, 0, sim.stats.isBike ? p.roll * 0.25 : 0);
      this.drawBuffer(this.cockpitDashBuf, dashMat);

      const wheelAngle = -p.steerVisual * (sim.stats.isBike ? 0.22 : 1.05);
      const wheelMat = sim.stats.isBike
        ? mat4TRS(0, -0.24 + bobY, -0.52, 0, wheelAngle, p.roll * 0.25)
        : mat4TRS(0, -0.27 + bobY, -0.45, -0.15, 0, wheelAngle);
      this.drawBuffer(this.cockpitWheelBuf, wheelMat);
    }

    // 5. Render 2D FX Overlay (Rain, Speed Lines, Live Rear-View Mirror, Rival Name Tags)
    this.renderFxOverlay(sim, cameraMode, settings, time, dt, sos, speedNorm, rivalLabels);
  }

  // ==================== RENDER 3D GARAGE SHOWROOM TURNTABLE ====================

  renderGarage(vehicleId, custom, settings, time, dt, revAmount = 0, flameActive = false) {
    if (!this.ready) return;
    this.resize(settings.quality || 'high');
    const gl = this.gl;

    this.ensurePlayerMesh(vehicleId, custom);
    if (this.garageAutoSpin) {
      this.garageYaw += dt * 0.34;
    }

    const garageTheme = {
      id: 'garage',
      skyTop: [0.05, 0.06, 0.11],
      skyHorizon: [0.11, 0.14, 0.22],
      fogColor: [0.07, 0.08, 0.13],
      fogStart: 12,
      fogEnd: 34,
      sunColor: [0.95, 0.62, 0.40],
      lightDir: [0.48, 0.80, 0.56],
      lightColor: [0.96, 0.96, 1.0],
      ambientColor: [0.38, 0.42, 0.52],
    };

    gl.clearColor(0.06, 0.07, 0.11, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.drawSky(garageTheme, time, [0.76, 0.78]);

    const v = VEHICLE_MAP[vehicleId] || VEHICLE_MAP.hot_hatch;
    const aspect = this.glCanvas.width / Math.max(1, this.glCanvas.height);
    // Scale camera distance gracefully on narrower viewports so vehicle never clips behind garage sidebars
    const narrowBoost = aspect < 1.55 ? (1.55 - aspect) * 4.5 : 0;
    const radius = (v.isBike ? 5.2 : 8.2) + narrowBoost;
    const pitch = Math.max(0.12, Math.min(0.65, this.garagePitch));
    const eye = [
      Math.sin(this.garageYaw) * Math.cos(pitch) * radius,
      0.85 + Math.sin(pitch) * radius,
      Math.cos(this.garageYaw) * Math.cos(pitch) * radius,
    ];
    const target = [0, v.isBike ? 0.68 : 0.66, 0];

    const proj = mat4Perspective(44 * Math.PI / 180, aspect, 0.1, 80);
    const view = mat4LookAt(eye, target, [0, 1, 0]);
    const viewProj = mat4Multiply(proj, view);

    this.beginWorldPass(viewProj, eye, garageTheme, 0.25);
    this.drawBuffer(this.garageStageBuf, mat4Identity());

    // Live rev vibration on engine!
    const vibX = revAmount > 0.05 ? Math.sin(time * 90) * 0.014 * revAmount : 0;
    const vibRoll = revAmount > 0.05 ? Math.sin(time * 55) * 0.018 * revAmount : 0;
    const carMat = mat4TRS(vibX, 0.01, 0, 0, 0, vibRoll);
    this.drawBuffer(this.playerBuf, carMat);

    // Exhaust flames when revving with Pops & Bangs!
    if (flameActive) {
      const flicker = 0.8 + Math.sin(time * 80) * 0.35;
      const offsets = v.isBike ? [0.24] : [-v.dimensions.width * 0.28, v.dimensions.width * 0.28];
      for (const ox of offsets) {
        const fm = mat4TRS(
          ox,
          v.isBike ? 0.48 : 0.32,
          v.dimensions.length * 0.53,
          Math.PI * 0.5,
          0,
          0,
          flicker,
          flicker * 1.6,
          flicker
        );
        this.drawBuffer(this.flameBuf, fm);
      }
    }

    // Clear 2D FX overlay in garage
    if (this.fxCtx) {
      this.fxCtx.clearRect(0, 0, this.fxCanvas.width, this.fxCanvas.height);
    }
  }

  // ==================== 2D FX OVERLAY ====================

  renderFxOverlay(sim, cameraMode, settings, time, dt, sos, speedNorm, rivalLabels) {
    if (!this.fxCtx) return;
    const ctx = this.fxCtx;
    const W = this.fxCanvas.width;
    const H = this.fxCanvas.height;
    ctx.clearRect(0, 0, W, H);

    // 1. Diagonal falling rain streaks
    if (sim.weatherId === 'rain' && !settings.reducedMotion) {
      ctx.save();
      ctx.strokeStyle = 'rgba(195, 222, 255, 0.36)';
      ctx.lineWidth = Math.max(1, W / 960);
      ctx.beginPath();
      const windTilt = -0.22 - sim.player.vx * 0.025;
      for (const d of this.rainDrops) {
        d.y += d.speed * dt * (1.2 + speedNorm * 0.9);
        d.x += windTilt * dt * 0.38;
        if (d.y > 1.05) { d.y = -0.05; d.x = Math.random(); }
        if (d.x < -0.05) d.x = 1.05;
        if (d.x > 1.05) d.x = -0.05;
        const px = d.x * W;
        const py = d.y * H;
        ctx.moveTo(px, py);
        ctx.lineTo(px + windTilt * d.len, py + d.len);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 2. High-speed radial motion lines
    if (sos > 0.1 && speedNorm > 0.45 && sim.state === 'running') {
      const intensity = Math.min(1, (speedNorm - 0.45) * 1.4) * Math.min(1.4, sos);
      ctx.save();
      ctx.strokeStyle = `rgba(215, 234, 255, ${(0.18 * intensity).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      const cx = W * 0.5, cy = H * 0.46;
      const count = 24;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.sin(time * 8 + i) * 0.04;
        const inner = Math.min(W, H) * (0.44 - intensity * 0.06);
        const outer = Math.hypot(W, H) * 0.62;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Functional Live Rear-View Mirror in 1st-Person Cockpit Mode!
    if (cameraMode === 'cockpit' && !sim.stats.isBike) {
      this.drawRearViewMirror(ctx, sim, W, H);
    }

    // 4. Rival Floating Badges
    if (rivalLabels.length > 0) {
      ctx.save();
      ctx.font = `700 ${Math.max(11, Math.round(W * 0.011))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      for (const r of rivalLabels) {
        const tag = `${r.name} · ${r.distM >= 0 ? '+' : ''}${r.distM}m`;
        const tw = ctx.measureText(tag).width + 14;
        ctx.fillStyle = 'rgba(13, 18, 30, 0.82)';
        ctx.strokeStyle = 'rgba(72, 200, 255, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(r.x - tw * 0.5, r.y - 24, tw, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e8f4ff';
        ctx.fillText(tag, r.x, r.y - 9);
      }
      ctx.restore();
    }

    // 5. Guardrail Scrape Spark Glow
    if (sim.player.scrapeTimer > 0) {
      const side = sim.player.x < 0 ? 0 : W;
      const g = ctx.createRadialGradient(side, H * 0.68, 4, side, H * 0.68, W * 0.22);
      g.addColorStop(0, 'rgba(255, 196, 68, 0.52)');
      g.addColorStop(1, 'rgba(255, 110, 32, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // 6. Crash Red Impact Vignette
    if (sim.crashShake > 0.05) {
      ctx.fillStyle = `rgba(235, 42, 54, ${(sim.crashShake * 0.34).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  drawRearViewMirror(ctx, sim, W, H) {
    const mw = Math.min(260, W * 0.25);
    const mh = mw * 0.29;
    const mx = (W - mw) * 0.5;
    const my = Math.max(14, H * 0.03);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 10);
    ctx.fillStyle = '#0d1322';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#333d56';
    ctx.stroke();
    ctx.clip();

    // Horizon sky & tarmac behind player
    const horizonY = my + mh * 0.44;
    ctx.fillStyle = sim.mapId === 'canyon' ? '#8c4732' : (sim.mapId === 'alpine' ? '#4a5f7a' : '#141a30');
    ctx.fillRect(mx, my, mw, horizonY - my);
    ctx.fillStyle = '#1b1e29';
    ctx.fillRect(mx, horizonY, mw, mh - (horizonY - my));

    // Mirror lane perspective lines
    const vx = mx + mw * 0.5 - sim.player.x * 2.2;
    ctx.strokeStyle = 'rgba(235, 240, 255, 0.45)';
    ctx.lineWidth = 1.2;
    for (const frac of [-0.45, 0, 0.45]) {
      ctx.beginPath();
      ctx.moveTo(vx + frac * 18, horizonY);
      ctx.lineTo(vx + frac * mw * 0.85, my + mh);
      ctx.stroke();
    }

    // Traffic behind player (mirrored left-to-right just like a real mirror!)
    for (const car of sim.traffic) {
      const behindDist = sim.player.z - car.z;
      if (behindDist < 2 || behindDist > 58) continue;
      const scale = Math.max(0.12, 1 - behindDist / 60);
      const relX = (sim.player.x - car.x); // mirrored
      const cx = mx + mw * 0.5 + relX * (mw * 0.095) * scale;
      const cy = horizonY + (mh - (horizonY - my)) * (0.14 + scale * 0.68);
      const cw = Math.max(6, car.width * 12 * scale);
      const ch = Math.max(4, car.height * 8.5 * scale);

      ctx.fillStyle = `rgb(${Math.round(car.color[0] * 200)},${Math.round(car.color[1] * 200)},${Math.round(car.color[2] * 200)})`;
      ctx.fillRect(cx - cw * 0.5, cy - ch, cw, ch);

      // Headlights (cars behind us facing us) or red taillights (oncoming receding behind us)
      ctx.fillStyle = car.isOncoming ? '#ff3a44' : '#eef7ff';
      const lw = Math.max(2, cw * 0.22);
      ctx.fillRect(cx - cw * 0.42, cy - ch * 0.42, lw, Math.max(1.5, ch * 0.22));
      ctx.fillRect(cx + cw * 0.42 - lw, cy - ch * 0.42, lw, Math.max(1.5, ch * 0.22));
    }

    ctx.restore();
  }
}
