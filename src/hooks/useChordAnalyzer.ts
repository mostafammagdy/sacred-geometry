import { useRef, useCallback } from 'react';
import type { AudioEngine } from './useAudioEngine';
import type { AudioParams } from './useWebGL';
import type { PitchResult } from './usePitchDetector';
import { expSmooth, computeRMS, computeHarmonicity } from '../math/fastMath';
import { computeConsonance } from '../math/consonance';
import { snapRatio, freqToHue, hueToRGB, freqToCymatic, solfeggioPull, freqToNoteIndex } from '../math/musicTheory';

const NOISE_GATE = 0.008; // RMS below this = silence, hold previous values

// Smoothing alphas (per-param, per the plan)
const ALPHA = {
  amplitude:   0.20,
  dissonance:  0.08,
  folds:       0.05,
  harmonicity: 0.10,
  impact:      0.30,
  coherence:   0.05,
  colorR:      0.03,
  colorG:      0.03,
  colorB:      0.03,
  cymatic:     0.08,
  solfeggio:   0.12,
} as const;

/**
 * Orchestrator: runs each frame, reads pitch + FFT, computes all derived
 * shader parameters, applies exponential smoothing, writes to audioRef.
 */
export function useChordAnalyzer(
  audioRef: React.RefObject<AudioParams>,
) {
  const prevRef = useRef({
    amplitude: 0,
    dissonance: 0.3,
    folds: 6.0,
    harmonicity: 0.7,
    impact: 0,
    coherence: 0.5,
    colorR: 0.4,
    colorG: 0.2,
    colorB: 0.7,
    prevEnergy: 0,
    cymatic: 5.0,
    solfeggio: 0.0,
    activeNotes: [0, 0, 0, 0, 0, 0, 0, 0],
  });

  const analyze = useCallback((engine: AudioEngine, pitch: PitchResult) => {
    const prev = prevRef.current;
    const { analyser, timeBuf, freqBuf } = engine;

    // --- Amplitude (RMS, gated) ---
    analyser.getFloatTimeDomainData(timeBuf);
    const rms = computeRMS(timeBuf);
    const gatedRMS = rms < NOISE_GATE ? prev.amplitude * 0.95 : rms; // gentle decay in silence
    const amplitude = expSmooth(gatedRMS, prev.amplitude, ALPHA.amplitude);

    // --- Spectral flux / impact (energy delta) ---
    analyser.getFloatFrequencyData(freqBuf);
    let energy = 0;
    for (let i = 0; i < freqBuf.length; i++) {
      // freqBuf is in dB, convert to linear for summing
      const linear = Math.pow(10, freqBuf[i] / 20);
      energy += linear * linear;
    }
    const rawImpact = Math.max(0, energy - prev.prevEnergy);
    // Normalize: impact is typically huge, scale it down
    const normalizedImpact = Math.min(1.0, rawImpact / (prev.prevEnergy + 0.001));
    const impact = expSmooth(normalizedImpact, prev.impact, ALPHA.impact);

    // --- Pitch-derived params (only if we have a good pitch) ---
    let folds = prev.folds;
    let dissonance = prev.dissonance;
    let harmonicity = prev.harmonicity;
    let colorR = prev.colorR;
    let colorG = prev.colorG;
    let colorB = prev.colorB;
    let cymatic = prev.cymatic;
    let solfeggio = prev.solfeggio;

    if (pitch.f0 > 0 && rms >= NOISE_GATE) {
      // Dominant ratio: if we have overtones, use first overtone / f0
      let dominantRatio = 1.5; // default to perfect fifth
      if (pitch.overtones.length > 0) {
        dominantRatio = pitch.overtones[0] / pitch.f0;
        // Normalize to [1, 2]
        while (dominantRatio > 2.0) dominantRatio /= 2.0;
        while (dominantRatio < 1.0) dominantRatio *= 2.0;
      }

      // Folds from snapped ratio
      const snapped = snapRatio(dominantRatio);
      const targetFolds = snapped * 4.0;
      folds = expSmooth(targetFolds, prev.folds, ALPHA.folds);

      // Consonance → dissonance
      const allFreqs = [pitch.f0, ...pitch.overtones];
      const consonance = computeConsonance(allFreqs);
      const targetDissonance = 1.0 - consonance;
      dissonance = expSmooth(targetDissonance, prev.dissonance, ALPHA.dissonance);

      // Harmonicity
      const targetHarmonicity = computeHarmonicity(pitch.f0, pitch.overtones);
      harmonicity = expSmooth(targetHarmonicity, prev.harmonicity, ALPHA.harmonicity);

      // Color from Circle of Fifths
      const hue = freqToHue(pitch.f0);
      const [tr, tg, tb] = hueToRGB(hue);
      colorR = expSmooth(tr, prev.colorR, ALPHA.colorR);
      colorG = expSmooth(tg, prev.colorG, ALPHA.colorG);
      colorB = expSmooth(tb, prev.colorB, ALPHA.colorB);

      // Cymatic polygon sides from frequency
      const targetCymatic = freqToCymatic(pitch.f0);
      cymatic = expSmooth(targetCymatic, prev.cymatic, ALPHA.cymatic);

      // Solfeggio resonance detection
      const targetSolfeggio = solfeggioPull(pitch.f0);
      solfeggio = expSmooth(targetSolfeggio, prev.solfeggio, ALPHA.solfeggio);
    } else {
      // No pitch: gently decay toward defaults
      folds = expSmooth(prev.folds, prev.folds, 0.01); // hold
      dissonance = expSmooth(prev.dissonance, prev.dissonance, 0.01);
      harmonicity = expSmooth(prev.harmonicity, prev.harmonicity, 0.01);
    }

    // Coherence
    const rawCoherence = (1.0 - (dissonance)) * harmonicity;
    const coherence = expSmooth(rawCoherence, prev.coherence, ALPHA.coherence);

    // --- Active notes for stella octangula (8 vertices = 8 diatonic notes) ---
    const targetNotes = [0, 0, 0, 0, 0, 0, 0, 0];
    if (pitch.f0 > 0 && rms >= NOISE_GATE) {
      const mainNote = freqToNoteIndex(pitch.f0);
      if (mainNote >= 0) targetNotes[mainNote] = Math.min(1, amplitude * 4);
      // Overtones activate additional vertices
      for (const otFreq of pitch.overtones) {
        const otNote = freqToNoteIndex(otFreq);
        if (otNote >= 0 && otNote !== mainNote) {
          targetNotes[otNote] = Math.max(targetNotes[otNote], 0.5);
        }
      }
    }
    const activeNotes = prev.activeNotes.map(
      (p: number, i: number) => expSmooth(targetNotes[i], p, 0.15)
    );

    // --- Write to audioRef (read by WebGL render loop) ---
    audioRef.current.amplitude = amplitude;
    audioRef.current.folds = folds;
    audioRef.current.dissonance = dissonance;
    audioRef.current.harmonicity = harmonicity;
    audioRef.current.impact = impact;
    audioRef.current.coherence = coherence;
    audioRef.current.color = [colorR, colorG, colorB];
    audioRef.current.cymatic = cymatic;
    audioRef.current.solfeggio = solfeggio;
    audioRef.current.activeNotes = activeNotes;

    // --- Store for next frame ---
    prevRef.current = {
      amplitude, dissonance, folds, harmonicity,
      impact, coherence, colorR, colorG, colorB,
      prevEnergy: energy, cymatic, solfeggio, activeNotes,
    };
  }, [audioRef]);

  return { analyze };
}
