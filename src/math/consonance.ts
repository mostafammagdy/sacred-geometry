/**
 * Plomp-Levelt consonance scoring + small-integer-ratio weighting.
 * Returns a consonance value 0 (dissonant) to 1 (consonant).
 */

// Sacred small-integer ratios and their consonance weights
const RATIO_CONSONANCE: Array<{ ratio: number; score: number }> = [
  { ratio: 1.0,    score: 1.00 }, // unison
  { ratio: 2.0,    score: 0.95 }, // octave
  { ratio: 1.5,    score: 0.92 }, // perfect 5th (3:2)
  { ratio: 1.333,  score: 0.88 }, // perfect 4th (4:3)
  { ratio: 1.25,   score: 0.82 }, // major 3rd (5:4)
  { ratio: 1.2,    score: 0.78 }, // minor 3rd (6:5)
  { ratio: 1.667,  score: 0.75 }, // major 6th (5:3)
  { ratio: 1.6,    score: 0.70 }, // minor 6th (8:5)
  { ratio: 1.125,  score: 0.55 }, // major 2nd (9:8)
  { ratio: 1.066,  score: 0.30 }, // minor 2nd (16:15)
  { ratio: 1.414,  score: 0.20 }, // tritone (~45:32)
];

function plompLevelt(freqDiff: number, centerFreq: number): number {
  // Critical bandwidth approximation (Bark scale simplified)
  const critBW = 1.72 * Math.pow(centerFreq, 0.65);
  const t = 4.0 * Math.abs(freqDiff) / (0.5 * critBW);
  return t * Math.exp(1.0 - t); // peaks at t=1 (most dissonant)
}

/** Score consonance from a ratio (f_high / f_low, normalized to 1..2) */
export function ratioConsonance(rawRatio: number): number {
  // Normalize ratio to range [1, 2] (within one octave)
  let ratio = rawRatio;
  while (ratio > 2.0) ratio /= 2.0;
  while (ratio < 1.0) ratio *= 2.0;

  // Check for small-integer ratio match (within 2%)
  for (const entry of RATIO_CONSONANCE) {
    if (Math.abs(ratio - entry.ratio) / entry.ratio < 0.025) {
      return entry.score;
    }
  }

  // Fallback: Plomp-Levelt approximation
  const f0 = 220; // reference pitch for critical bandwidth calc
  const freqDiff = (ratio - 1.0) * f0;
  const dissonance = plompLevelt(freqDiff, f0);
  return Math.max(0, 1.0 - dissonance);
}

/**
 * Compute overall consonance from an array of detected frequencies.
 * Returns 0 (dissonant) to 1 (consonant).
 */
export function computeConsonance(frequencies: number[]): number {
  if (frequencies.length < 2) return 0.5; // neutral — not enough info
  const sorted = [...frequencies].sort((a, b) => a - b);
  let total = 0;
  let count = 0;
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      total += ratioConsonance(sorted[j] / sorted[i]);
      count++;
    }
  }
  return count > 0 ? total / count : 0.5;
}
