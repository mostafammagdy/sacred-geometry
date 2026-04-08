/**
 * Pure frame analysis function — shared by live (useChordAnalyzer) and offline (useOfflineAnalyzer).
 * No React hooks, no Web Audio — just math.
 */
import type { AudioParams } from '../hooks/useWebGL';
import { expSmooth, computeRMS, computeHarmonicity } from './fastMath';
import { computeConsonance } from './consonance';
import { snapRatio, freqToHue, hueToRGB, freqToCymatic, solfeggioPull, freqToNoteIndex } from './musicTheory';

export interface AnalyzerState {
  amplitude: number;
  dissonance: number;
  folds: number;
  harmonicity: number;
  impact: number;
  coherence: number;
  colorR: number;
  colorG: number;
  colorB: number;
  prevEnergy: number;
  cymatic: number;
  solfeggio: number;
  activeNotes: number[];
}

export const INITIAL_STATE: AnalyzerState = {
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
};

const NOISE_GATE = 0.008;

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
 * Analyze a single frame of audio and return updated AudioParams + next state.
 *
 * @param timeBuf - Time-domain samples (for RMS)
 * @param freqBuf - Frequency-domain magnitudes in dB (for spectral energy + overtone picking)
 * @param f0 - Detected fundamental frequency (0 if none)
 * @param clarity - Pitch detection confidence (0-1)
 * @param overtones - Detected overtone frequencies
 * @param prev - Previous analyzer state (for smoothing)
 */
export function analyzeFrame(
  timeBuf: Float32Array,
  freqBuf: Float32Array,
  f0: number,
  _clarity: number,
  overtones: number[],
  prev: AnalyzerState,
): { params: AudioParams; next: AnalyzerState } {
  // --- Amplitude ---
  const rms = computeRMS(timeBuf);
  const gatedRMS = rms < NOISE_GATE ? prev.amplitude * 0.95 : rms;
  const amplitude = expSmooth(gatedRMS, prev.amplitude, ALPHA.amplitude);

  // --- Spectral flux / impact ---
  let energy = 0;
  for (let i = 0; i < freqBuf.length; i++) {
    const linear = Math.pow(10, freqBuf[i] / 20);
    energy += linear * linear;
  }
  const rawImpact = Math.max(0, energy - prev.prevEnergy);
  const normalizedImpact = Math.min(1.0, rawImpact / (prev.prevEnergy + 0.001));
  const impact = expSmooth(normalizedImpact, prev.impact, ALPHA.impact);

  // --- Pitch-derived params ---
  let folds = prev.folds;
  let dissonance = prev.dissonance;
  let harmonicity = prev.harmonicity;
  let colorR = prev.colorR;
  let colorG = prev.colorG;
  let colorB = prev.colorB;
  let cymatic = prev.cymatic;
  let solfeggio = prev.solfeggio;

  if (f0 > 0 && rms >= NOISE_GATE) {
    let dominantRatio = 1.5;
    if (overtones.length > 0) {
      dominantRatio = overtones[0] / f0;
      while (dominantRatio > 2.0) dominantRatio /= 2.0;
      while (dominantRatio < 1.0) dominantRatio *= 2.0;
    }

    const snapped = snapRatio(dominantRatio);
    folds = expSmooth(snapped * 4.0, prev.folds, ALPHA.folds);

    const allFreqs = [f0, ...overtones];
    const consonance = computeConsonance(allFreqs);
    dissonance = expSmooth(1.0 - consonance, prev.dissonance, ALPHA.dissonance);

    harmonicity = expSmooth(computeHarmonicity(f0, overtones), prev.harmonicity, ALPHA.harmonicity);

    const hue = freqToHue(f0);
    const [tr, tg, tb] = hueToRGB(hue);
    colorR = expSmooth(tr, prev.colorR, ALPHA.colorR);
    colorG = expSmooth(tg, prev.colorG, ALPHA.colorG);
    colorB = expSmooth(tb, prev.colorB, ALPHA.colorB);

    cymatic = expSmooth(freqToCymatic(f0), prev.cymatic, ALPHA.cymatic);
    solfeggio = expSmooth(solfeggioPull(f0), prev.solfeggio, ALPHA.solfeggio);
  } else {
    folds = expSmooth(prev.folds, prev.folds, 0.01);
    dissonance = expSmooth(prev.dissonance, prev.dissonance, 0.01);
    harmonicity = expSmooth(prev.harmonicity, prev.harmonicity, 0.01);
  }

  const coherence = expSmooth((1.0 - dissonance) * harmonicity, prev.coherence, ALPHA.coherence);

  // --- Active notes ---
  const targetNotes = [0, 0, 0, 0, 0, 0, 0, 0];
  if (f0 > 0 && rms >= NOISE_GATE) {
    const mainNote = freqToNoteIndex(f0);
    if (mainNote >= 0) targetNotes[mainNote] = Math.min(1, amplitude * 4);
    for (const otFreq of overtones) {
      const otNote = freqToNoteIndex(otFreq);
      if (otNote >= 0 && otNote !== mainNote) {
        targetNotes[otNote] = Math.max(targetNotes[otNote], 0.5);
      }
    }
  }
  const activeNotes = prev.activeNotes.map((p, i) => expSmooth(targetNotes[i], p, 0.15));

  const params: AudioParams = {
    amplitude, folds, dissonance, harmonicity, impact, coherence,
    color: [colorR, colorG, colorB],
    cymatic, solfeggio, activeNotes,
  };

  const next: AnalyzerState = {
    amplitude, dissonance, folds, harmonicity, impact, coherence,
    colorR, colorG, colorB, prevEnergy: energy, cymatic, solfeggio, activeNotes,
  };

  return { params, next };
}
