import { useRef, useCallback } from 'react';
import type { AudioEngine } from './useAudioEngine';
import type { AudioParams } from './useWebGL';
import type { PitchResult } from './usePitchDetector';
import { analyzeFrame, INITIAL_STATE, type AnalyzerState } from '../math/analyzeFrame';

/**
 * Live mode orchestrator: runs each frame, reads pitch + FFT from AnalyserNode,
 * delegates to shared analyzeFrame(), writes to audioRef.
 */
export function useChordAnalyzer(
  audioRef: React.RefObject<AudioParams>,
) {
  const prevRef = useRef<AnalyzerState>({ ...INITIAL_STATE });

  const analyze = useCallback((engine: AudioEngine, pitch: PitchResult) => {
    const { analyser, timeBuf, freqBuf } = engine;

    // Read live audio data from AnalyserNode
    analyser.getFloatTimeDomainData(timeBuf);
    analyser.getFloatFrequencyData(freqBuf);

    const { params, next } = analyzeFrame(
      timeBuf, freqBuf,
      pitch.f0, pitch.clarity, pitch.overtones,
      prevRef.current,
    );

    // Write to audioRef (read by WebGL render loop)
    Object.assign(audioRef.current, params);
    prevRef.current = next;
  }, [audioRef]);

  return { analyze };
}
