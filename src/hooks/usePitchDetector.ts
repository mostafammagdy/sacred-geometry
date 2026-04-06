import { useRef } from 'react';
import { PitchDetector } from 'pitchy';
import { parabolicInterp } from '../math/fastMath';
import type { AudioEngine } from './useAudioEngine';

export interface PitchResult {
  /** Fundamental frequency in Hz (0 if no confident pitch) */
  f0: number;
  /** Clarity/confidence 0-1 */
  clarity: number;
  /** Top overtone frequencies detected from FFT */
  overtones: number[];
}

const MIN_CLARITY = 0.65;
const OVERTONE_SCAN_MIN_HZ = 200;
const OVERTONE_SCAN_MAX_HZ = 4000;
const MAX_OVERTONES = 3;

/**
 * Wraps pitchy for fundamental detection + FFT peak picking for overtones.
 * Clarity gating: if clarity < 0.65, holds last confident pitch.
 */
export function usePitchDetector() {
  const detectorRef = useRef<PitchDetector<Float32Array> | null>(null);
  const lastGoodRef = useRef<PitchResult>({ f0: 0, clarity: 0, overtones: [] });

  function detect(engine: AudioEngine): PitchResult {
    const { analyser, ctx, timeBuf, freqBuf } = engine;
    const sampleRate = ctx.sampleRate;

    // Lazy-init the pitchy detector
    if (!detectorRef.current) {
      detectorRef.current = PitchDetector.forFloat32Array(analyser.fftSize);
      detectorRef.current.minVolumeDecibels = -30;
    }

    // Get time-domain data for pitchy
    analyser.getFloatTimeDomainData(timeBuf);
    const [freq, clarity] = detectorRef.current.findPitch(timeBuf, sampleRate);

    // Clarity gate: reject low-confidence detections
    if (clarity < MIN_CLARITY || freq <= 0) {
      return lastGoodRef.current;
    }

    // Get frequency-domain data for overtone peak picking
    analyser.getFloatFrequencyData(freqBuf);

    // Find the fundamental's magnitude for relative thresholding
    const f0Bin = Math.round(freq * analyser.fftSize / sampleRate);
    const f0Mag = f0Bin < freqBuf.length ? freqBuf[f0Bin] : -100;
    const overtoneThresdB = f0Mag - 30; // -30dB relative to fundamental

    // Scan for overtone peaks
    const minBin = Math.ceil(OVERTONE_SCAN_MIN_HZ * analyser.fftSize / sampleRate);
    const maxBin = Math.floor(OVERTONE_SCAN_MAX_HZ * analyser.fftSize / sampleRate);
    const overtones: number[] = [];

    for (let i = Math.max(minBin, 2); i < Math.min(maxBin, freqBuf.length - 1); i++) {
      // Local maximum?
      if (freqBuf[i] > freqBuf[i - 1] && freqBuf[i] > freqBuf[i + 1]) {
        // Above relative threshold?
        if (freqBuf[i] > overtoneThresdB) {
          // Skip if too close to fundamental (within 5%)
          const peakFreq = parabolicInterp(
            freqBuf[i - 1], freqBuf[i], freqBuf[i + 1],
            i, sampleRate, analyser.fftSize
          );
          if (Math.abs(peakFreq - freq) / freq > 0.05) {
            overtones.push(peakFreq);
          }
        }
      }
    }

    // Sort by magnitude (strongest first), keep top N
    // We already have them in frequency order; just cap the count
    const topOvertones = overtones.slice(0, MAX_OVERTONES);

    const result: PitchResult = { f0: freq, clarity, overtones: topOvertones };
    lastGoodRef.current = result;
    return result;
  }

  return { detect };
}
