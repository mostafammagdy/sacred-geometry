import { useRef, useEffect, useCallback, useState } from 'react';
import { Canvas } from './components/Canvas';
import { StartButton } from './components/StartButton';
import { DebugOverlay } from './components/DebugOverlay';
import { useAudioEngine } from './hooks/useAudioEngine';
import { usePitchDetector } from './hooks/usePitchDetector';
import { useChordAnalyzer } from './hooks/useChordAnalyzer';
import { useOfflineAnalyzer } from './hooks/useOfflineAnalyzer';
import { DEFAULT_AUDIO, type AudioParams } from './hooks/useWebGL';
import { DEFAULT_DEBUG_INFO, DEFAULT_PERF_INFO, type DebugInfo, type PerfInfo } from './types/debug';

type Mode = 'idle' | 'mic' | 'file-loading' | 'file-ready';

function App() {
  const audioRef = useRef<AudioParams>({ ...DEFAULT_AUDIO });
  const debugRef = useRef<DebugInfo>({ ...DEFAULT_DEBUG_INFO });
  const perfRef = useRef<PerfInfo>({ ...DEFAULT_PERF_INFO });
  const [mode, setMode] = useState<Mode>('idle');

  // Live mic mode
  const { engineRef, start: startMic, running: micRunning } = useAudioEngine();
  const { detect } = usePitchDetector();
  const { analyze } = useChordAnalyzer(audioRef, debugRef);

  // File mode
  const {
    loadFile, play, getParams, getPlaybackTime,
    loading, progress, ready, playing,
  } = useOfflineAnalyzer();

  // --- Mic start handler ---
  const handleMic = useCallback(async () => {
    setMode('mic');
    await startMic();
  }, [startMic]);

  // --- File upload handler ---
  const handleFile = useCallback(async (file: File) => {
    setMode('file-loading');
    await loadFile(file);
    setMode('file-ready');
  }, [loadFile]);

  // --- Start file playback once analysis is ready ---
  useEffect(() => {
    if (mode === 'file-ready' && ready && !playing) {
      play();
    }
  }, [mode, ready, playing, play]);

  // --- Live mic analysis loop ---
  useEffect(() => {
    if (mode !== 'mic' || !micRunning) return;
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
  }, [mode, micRunning, engineRef, detect, analyze]);

  // --- File playback loop: read from pre-computed timeline ---
  useEffect(() => {
    if (mode !== 'file-ready' || !playing) return;
    let rafId = 0;
    const tick = () => {
      const t = getPlaybackTime();
      const params = getParams(t);
      Object.assign(audioRef.current, params);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [mode, playing, getParams, getPlaybackTime]);

  const showStart = mode === 'idle' || mode === 'file-loading';

  return (
    <>
      <Canvas audioRef={audioRef} perfRef={perfRef} />
      {showStart && (
        <StartButton
          onMic={handleMic}
          onFile={handleFile}
          loading={loading}
          progress={progress}
        />
      )}
      <DebugOverlay audioRef={audioRef} debugRef={debugRef} perfRef={perfRef} />
    </>
  );
}

export default App;
