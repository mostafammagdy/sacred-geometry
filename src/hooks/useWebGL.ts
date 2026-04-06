import { useLayoutEffect, useRef, type RefObject } from 'react';
import vertSrc from '../shaders/mandala.vert';
import fragSrc from '../shaders/mandala.frag';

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

function createProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const vert = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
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
  // Shaders are linked — can detach and delete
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

/**
 * Core WebGL2 render loop.
 * Reads audio params from audioRef every frame — zero React re-renders.
 */
export function useWebGL(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  audioRef: RefObject<AudioParams>,
) {
  const startTimeRef = useRef(0);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) {
      console.error('WebGL2 not supported');
      return;
    }

    // Compile & link
    let program: WebGLProgram;
    try {
      program = createProgram(gl);
    } catch (e) {
      console.error(e);
      return;
    }

    gl.useProgram(program);
    const locs = getUniformLocations(gl, program);

    // Fullscreen quad VAO — no VBO, vertices generated from gl_VertexID
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    // Detect quality: mobile gets 32 steps
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    const quality = isMobile ? 0.5 : 1.0;

    // --- Resize handling ---
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2); // cap at 2x for perf
      const w = canvas.clientWidth * dpr;
      const h = canvas.clientHeight * dpr;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize(); // initial

    // --- Render loop ---
    startTimeRef.current = performance.now() / 1000;
    let rafId = 0;

    const render = () => {
      const now = performance.now() / 1000;
      const elapsed = now - startTimeRef.current;
      const audio = audioRef.current;

      gl.uniform1f(locs.u_time, elapsed);
      gl.uniform2f(locs.u_resolution, canvas.width, canvas.height);
      gl.uniform1f(locs.u_folds, audio.folds);
      gl.uniform1f(locs.u_dissonance, audio.dissonance);
      gl.uniform1f(locs.u_amplitude, audio.amplitude);
      gl.uniform1f(locs.u_harmonicity, audio.harmonicity);
      gl.uniform1f(locs.u_impact, audio.impact);
      gl.uniform1f(locs.u_coherence, audio.coherence);
      gl.uniform3f(locs.u_color, audio.color[0], audio.color[1], audio.color[2]);
      gl.uniform1f(locs.u_quality, quality);
      gl.uniform1f(locs.u_cymatic, audio.cymatic);
      gl.uniform1f(locs.u_solfeggio, audio.solfeggio);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    // Cleanup
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    };
  }, [canvasRef, audioRef]);
}
