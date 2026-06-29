import { describe, it, expect } from 'vitest';
import {
  snapRatio,
  freqToHue,
  hueToRGB,
  freqToCymatic,
  solfeggioPull,
  freqToNoteIndex,
} from '../musicTheory';

describe('snapRatio', () => {
  it('returns 1.5 exactly for input 1.5 (perfect fifth)', () => {
    expect(snapRatio(1.5)).toBeCloseTo(1.5, 6);
  });

  it('snaps 1.502 toward 1.5', () => {
    const result = snapRatio(1.502);
    expect(Math.abs(result - 1.5)).toBeLessThan(Math.abs(1.502 - 1.5));
  });

  it('snaps 1.333 for perfect fourth', () => {
    expect(snapRatio(1.333)).toBeCloseTo(1.333, 3);
  });

  it('snaps 1.618 for golden ratio', () => {
    expect(snapRatio(1.618)).toBeCloseTo(1.618, 3);
  });

  it('does not snap values far from any sacred ratio', () => {
    const input = 1.42; // near tritone, not in SACRED_RATIOS
    const result = snapRatio(input);
    expect(Math.abs(result - input)).toBeLessThan(0.01);
  });

  it('normalizes ratios > 2 into [1, 2]', () => {
    // 3.0 normalizes to 1.5, which is the perfect fifth
    expect(snapRatio(3.0)).toBeCloseTo(1.5, 3);
  });

  it('normalizes ratios < 1 into [1, 2]', () => {
    // 0.75 normalizes to 1.5
    expect(snapRatio(0.75)).toBeCloseTo(1.5, 3);
  });
});

describe('freqToHue', () => {
  it('maps A (440Hz) to hue 90', () => {
    expect(freqToHue(440)).toBe(90);
  });

  it('maps C (~261.63Hz) to hue 0', () => {
    expect(freqToHue(261.63)).toBe(0);
  });

  it('maps G (~392Hz) to hue 30', () => {
    expect(freqToHue(392)).toBe(30);
  });

  it('returns 0 for freq <= 0', () => {
    expect(freqToHue(0)).toBe(0);
    expect(freqToHue(-100)).toBe(0);
  });
});

describe('hueToRGB', () => {
  it('red hue (0) has high R, low B', () => {
    const [r, , b] = hueToRGB(0);
    expect(r).toBeGreaterThan(0.5);
    expect(b).toBeLessThan(0.3);
  });

  it('green hue (120) has high G', () => {
    const [, g] = hueToRGB(120);
    expect(g).toBeGreaterThan(0.5);
  });

  it('blue hue (240) has high B', () => {
    const [, , b] = hueToRGB(240);
    expect(b).toBeGreaterThan(0.5);
  });

  it('returns values in [0, 1]', () => {
    for (const hue of [0, 60, 120, 180, 240, 300, 359]) {
      const [r, g, b] = hueToRGB(hue);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(1);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(1);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(1);
    }
  });
});

describe('freqToCymatic', () => {
  it('returns 3.0 for 100Hz (clamped minimum)', () => {
    // 2.0 + log2(100/80) * 1.6 = 2.515, clamped to 3.0
    expect(freqToCymatic(100)).toBeCloseTo(3.0, 1);
  });

  it('returns ~5.05 for 300Hz', () => {
    const expected = 2.0 + Math.log2(300 / 80) * 1.6;
    expect(freqToCymatic(300)).toBeCloseTo(expected, 1);
  });

  it('returns ~7.0 for 700Hz', () => {
    const expected = 2.0 + Math.log2(700 / 80) * 1.6;
    expect(freqToCymatic(700)).toBeCloseTo(expected, 1);
  });

  it('clamps to 3 for very low frequencies', () => {
    expect(freqToCymatic(20)).toBe(3.0);
  });

  it('clamps to 12 for very high frequencies', () => {
    expect(freqToCymatic(10000)).toBe(12.0);
  });

  it('returns 3.0 for f0 <= 0', () => {
    expect(freqToCymatic(0)).toBe(3.0);
    expect(freqToCymatic(-100)).toBe(3.0);
  });
});

describe('solfeggioPull', () => {
  it('returns ~1.0 at exact 528Hz', () => {
    expect(solfeggioPull(528)).toBeCloseTo(1.0, 2);
  });

  it('returns > 0 near 528Hz (within 3%)', () => {
    expect(solfeggioPull(528 * 1.02)).toBeGreaterThan(0);
  });

  it('returns 0 far from any solfeggio frequency', () => {
    expect(solfeggioPull(1000)).toBe(0);
  });

  it('detects octave variants', () => {
    // 264 = 528 / 2, should detect
    expect(solfeggioPull(264)).toBeCloseTo(1.0, 2);
  });

  it('returns 0 for f0 <= 0', () => {
    expect(solfeggioPull(0)).toBe(0);
    expect(solfeggioPull(-528)).toBe(0);
  });

  it('detects all 6 primary solfeggio frequencies', () => {
    for (const freq of [396, 417, 528, 639, 741, 852]) {
      expect(solfeggioPull(freq)).toBeGreaterThan(0.9);
    }
  });
});

describe('freqToNoteIndex', () => {
  it('maps A (440Hz) to index 5', () => {
    expect(freqToNoteIndex(440)).toBe(5);
  });

  it('maps C (~261.63Hz) to index 0', () => {
    expect(freqToNoteIndex(261.63)).toBe(0);
  });

  it('maps G (~392Hz) to index 4', () => {
    expect(freqToNoteIndex(392)).toBe(4);
  });

  it('returns -1 for invalid frequency', () => {
    expect(freqToNoteIndex(-1)).toBe(-1);
    expect(freqToNoteIndex(0)).toBe(-1);
  });
});
