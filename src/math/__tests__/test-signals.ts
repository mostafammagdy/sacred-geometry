const TAU = 2 * Math.PI;

export function generateSine(
  freq: number,
  sampleRate: number,
  numSamples: number,
  amplitude = 1.0,
): Float32Array {
  const buf = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    buf[i] = amplitude * Math.sin(TAU * freq * i / sampleRate);
  }
  return buf;
}

export function generateMultiSine(
  freqs: number[],
  sampleRate: number,
  numSamples: number,
): Float32Array {
  const buf = new Float32Array(numSamples);
  const scale = 1 / freqs.length;
  for (let i = 0; i < numSamples; i++) {
    let sum = 0;
    for (const f of freqs) {
      sum += Math.sin(TAU * f * i / sampleRate);
    }
    buf[i] = sum * scale;
  }
  return buf;
}

export function generateHarmonicSeries(
  f0: number,
  numHarmonics: number,
  sampleRate: number,
  numSamples: number,
): Float32Array {
  const buf = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    let sum = 0;
    for (let h = 1; h <= numHarmonics; h++) {
      sum += (1 / h) * Math.sin(TAU * f0 * h * i / sampleRate);
    }
    buf[i] = sum;
  }
  return buf;
}

export const SR = 44100;
export const N = 4096;
export const BIN_HZ = SR / N; // ~10.77 Hz per bin
