import { useRef, useCallback } from 'react';
import type { AudioEngine } from './useAudioEngine';
import type { AudioParams } from './useWebGL';
import type { PitchResult } from './usePitchDetector';
import type { DebugInfo } from '../types/debug';
import { analyzeFrame, INITIAL_STATE, type AnalyzerState } from '../math/analyzeFrame';
import { freqToNoteName, ratioToLabel, snapRatio } from '../math/musicTheory';

/**
 * Live mode orchestrator: runs each frame, reads pitch + FFT from AnalyserNode,
 * delegates to shared analyzeFrame(), writes to audioRef and debugRef.
 */
export function useChordAnalyzer(
  audioRef: React.RefObject<AudioParams>,
  debugRef?: React.RefObject<DebugInfo>,
) {
  const prevRef = useRef<AnalyzerState>({ ...INITIAL_STATE });
  const lastTimeRef = useRef(0);

  const analyze = useCallback((engine: AudioEngine, pitch: PitchResult) => {
    const { analyser, timeBuf, freqBuf } = engine;

    // Compute actual dt for framerate-independent smoothing
    const now = performance.now() / 1000;
    const dt = lastTimeRef.current > 0 ? now - lastTimeRef.current : 1 / 60;
    lastTimeRef.current = now;

    // Read live audio data from AnalyserNode
    analyser.getFloatTimeDomainData(timeBuf);
    analyser.getFloatFrequencyData(freqBuf);

    const { params, next, debug } = analyzeFrame(
      timeBuf, freqBuf,
      pitch.f0, pitch.clarity, pitch.overtones,
      prevRef.current,
      dt,
    );

    // Write to audioRef (read by WebGL render loop)
    Object.assign(audioRef.current, params);
    prevRef.current = next;

    // Populate debug ref if provided
    if (debugRef?.current) {
      const snapped = snapRatio(debug.rawRatio);
      debugRef.current.f0 = pitch.f0;
      debugRef.current.clarity = pitch.clarity;
      debugRef.current.noteName = freqToNoteName(pitch.f0);
      debugRef.current.rawRatio = debug.rawRatio;
      debugRef.current.snappedRatio = snapped;
      debugRef.current.ratioLabel = ratioToLabel(snapped);
      debugRef.current.overtones = pitch.overtones;
      debugRef.current.rawAmplitude = debug.rawRMS;
      debugRef.current.smoothedAmplitude = params.amplitude;
    }
  }, [audioRef, debugRef]);

  return { analyze };
}
