import { useLayoutEffect, useRef, type RefObject } from 'react';
import vertSrc from '../shaders/mandala.vert';
import fragSrc from '../shaders/mandala.frag';
import wireVertSrc from '../shaders/wireframe.vert';
import wireFragSrc from '../shaders/wireframe.frag';
import { freqToHue, hueToRGB } from '../math/musicTheory';
import type { PerfInfo } from '../types/debug';

/** Audio parameters that get written every frame from the audio pipeline */
export interface AudioParams {
  folds: number;
  dissonance: number;
  amplitude: number;
  harmonicity: number;
  impact: number;
  coherence: number;
  color: [number, number, number];
  cymatic: number;
  solfeggio: number;
  activeNotes: number[]; // 8 glow intensities (0-1) for stella octangula vertices
}

export const DEFAULT_AUDIO: AudioParams = {
  folds: 6.0,          // default: hexagonal symmetry
  dissonance: 0.3,
  amplitude: 0.0,
  harmonicity: 0.7,
  impact: 0.0,
  coherence: 0.5,
  color: [0.4, 0.2, 0.7], // purple default
  cymatic: 5.0,        // default: pentagon (mid-range frequency)
  solfeggio: 0.0,      // default: no Solfeggio resonance
  activeNotes: [0, 0, 0, 0, 0, 0, 0, 0], // 8 vertices, all dim
};

interface UniformLocations {
  u_time: WebGLUniformLocation | null;
  u_resolution: WebGLUniformLocation | null;
  u_folds: WebGLUniformLocation | null;
  u_dissonance: WebGLUniformLocation | null;
  u_amplitude: WebGLUniformLocation | null;
  u_harmonicity: WebGLUniformLocation | null;
  u_impact: WebGLUniformLocation | null;
  u_coherence: WebGLUniformLocation | null;
  u_color: WebGLUniformLocation | null;
  u_quality: WebGLUniformLocation | null;
  u_cymatic: WebGLUniformLocation | null;
  u_solfeggio: WebGLUniformLocation | null;
}

