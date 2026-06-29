import { describe, it, expect } from 'vitest';
import { expSmooth, dtAlpha, computeRMS, computeHarmonicity } from '../fastMath';
import { generateSine, SR, N } from './test-signals';

describe('expSmooth', () => {
  it('blends halfway at alpha=0.5', () => {
    expect(expSmooth(1.0, 0.0, 0.5)).toBeCloseTo(0.5);
  });

  it('jumps instantly at alpha=1.0', () => {
    expect(expSmooth(1.0, 0.0, 1.0)).toBeCloseTo(1.0);
  });

  it('stays put at alpha=0.0', () => {
    expect(expSmooth(1.0, 0.0, 0.0)).toBeCloseTo(0.0);
  });

  it('converges over multiple iterations', () => {
    let val = 0;
    for (let i = 0; i < 100; i++) val = expSmooth(1.0, val, 0.1);
    expect(val).toBeCloseTo(1.0, 2);
  });
});

describe('dtAlpha', () => {
  it('returns the same alpha at 60fps (identity)', () => {
    expect(dtAlpha(0.2, 1/60)).toBeCloseTo(0.2, 4);
  });

  it('produces larger alpha at 30fps (half framerate = bigger step)', () => {
    const a30 = dtAlpha(0.2, 1/30);
    expect(a30).toBeGreaterThan(0.2);
  });

  it('produces smaller alpha at 144fps', () => {
    const a144 = dtAlpha(0.2, 1/144);
    expect(a144).toBeLessThan(0.2);
  });

  it('converges to same value regardless of framerate', () => {
    const alpha = 0.1;
    // 60 frames at 60fps
    let val60 = 0;
    for (let i = 0; i < 60; i++) val60 = expSmooth(1.0, val60, dtAlpha(alpha, 1/60));
    // 30 frames at 30fps (same 1-second wall time)
    let val30 = 0;
    for (let i = 0; i < 30; i++) val30 = expSmooth(1.0, val30, dtAlpha(alpha, 1/30));
    // 144 frames at 144fps (same 1-second wall time)
    let val144 = 0;
    for (let i = 0; i < 144; i++) val144 = expSmooth(1.0, val144, dtAlpha(alpha, 1/144));

    // All should converge to approximately the same value after 1 second
    expect(val30).toBeCloseTo(val60, 2);
    expect(val144).toBeCloseTo(val60, 2);
  });
});

describe('computeRMS', () => {
  it('returns ~0.707 for a unit sine wave', () => {
    const sine = generateSine(440, SR, N);
    const rms = computeRMS(sine);
    expect(rms).toBeCloseTo(1 / Math.SQRT2, 2);
  });

  it('returns 0 for silence', () => {
    expect(computeRMS(new Float32Array(N))).toBe(0);
  });

  it('returns 1 for a DC signal of amplitude 1', () => {
    const dc = new Float32Array(N).fill(1.0);
    expect(computeRMS(dc)).toBeCloseTo(1.0);
  });

  it('scales linearly with amplitude', () => {
    const half = generateSine(440, SR, N, 0.5);
    const full = generateSine(440, SR, N, 1.0);
    expect(computeRMS(half)).toBeCloseTo(computeRMS(full) * 0.5, 2);
  });
});

describe('computeHarmonicity', () => {
  it('returns 1.0 for a perfect harmonic series', () => {
    expect(computeHarmonicity(440, [880, 1320, 1760])).toBeCloseTo(1.0);
  });

  it('returns near 0 for inharmonic frequencies', () => {
    expect(computeHarmonicity(440, [513, 678, 1037])).toBeLessThan(0.3);
  });

  it('returns 0 with no overtones', () => {
    expect(computeHarmonicity(440, [])).toBe(0);
  });

  it('returns 0 with f0=0', () => {
    expect(computeHarmonicity(0, [880])).toBe(0);
  });

  it('returns 1.0 for a single perfect overtone', () => {
    expect(computeHarmonicity(200, [400])).toBeCloseTo(1.0);
  });
});
