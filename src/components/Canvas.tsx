import { useRef, type RefObject } from 'react';
import { useWebGL, DEFAULT_AUDIO, type AudioParams } from '../hooks/useWebGL';
import type { PerfInfo } from '../types/debug';

interface CanvasProps {
  audioRef?: RefObject<AudioParams>;
  perfRef?: RefObject<PerfInfo | null>;
}

export function Canvas({ audioRef: externalAudioRef, perfRef }: CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const internalAudioRef = useRef<AudioParams>({ ...DEFAULT_AUDIO });
  const audioRef = externalAudioRef ?? internalAudioRef;

  useWebGL(canvasRef, audioRef, perfRef);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        display: 'block',
      }}
    />
  );
}
