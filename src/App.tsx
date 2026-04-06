import { useRef, useEffect, useCallback } from 'react';
import { Canvas } from './components/Canvas';
import { StartButton } from './components/StartButton';
import { DebugOverlay } from './components/DebugOverlay';
import { useAudioEngine } from './hooks/useAudioEngine';
import { usePitchDetector } from './hooks/usePitchDetector';
import { useChordAnalyzer } from './hooks/useChordAnalyzer';
import { DEFAULT_AUDIO, type AudioParams } from './hooks/useWebGL';

function App() {
  const audioRef = useRef<AudioParams>({ ...DEFAULT_AUDIO });
  const { engineRef, start, running } = useAudioEngine();
  const { detect } = usePitchDetector();
  const { analyze } = useChordAnalyzer(audioRef);

  const handleStart = useCallback(async () => {
    await start();
  }, [start]);

  // Audio analysis loop — runs every frame once mic is active
  useEffect(() => {
    if (!running) return;
    let rafId = 0;

    const tick = () => {
      const engine = engineRef.current;
      if (engine) {
        const pitch = detect(engine);
        analyze(engine, pitch);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [running, engineRef, detect, analyze]);

  return (
    <>
      <Canvas audioRef={audioRef} />
      {!running && <StartButton onClick={handleStart} />}
      <DebugOverlay audioRef={audioRef} />
    </>
  );
}

export default App;
