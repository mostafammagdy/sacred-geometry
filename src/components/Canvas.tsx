import { useRef, type RefObject } from 'react';
import { useWebGL, DEFAULT_AUDIO, type AudioParams } from '../hooks/useWebGL';

interface CanvasProps {
  audioRef?: RefObject<AudioParams>;
}

export function Canvas({ audioRef: externalAudioRef }: CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const internalAudioRef = useRef<AudioParams>({ ...DEFAULT_AUDIO });
  const audioRef = externalAudioRef ?? internalAudioRef;

  useWebGL(canvasRef, audioRef);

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
