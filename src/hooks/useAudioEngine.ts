import { useRef, useCallback, useState } from 'react';

export interface AudioEngine {
  analyser: AnalyserNode;
  ctx: AudioContext;
  timeBuf: Float32Array<ArrayBuffer>;
  freqBuf: Float32Array<ArrayBuffer>;
}

/**
 * Manages mic input → AudioContext → AnalyserNode.
 * AudioContext is created inside the start callback (iOS Safari requirement).
 */
export function useAudioEngine() {
  const engineRef = useRef<AudioEngine | null>(null);
  const [running, setRunning] = useState(false);

  const start = useCallback(async () => {
    if (engineRef.current) return engineRef.current;

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // AudioContext MUST be created inside user gesture handler for iOS
    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 4096; // ~10.7Hz/bin at 44.1kHz — good bass resolution
    analyser.smoothingTimeConstant = 0.4;
    source.connect(analyser);

    const timeBuf = new Float32Array(analyser.fftSize) as Float32Array<ArrayBuffer>;
    const freqBuf = new Float32Array(analyser.frequencyBinCount) as Float32Array<ArrayBuffer>;

    const engine: AudioEngine = { analyser, ctx, timeBuf, freqBuf };
    engineRef.current = engine;
    setRunning(true);
    return engine;
  }, []);

  return { engineRef, start, running };
}
