import { describe, it, expect } from 'vitest';
import { ratioConsonance, computeConsonance } from '../consonance';

describe('ratioConsonance', () => {
  it('returns 1.0 for unison (ratio 1.0)', () => {
    expect(ratioConsonance(1.0)).toBe(1.0);
  });

  it('returns 0.92 for perfect fifth (ratio 1.5)', () => {
    expect(ratioConsonance(1.5)).toBe(0.92);
  });

  it('returns 0.88 for perfect fourth (ratio 1.333)', () => {
    expect(ratioConsonance(1.333)).toBe(0.88);
  });

  it('returns 0.20 for tritone (ratio ~1.414)', () => {
    expect(ratioConsonance(1.414)).toBe(0.20);
  });

  it('returns 0.95 for octave (ratio 2.0)', () => {
    expect(ratioConsonance(2.0)).toBe(0.95);
  });

  it('normalizes ratios above 2.0', () => {
    // 3.0 normalizes to 1.5, which is the perfect fifth
    expect(ratioConsonance(3.0)).toBe(0.92);
  });

  it('returns a value between 0 and 1 for arbitrary ratios', () => {
    const result = ratioConsonance(1.45);
    expect(result).toBeGreaterThanOrEqual(0);
    expect(result).toBeLessThanOrEqual(1);
  });
});

describe('computeConsonance', () => {
  it('returns ~0.95 for an octave pair (220 + 440)', () => {
    expect(computeConsonance([220, 440])).toBeCloseTo(0.95, 1);
  });

  it('returns 0.5 for a single frequency (neutral)', () => {
    expect(computeConsonance([440])).toBe(0.5);
  });

  it('returns 0.5 for empty array', () => {
    expect(computeConsonance([])).toBe(0.5);
  });

  it('returns high consonance for a major triad', () => {
    // C major: C4, E4, G4
    const result = computeConsonance([261.63, 329.63, 392.00]);
    expect(result).toBeGreaterThan(0.7);
  });

  it('returns lower consonance for a semitone cluster', () => {
    // Adjacent semitones are dissonant
    const result = computeConsonance([440, 466.16, 493.88]);
    expect(result).toBeLessThan(0.7);
  });
});
