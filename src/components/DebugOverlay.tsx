import { useEffect, useRef, useState, type RefObject } from 'react';
import type { AudioParams } from '../hooks/useWebGL';

interface DebugOverlayProps {
  audioRef: RefObject<AudioParams>;
}

interface DebugState {
  folds: string;
  dissonance: string;
  amplitude: string;
  harmonicity: string;
  impact: string;
  coherence: string;
  cymatic: string;
  solfeggio: string;
  color: string;
}

export function DebugOverlay({ audioRef }: DebugOverlayProps) {
  const [visible, setVisible] = useState(false);
  const [state, setState] = useState<DebugState | null>(null);
  const rafRef = useRef(0);

  useEffect(() => {
    if (!visible) {
      cancelAnimationFrame(rafRef.current);
      return;
    }

    let frameCount = 0;
    const tick = () => {
      frameCount++;
      // Update display at ~10fps to avoid React re-render overhead
      if (frameCount % 6 === 0) {
        const a = audioRef.current;
        setState({
          folds: a.folds.toFixed(2),
          dissonance: a.dissonance.toFixed(2),
          amplitude: a.amplitude.toFixed(3),
          harmonicity: a.harmonicity.toFixed(2),
          impact: a.impact.toFixed(3),
          coherence: a.coherence.toFixed(2),
          cymatic: a.cymatic.toFixed(1),
          solfeggio: a.solfeggio.toFixed(2),
          color: `${a.color[0].toFixed(2)}, ${a.color[1].toFixed(2)}, ${a.color[2].toFixed(2)}`,
        });
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [visible, audioRef]);

  return (
    <>
      <button
        onClick={() => setVisible(v => !v)}
        style={{
          position: 'fixed',
          top: 12,
          right: 12,
          zIndex: 20,
          padding: '6px 12px',
          fontSize: '12px',
          fontFamily: 'ui-monospace, monospace',
          color: 'rgba(255,255,255,0.5)',
          background: 'rgba(0,0,0,0.3)',
          border: '1px solid rgba(255,255,255,0.15)',
          borderRadius: '6px',
          cursor: 'pointer',
        }}
      >
        {visible ? 'Hide' : 'Debug'}
      </button>

      {visible && state && (
        <div
          style={{
            position: 'fixed',
            top: 44,
            right: 12,
            zIndex: 20,
            padding: '12px 16px',
            fontFamily: 'ui-monospace, monospace',
            fontSize: '11px',
            lineHeight: '1.7',
            color: 'rgba(255,255,255,0.75)',
            background: 'rgba(0,0,0,0.5)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '8px',
            backdropFilter: 'blur(8px)',
            pointerEvents: 'none',
            whiteSpace: 'pre',
          }}
        >
{`folds      ${state.folds}
dissonance ${state.dissonance}
amplitude  ${state.amplitude}
harmonicity${state.harmonicity}
impact     ${state.impact}
coherence  ${state.coherence}
cymatic    ${state.cymatic} sides
solfeggio  ${state.solfeggio}
color      ${state.color}`}
        </div>
      )}
    </>
  );
}
