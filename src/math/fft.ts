/**
 * Minimal radix-2 FFT for offline audio analysis.
 * Returns magnitude spectrum in dB matching AnalyserNode output format.
 */

/** In-place radix-2 Cooley-Tukey FFT */
function fftInPlace(real: Float64Array, imag: Float64Array): void {
  const n = real.length;
  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) { j ^= bit; bit >>= 1; }
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }
  // FFT butterfly
  for (let len = 2; len <= n; len *= 2) {
    const halfLen = len / 2;
    const angle = -2 * Math.PI / len;
    const wR = Math.cos(angle), wI = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let curR = 1, curI = 0;
      for (let j = 0; j < halfLen; j++) {
        const a = i + j, b = a + halfLen;
        const tR = curR * real[b] - curI * imag[b];
        const tI = curR * imag[b] + curI * real[b];
        real[b] = real[a] - tR;
        imag[b] = imag[a] - tI;
        real[a] += tR;
        imag[a] += tI;
        const nextR = curR * wR - curI * wI;
        curI = curR * wI + curI * wR;
        curR = nextR;
      }
    }
  }
}

/**
 * Compute magnitude spectrum in dB from time-domain samples.
 * Returns Float32Array of length N/2 (matching AnalyserNode.frequencyBinCount).
 * Output is in dB, clamped to [-100, 0] range.
 */
export function magnitudeSpectrum(timeDomain: Float32Array): Float32Array {
  const n = timeDomain.length;
  const real = new Float64Array(n);
  const imag = new Float64Array(n);

  // Apply Hann window + copy
  for (let i = 0; i < n; i++) {
    const w = 0.5 * (1 - Math.cos(2 * Math.PI * i / (n - 1)));
    real[i] = timeDomain[i] * w;
  }

  fftInPlace(real, imag);

  // Convert to dB magnitudes (first half only)
  const bins = n / 2;
  const out = new Float32Array(bins);
  for (let i = 0; i < bins; i++) {
    const mag = Math.sqrt(real[i] * real[i] + imag[i] * imag[i]) / n;
    out[i] = Math.max(-100, 20 * Math.log10(mag + 1e-20));
  }
  return out;
}
