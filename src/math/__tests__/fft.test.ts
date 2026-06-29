import { describe, it, expect } from 'vitest';
import { magnitudeSpectrum } from '../fft';
import { generateSine, generateMultiSine, SR, N, BIN_HZ } from './test-signals';

describe('magnitudeSpectrum', () => {
  it('detects peak at 440Hz for a pure sine', () => {
    const signal = generateSine(440, SR, N);
    const spectrum = magnitudeSpectrum(signal);
    const expectedBin = Math.round(440 / BIN_HZ);

    // Find the actual peak bin
    let peakBin = 0;
    let peakVal = -Infinity;
    for (let i = 1; i < spectrum.length; i++) {
      if (spectrum[i] > peakVal) {
        peakVal = spectrum[i];
        peakBin = i;
      }
    }

    // Peak should be within 1 bin of expected
    expect(Math.abs(peakBin - expectedBin)).toBeLessThanOrEqual(1);
    // Peak should be well above noise floor
    expect(peakVal).toBeGreaterThan(-30);
  });

  it('detects two peaks for a two-tone signal (440 + 880)', () => {
    const signal = generateMultiSine([440, 880], SR, N);
    const spectrum = magnitudeSpectrum(signal);

    const bin440 = Math.round(440 / BIN_HZ);
    const bin880 = Math.round(880 / BIN_HZ);

    // Both expected bins should be local peaks (higher than neighbors)
    for (const bin of [bin440, bin880]) {
      const val = spectrum[bin];
      const left = spectrum[bin - 2] ?? -100;
      const right = spectrum[bin + 2] ?? -100;
      expect(val).toBeGreaterThan(left);
      expect(val).toBeGreaterThan(right);
    }
  });

  it('returns low values for silence', () => {
    const silence = new Float32Array(N);
    const spectrum = magnitudeSpectrum(silence);

    for (let i = 0; i < spectrum.length; i++) {
      expect(spectrum[i]).toBeLessThanOrEqual(-80);
    }
  });

  it('detects peak at bin 0 for DC signal', () => {
    const dc = new Float32Array(N).fill(1.0);
    const spectrum = magnitudeSpectrum(dc);

    let peakBin = 0;
    let peakVal = -Infinity;
    for (let i = 0; i < spectrum.length; i++) {
      if (spectrum[i] > peakVal) {
        peakVal = spectrum[i];
        peakBin = i;
      }
    }

    expect(peakBin).toBe(0);
  });
});