// ─── Shader helpers ──────────────────────────────────────────────────

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to create shader');
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader compile error:\n${info}`);
  }
  return shader;
}

function linkProgram(
  gl: WebGL2RenderingContext,
  vertSource: string,
  fragSource: string,
): WebGLProgram {
  const vert = compileShader(gl, gl.VERTEX_SHADER, vertSource);
  const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSource);
  const program = gl.createProgram();
  if (!program) throw new Error('Failed to create program');
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`Program link error:\n${info}`);
  }
  gl.detachShader(program, vert);
  gl.detachShader(program, frag);
  gl.deleteShader(vert);
  gl.deleteShader(frag);
  return program;
}

function getUniformLocations(gl: WebGL2RenderingContext, program: WebGLProgram): UniformLocations {
  return {
    u_time: gl.getUniformLocation(program, 'u_time'),
    u_resolution: gl.getUniformLocation(program, 'u_resolution'),
    u_folds: gl.getUniformLocation(program, 'u_folds'),
    u_dissonance: gl.getUniformLocation(program, 'u_dissonance'),
    u_amplitude: gl.getUniformLocation(program, 'u_amplitude'),
    u_harmonicity: gl.getUniformLocation(program, 'u_harmonicity'),
    u_impact: gl.getUniformLocation(program, 'u_impact'),
    u_coherence: gl.getUniformLocation(program, 'u_coherence'),
    u_color: gl.getUniformLocation(program, 'u_color'),
    u_quality: gl.getUniformLocation(program, 'u_quality'),
    u_cymatic: gl.getUniformLocation(program, 'u_cymatic'),
    u_solfeggio: gl.getUniformLocation(program, 'u_solfeggio'),
  };
}

// ─── Inline 4x4 matrix math (no external dependency) ────────────────

function mat4Perspective(fov: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1.0 / Math.tan(fov / 2);
  const nf = 1.0 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function mat4LookAt(eye: number[], center: number[], up: number[]): Float32Array {
  const zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
  let len = 1 / Math.sqrt(zx * zx + zy * zy + zz * zz);
  const z0 = zx * len, z1 = zy * len, z2 = zz * len;
  const x0 = up[1] * z2 - up[2] * z1;
  const x1 = up[2] * z0 - up[0] * z2;
  const x2 = up[0] * z1 - up[1] * z0;
  len = 1 / Math.sqrt(x0 * x0 + x1 * x1 + x2 * x2);
  const xx = x0 * len, xy = x1 * len, xz = x2 * len;
  const y0 = z1 * xz - z2 * xy;
  const y1 = z2 * xx - z0 * xz;
  const y2 = z0 * xy - z1 * xx;
  return new Float32Array([
    xx, y0, z0, 0,
    xy, y1, z1, 0,
    xz, y2, z2, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(y0 * eye[0] + y1 * eye[1] + y2 * eye[2]),
    -(z0 * eye[0] + z1 * eye[1] + z2 * eye[2]),
    1,
  ]);
}

function mat4RotateY(out: Float32Array, a: Float32Array, rad: number): Float32Array {
  const s = Math.sin(rad), c = Math.cos(rad);
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  out.set(a);
  out[0] = a00 * c - a20 * s; out[1] = a01 * c - a21 * s;
  out[2] = a02 * c - a22 * s; out[3] = a03 * c - a23 * s;
  out[8] = a00 * s + a20 * c; out[9] = a01 * s + a21 * c;
  out[10] = a02 * s + a22 * c; out[11] = a03 * s + a23 * c;
  return out;
}

function mat4RotateX(out: Float32Array, a: Float32Array, rad: number): Float32Array {
  const s = Math.sin(rad), c = Math.cos(rad);
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  out.set(a);
  out[4] = a10 * c + a20 * s; out[5] = a11 * c + a21 * s;
  out[6] = a12 * c + a22 * s; out[7] = a13 * c + a23 * s;
  out[8] = a20 * c - a10 * s; out[9] = a21 * c - a11 * s;
  out[10] = a22 * c - a12 * s; out[11] = a23 * c - a13 * s;
  return out;
}

function mat4Multiply(out: Float32Array, a: Float32Array, b: Float32Array): Float32Array {
  for (let i = 0; i < 4; i++) {
    const ai0 = a[i], ai1 = a[i + 4], ai2 = a[i + 8], ai3 = a[i + 12];
    out[i]      = ai0 * b[0]  + ai1 * b[1]  + ai2 * b[2]  + ai3 * b[3];
    out[i + 4]  = ai0 * b[4]  + ai1 * b[5]  + ai2 * b[6]  + ai3 * b[7];
    out[i + 8]  = ai0 * b[8]  + ai1 * b[9]  + ai2 * b[10] + ai3 * b[11];
    out[i + 12] = ai0 * b[12] + ai1 * b[13] + ai2 * b[14] + ai3 * b[15];
  }
  return out;
}

// ─── Stella octangula geometry ───────────────────────────────────────

// Two interpenetrating tetrahedra, 8 vertices — sized to fit inside mandala center
const SCALE = 0.085;
const STELLA_VERTS: [number, number, number][] = [
  // Tetrahedron A
  [ 1 * SCALE,  1 * SCALE,  1 * SCALE],  // 0: C
  [ 1 * SCALE, -1 * SCALE, -1 * SCALE],  // 1: D
  [-1 * SCALE,  1 * SCALE, -1 * SCALE],  // 2: E
  [-1 * SCALE, -1 * SCALE,  1 * SCALE],  // 3: F
  // Tetrahedron B
  [-1 * SCALE, -1 * SCALE, -1 * SCALE],  // 4: G
  [-1 * SCALE,  1 * SCALE,  1 * SCALE],  // 5: A
  [ 1 * SCALE, -1 * SCALE,  1 * SCALE],  // 6: B
  [ 1 * SCALE,  1 * SCALE, -1 * SCALE],  // 7: C'
];

// Edge list: [vertexA, vertexB] pairs — 6 per tetrahedron = 12 total
const STELLA_EDGES: [number, number][] = [
  [0,1],[0,2],[0,3],[1,2],[1,3],[2,3], // Tet A
  [4,5],[4,6],[4,7],[5,6],[5,7],[6,7], // Tet B
];

// Face list: [v0, v1, v2] — 4 per tetrahedron = 8 total
// Winding order: CCW when viewed from outside (outward-facing normals)
const STELLA_FACES: [number, number, number][] = [
  [0,1,2],[0,3,1],[0,2,3],[1,3,2], // Tet A (CCW outward)
  [4,6,5],[4,5,7],[4,7,6],[5,6,7], // Tet B (CCW outward)
];

// Note frequencies for Circle of Fifths coloring (middle octave)
const NOTE_FREQS = [261.63, 293.66, 329.63, 349.23, 392.00, 440.00, 493.88, 523.25];

function getVertexColor(i: number): [number, number, number] {
  const hue = freqToHue(NOTE_FREQS[i]);
  return hueToRGB(hue);
}

/**
 * Build quad-line geometry: each edge becomes 4 vertices (2 triangles) for screen-space thickness.
 * Layout per quad-vertex (11 floats):
 *   a_position (3f) — this endpoint's 3D position
 *   a_glow     (1f) — this endpoint's glow (updated per frame)
 *   a_color    (3f) — this endpoint's RGB
 *   a_posB     (3f) — the OTHER endpoint's 3D position
 *   a_side     (1f) — -1 or +1 (which side of the line)
 *
 * For point vertices (vertex jewels), a_posB = (0,0,0), a_side = 0.
 */
const FLOATS_PER_QUAD_VERT = 11;
const NUM_EDGES = STELLA_EDGES.length; // 12
const NUM_FACES = STELLA_FACES.length; // 8
// 4 verts per edge quad + 3 verts per face triangle + 8 point verts
const TOTAL_VERTS = NUM_EDGES * 4 + NUM_FACES * 3 + 8;

function buildWireframeData(): {
  vertexData: Float32Array;
  edgeIndices: Uint16Array;
  faceIndices: Uint16Array;
  pointOffset: number;
  faceVertOffset: number;
} {
  const vertexData = new Float32Array(TOTAL_VERTS * FLOATS_PER_QUAD_VERT);
  const edgeIndices = new Uint16Array(NUM_EDGES * 6);
  const faceIndices = new Uint16Array(NUM_FACES * 3);

  let vi = 0; // vertex index
  let ii = 0; // edge index index

  // ── Edge quad vertices ──
  for (let e = 0; e < NUM_EDGES; e++) {
    const [a, b] = STELLA_EDGES[e];
    const posA = STELLA_VERTS[a];
    const posB = STELLA_VERTS[b];
    const colA = getVertexColor(a);
    const colB = getVertexColor(b);

    const baseVert = vi;
    for (let side = 0; side < 2; side++) {
      const pos = side === 0 ? posA : posB;
      const col = side === 0 ? colA : colB;
      const other = side === 0 ? posB : posA;
      for (let lr = -1; lr <= 1; lr += 2) {
        const off = vi * FLOATS_PER_QUAD_VERT;
        vertexData[off]     = pos[0];
        vertexData[off + 1] = pos[1];
        vertexData[off + 2] = pos[2];
        vertexData[off + 3] = 0;         // a_glow
        vertexData[off + 4] = col[0];
        vertexData[off + 5] = col[1];
        vertexData[off + 6] = col[2];
        vertexData[off + 7] = other[0];  // a_posB
        vertexData[off + 8] = other[1];
        vertexData[off + 9] = other[2];
        vertexData[off + 10] = lr;       // a_side (-1 or +1)
        vi++;
      }
    }

    edgeIndices[ii++] = baseVert;
    edgeIndices[ii++] = baseVert + 1;
    edgeIndices[ii++] = baseVert + 2;
    edgeIndices[ii++] = baseVert + 1;
    edgeIndices[ii++] = baseVert + 3;
    edgeIndices[ii++] = baseVert + 2;
  }

  // ── Face triangle vertices (a_side = 2.0 → face mode) ──
  const faceVertOffset = vi;
  let fi = 0;
  for (let f = 0; f < NUM_FACES; f++) {
    const [a, b, c] = STELLA_FACES[f];
    const verts = [a, b, c];
    for (let k = 0; k < 3; k++) {
      const idx = verts[k];
      const pos = STELLA_VERTS[idx];
      const col = getVertexColor(idx);
      const off = vi * FLOATS_PER_QUAD_VERT;
      vertexData[off]     = pos[0];
      vertexData[off + 1] = pos[1];
      vertexData[off + 2] = pos[2];
      vertexData[off + 3] = 0;       // a_glow
      vertexData[off + 4] = col[0];
      vertexData[off + 5] = col[1];
      vertexData[off + 6] = col[2];
      vertexData[off + 7] = 0;       // a_posB unused for faces
      vertexData[off + 8] = 0;
      vertexData[off + 9] = 0;
      vertexData[off + 10] = 2;      // a_side = 2 → face mode
      faceIndices[fi++] = vi;
      vi++;
    }
  }

  // ── Point vertices (a_side = 0 → point mode) ──
  const pointOffset = vi;
  for (let i = 0; i < 8; i++) {
    const pos = STELLA_VERTS[i];
    const col = getVertexColor(i);
    const off = vi * FLOATS_PER_QUAD_VERT;
    vertexData[off]     = pos[0];
    vertexData[off + 1] = pos[1];
    vertexData[off + 2] = pos[2];
    vertexData[off + 3] = 0;
    vertexData[off + 4] = col[0];
    vertexData[off + 5] = col[1];
    vertexData[off + 6] = col[2];
    vertexData[off + 7] = 0;
    vertexData[off + 8] = 0;
    vertexData[off + 9] = 0;
    vertexData[off + 10] = 0;
    vi++;
  }

  return { vertexData, edgeIndices, faceIndices, pointOffset, faceVertOffset };
}

// Pre-build a map: for each of the 8 note vertices, which buffer verts need glow updated
function buildGlowMap(faceVertOffset: number, pointOffset: number): Map<number, number[]> {
  const map = new Map<number, number[]>();
  for (let i = 0; i < 8; i++) map.set(i, []);

  // Edge quad vertices
  for (let e = 0; e < NUM_EDGES; e++) {
    const [a, b] = STELLA_EDGES[e];
    const baseVert = e * 4;
    map.get(a)!.push(baseVert, baseVert + 1);
    map.get(b)!.push(baseVert + 2, baseVert + 3);
  }

  // Face triangle vertices
  for (let f = 0; f < NUM_FACES; f++) {
    const [a, b, c] = STELLA_FACES[f];
    const base = faceVertOffset + f * 3;
    map.get(a)!.push(base);
    map.get(b)!.push(base + 1);
    map.get(c)!.push(base + 2);
  }

  // Point vertices
  for (let i = 0; i < 8; i++) {
    map.get(i)!.push(pointOffset + i);
  }

  return map;
}

// ─── Main hook ───────────────────────────────────────────────────────

/**
 * Core WebGL2 render loop — dual pass: mandala (2D SDF) + stella octangula (3D wireframe).
 * Reads audio params from audioRef every frame — zero React re-renders.
 */
export function useWebGL(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  audioRef: RefObject<AudioParams>,
  perfRef?: RefObject<PerfInfo | null>,
) {
  const startTimeRef = useRef(0);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      console.error('WebGL2 not supported');
      return;
    }

    // ── Pass 1: Mandala program ──
    let mandalaProgram: WebGLProgram;
    try {
      mandalaProgram = linkProgram(gl, vertSrc, fragSrc);
    } catch (e) {
      console.error(e);
      return;
    }
    const mandalaLocs = getUniformLocations(gl, mandalaProgram);

    // Fullscreen quad VAO — no VBO, vertices generated from gl_VertexID
    const mandalaVAO = gl.createVertexArray();
    gl.bindVertexArray(mandalaVAO);

    // ── Pass 2: Wireframe program ──
    let wireProgram: WebGLProgram;
    try {
      wireProgram = linkProgram(gl, wireVertSrc, wireFragSrc);
    } catch (e) {
      console.error('Wireframe shader error:', e);
      return;
    }
    const wireMVPLoc = gl.getUniformLocation(wireProgram, 'u_mvp');
    const wireResLoc = gl.getUniformLocation(wireProgram, 'u_resolution');
    const wirePointSizeLoc = gl.getUniformLocation(wireProgram, 'u_pointSize');
    const wireLineWidthLoc = gl.getUniformLocation(wireProgram, 'u_lineWidth');
    const wireHarmonicityLoc = gl.getUniformLocation(wireProgram, 'u_harmonicity');

    // ── Stella octangula geometry buffers (quad-line + faces + points) ──
    const { vertexData, edgeIndices, faceIndices, pointOffset, faceVertOffset } = buildWireframeData();
    const glowMap = buildGlowMap(faceVertOffset, pointOffset);

    const wireVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, wireVBO);
    gl.bufferData(gl.ARRAY_BUFFER, vertexData, gl.DYNAMIC_DRAW);

    // Combined index buffer: edge indices first, then face indices
    const combinedIndices = new Uint16Array(edgeIndices.length + faceIndices.length);
    combinedIndices.set(edgeIndices, 0);
    combinedIndices.set(faceIndices, edgeIndices.length);

    const wireIBO = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, wireIBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, combinedIndices, gl.STATIC_DRAW);
    const faceIndexByteOffset = edgeIndices.length * 2; // Uint16 = 2 bytes each

    const wireVAO = gl.createVertexArray();
    gl.bindVertexArray(wireVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, wireVBO);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, wireIBO);

    const STRIDE = FLOATS_PER_QUAD_VERT * 4; // 11 floats × 4 bytes
    // location 0: a_position (vec3)
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0);
    // location 1: a_glow (float)
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, STRIDE, 3 * 4);
    // location 2: a_color (vec3)
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, STRIDE, 4 * 4);
    // location 3: a_posB (vec3)
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, STRIDE, 7 * 4);
    // location 4: a_side (float)
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 1, gl.FLOAT, false, STRIDE, 10 * 4);

    gl.bindVertexArray(null);

    // ── Pre-allocate matrix temporaries ──
    const projMatrix = new Float32Array(16);
    const viewMatrix = mat4LookAt([0, 0, 3], [0, 0, 0], [0, 1, 0]);
    const modelMatrix = new Float32Array(16);
    const mvTemp = new Float32Array(16);
    const mvpMatrix = new Float32Array(16);

    // Detect quality: mobile gets 32 steps
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    const quality = isMobile ? 0.5 : 1.0;

    // ── Adaptive resolution scaling ──────────────────────────────────
    // Discrete DPR ladder (index 0 = crispest). We never exceed the
    // device's real DPR. Phones start lower since high-DPI fill rate is brutal.
    const DPR_LADDER = [2.0, 1.5, 1.0, 0.75, 0.5];
    let dprIndex = isMobile ? 2 : 0;

    // ── Resize handling ──
    let effectiveDpr = 1; // last DPR actually applied (for the debug overlay)
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, DPR_LADDER[dprIndex]);
      effectiveDpr = dpr;
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    // ── Render loop ──
    startTimeRef.current = performance.now() / 1000;
    let rafId = 0;
    let smoothedBreath = 0; // somatic breathing: heavily smoothed amplitude
    let lastFrameTime = 0;
    let smoothedFps = 60;   // EMA of instantaneous fps for a stable readout

    // Adaptive-DPR FPS tracking (hysteresis to avoid oscillation)
    let fpsAccum = 0;        // accumulated dt within the current window
    let fpsFrames = 0;       // frames within the current window
    let goodWindows = 0;     // consecutive comfortable windows (for upscaling)
    let lastAdjust = 0;      // timestamp (s) of last evaluation
    const WARMUP_S = 1.5;    // ignore the janky startup period
    const WINDOW_S = 1.0;    // evaluate at most once per second
    const FPS_LOW = 50;      // below this → drop a rung immediately
    const FPS_HIGH = 58;     // above this → counts as a comfortable window
    const UPSCALE_WINDOWS = 4; // consecutive good windows required to climb

    const render = () => {
      const now = performance.now() / 1000;
      const elapsed = now - startTimeRef.current;
      const dt = lastFrameTime > 0 ? now - lastFrameTime : 1 / 60;
      lastFrameTime = now;

      // Smoothed fps + current DPR for the debug overlay (zero React re-renders)
      if (dt > 0) smoothedFps += (1 / dt - smoothedFps) * 0.1;
      if (perfRef?.current) {
        perfRef.current.fps = smoothedFps;
        perfRef.current.dpr = effectiveDpr;
      }

      // ── Adaptive DPR evaluation ──
      fpsAccum += dt;
      fpsFrames++;
      if (elapsed > WARMUP_S && now - lastAdjust >= WINDOW_S && fpsAccum > 0) {
        const avgFps = fpsFrames / fpsAccum;
        if (avgFps < FPS_LOW && dprIndex < DPR_LADDER.length - 1) {
          // Struggling: drop a rung right away and reset upscale streak.
          dprIndex++;
          goodWindows = 0;
          resize();
        } else if (avgFps > FPS_HIGH && dprIndex > 0) {
          // Headroom: only climb after a sustained comfortable streak.
          goodWindows++;
          if (goodWindows >= UPSCALE_WINDOWS) {
            dprIndex--;
            goodWindows = 0;
            resize();
          }
        } else {
          // Neither clearly struggling nor comfortable: reset the streak.
          goodWindows = 0;
        }
        lastAdjust = now;
        fpsAccum = 0;
        fpsFrames = 0;
      }
      const audio = audioRef.current;

      // ── Pass 1: Mandala (fullscreen 2D SDF) ──
      gl.useProgram(mandalaProgram);
      gl.bindVertexArray(mandalaVAO);

      // Wrap time to prevent float32 precision loss after long sessions
      // 1000s cycle = ~16 min, plenty for all shader animations (longest period ~5.5s)
      gl.uniform1f(mandalaLocs.u_time, elapsed % 1000);
      gl.uniform2f(mandalaLocs.u_resolution, canvas.width, canvas.height);
      gl.uniform1f(mandalaLocs.u_folds, audio.folds);
      gl.uniform1f(mandalaLocs.u_dissonance, audio.dissonance);
      gl.uniform1f(mandalaLocs.u_amplitude, audio.amplitude);
      gl.uniform1f(mandalaLocs.u_harmonicity, audio.harmonicity);
      gl.uniform1f(mandalaLocs.u_impact, audio.impact);
      gl.uniform1f(mandalaLocs.u_coherence, audio.coherence);
      gl.uniform3f(mandalaLocs.u_color, audio.color[0], audio.color[1], audio.color[2]);
      gl.uniform1f(mandalaLocs.u_quality, quality);
      gl.uniform1f(mandalaLocs.u_cymatic, audio.cymatic);
      gl.uniform1f(mandalaLocs.u_solfeggio, audio.solfeggio);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // ── Pass 2: Stella Octangula wireframe (3D, additive blend) ──

      // Update per-vertex glow from activeNotes via glow map
      gl.bindBuffer(gl.ARRAY_BUFFER, wireVBO);
      for (let noteIdx = 0; noteIdx < 8; noteIdx++) {
        const glow = audio.activeNotes[noteIdx] || 0;
        for (const vi of glowMap.get(noteIdx)!) {
          vertexData[vi * FLOATS_PER_QUAD_VERT + 3] = glow;
        }
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertexData);

      // Build MVP: Projection × View × Model(rotation)
      const aspect = canvas.width / canvas.height;
      const fov = 45 * Math.PI / 180;
      const proj = mat4Perspective(fov, aspect, 0.1, 10.0);
      projMatrix.set(proj);

      // Somatic breathing: very slow follow, max 15% scale increase
      const breathAlpha = 1 - Math.pow(1 - 0.03, dt / (1/60));
      smoothedBreath += (audio.amplitude - smoothedBreath) * breathAlpha;
      const breathScale = 1.0 + smoothedBreath * 0.15;

      // Model: slow rotation + breath scale
      modelMatrix.set([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
      const wrappedTime = elapsed % 1000;
      mat4RotateY(modelMatrix, modelMatrix, wrappedTime * 0.3);
      mat4RotateX(modelMatrix, modelMatrix, wrappedTime * 0.2);
      // Uniform scale (multiply 3x3 rotation submatrix)
      for (let i = 0; i < 12; i++) if (i % 4 !== 3) modelMatrix[i] *= breathScale;

      // MVP = proj × view × model
      mat4Multiply(mvTemp, viewMatrix, modelMatrix);
      mat4Multiply(mvpMatrix, projMatrix, mvTemp);

      // Enable additive blending
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);

      gl.useProgram(wireProgram);
      gl.bindVertexArray(wireVAO);
      gl.uniformMatrix4fv(wireMVPLoc, false, mvpMatrix);
      gl.uniform2f(wireResLoc, canvas.width, canvas.height);
      gl.uniform1f(wireHarmonicityLoc, audio.harmonicity);

      // Draw faces first (transparent, backface-culled for clean glass look)
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.drawElements(gl.TRIANGLES, faceIndices.length, gl.UNSIGNED_SHORT, faceIndexByteOffset);
      gl.disable(gl.CULL_FACE);

      // Draw edge quads
      gl.uniform1f(wireLineWidthLoc, isMobile ? 1.8 : 2.4);
      gl.drawElements(gl.TRIANGLES, edgeIndices.length, gl.UNSIGNED_SHORT, 0);

      // Draw vertex jewels (points)
      gl.uniform1f(wirePointSizeLoc, isMobile ? 2.0 : 3.2);
      gl.drawArrays(gl.POINTS, pointOffset, 8);

      // Restore state
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.bindVertexArray(null);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    // Cleanup
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      gl.deleteVertexArray(mandalaVAO);
      gl.deleteProgram(mandalaProgram);
      gl.deleteVertexArray(wireVAO);
      gl.deleteBuffer(wireVBO);
      gl.deleteBuffer(wireIBO);
      gl.deleteProgram(wireProgram);
    };
  }, [canvasRef, audioRef, perfRef]);
}
