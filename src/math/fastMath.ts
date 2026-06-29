/** Exponential smoothing: val = target * alpha + prev * (1 - alpha) */
export function expSmooth(target: number, prev: number, alpha: number): number {
  return target * alpha + prev * (1.0 - alpha);
}

/**
 * Adjust a per-frame smoothing alpha for actual frame duration.
 * Alphas are tuned for 60fps (baseDt = 1/60). On faster/slower displays,
 * this scales the alpha so perceived smoothing speed stays constant.
 */
const BASE_DT = 1 / 60;
export function dtAlpha(alpha: number, dt: number): number {
  return 1 - Math.pow(1 - alpha, dt / BASE_DT);
}

/**
 * Parabolic interpolation for sub-bin frequency accuracy.
 * Given FFT magnitudes at bins i-1, i, i+1 and sample rate / fft size,
 * returns the interpolated frequency in Hz.
 */
export function parabolicInterp(
  dBPrev: number,
  dBPeak: number,
  dBNext: number,
  binIndex: number,
  sampleRate: number,
  fftSize: number
): number {
  const denom = dBPrev - 2.0 * dBPeak + dBNext;
  const offset = denom !== 0 ? (dBPrev - dBNext) / (2.0 * denom) : 0;
  return (binIndex + offset) * sampleRate / fftSize;
}

/** Compute RMS amplitude from a float32 time-domain buffer */
export function computeRMS(buf: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / buf.length);
}

/**
 * Compute harmonicity: how closely the detected frequencies align with
 * a pure harmonic series (f0, 2f0, 3f0...).
 * Returns 0 (no alignment) to 1 (perfect harmonic series).
 */
export function computeHarmonicity(f0: number, overtones: number[]): number {
  if (overtones.length === 0 || f0 <= 0) return 0;
  let score = 0;
  for (const f of overtones) {
    const ratio = f / f0;
    const nearestHarmonic = Math.round(ratio);
    if (nearestHarmonic < 1) continue;
    const deviation = Math.abs(ratio - nearestHarmonic) / nearestHarmonic;
    score += Math.max(0, 1.0 - deviation / 0.05); // within 5% counts
  }
  return Math.min(1.0, score / overtones.length);
}
