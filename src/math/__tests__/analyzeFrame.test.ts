import { describe, it, expect } from 'vitest';
import { analyzeFrame, INITIAL_STATE } from '../analyzeFrame';
import { magnitudeSpectrum } from '../fft';
import { generateSine, SR, N } from './test-signals';

describe('analyzeFrame', () => {
  it('decays amplitude on silent input', () => {
    const silence = new Float32Array(N);
    const freqBuf = magnitudeSpectrum(silence);

    const { params } = analyzeFrame(silence, freqBuf, 0, 0, [], INITIAL_STATE);

    // Amplitude should decay toward 0 from initial state (which is 0)
    expect(params.amplitude).toBeLessThanOrEqual(INITIAL_STATE.amplitude);
  });

  it('produces reasonable params for a 440Hz sine', () => {
    const signal = generateSine(440, SR, N);
    const freqBuf = magnitudeSpectrum(signal);

    const { params } = analyzeFrame(signal, freqBuf, 440, 0.9, [880], INITIAL_STATE);

    expect(params.amplitude).toBeGreaterThan(0);
    expect(params.folds).toBeGreaterThanOrEqual(3);
    expect(params.folds).toBeLessThanOrEqual(12);
    expect(params.harmonicity).toBeGreaterThan(0);
    expect(params.color[0]).toBeGreaterThanOrEqual(0);
    expect(params.color[0]).toBeLessThanOrEqual(1);
    expect(params.color[1]).toBeGreaterThanOrEqual(0);
    expect(params.color[1]).toBeLessThanOrEqual(1);
    expect(params.color[2]).toBeGreaterThanOrEqual(0);
    expect(params.color[2]).toBeLessThanOrEqual(1);
    expect(params.cymatic).toBeGreaterThanOrEqual(3);
    expect(params.cymatic).toBeLessThanOrEqual(12);
  });

  it('converges after multiple frames of the same signal', () => {
    const signal = generateSine(440, SR, N);
    const freqBuf = magnitudeSpectrum(signal);

    let state = INITIAL_STATE;
    let prevParams = null;
    for (let i = 0; i < 30; i++) {
      const result = analyzeFrame(signal, freqBuf, 440, 0.9, [880], state);
      prevParams = result.params;
      state = result.next;
    }

    // Run one more frame and check convergence
    const final = analyzeFrame(signal, freqBuf, 440, 0.9, [880], state);

    expect(Math.abs(final.params.amplitude - prevParams!.amplitude)).toBeLessThan(0.01);
    expect(Math.abs(final.params.folds - prevParams!.folds)).toBeLessThan(0.05);
    expect(Math.abs(final.params.harmonicity - prevParams!.harmonicity)).toBeLessThan(0.01);
    expect(Math.abs(final.params.dissonance - prevParams!.dissonance)).toBeLessThan(0.01);
  });

  it('detects impact on onset (silence then loud)', () => {
    const silence = new Float32Array(N);
    const silentFreq = magnitudeSpectrum(silence);

    // First frame: silence
    const { next: afterSilence } = analyzeFrame(silence, silentFreq, 0, 0, [], INITIAL_STATE);

    // Second frame: loud signal
    const loud = generateSine(440, SR, N);
    const loudFreq = magnitudeSpectrum(loud);
    const { params } = analyzeFrame(loud, loudFreq, 440, 0.9, [880], afterSilence);

    expect(params.impact).toBeGreaterThan(0.05);
  });

  it('maintains activeNotes array of length 8', () => {
    const signal = generateSine(440, SR, N);
    const freqBuf = magnitudeSpectrum(signal);

    const { params } = analyzeFrame(signal, freqBuf, 440, 0.9, [880], INITIAL_STATE);

    expect(params.activeNotes).toHaveLength(8);
    for (const note of params.activeNotes) {
      expect(note).toBeGreaterThanOrEqual(0);
      expect(note).toBeLessThanOrEqual(1);
    }
  });
});
