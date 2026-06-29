import { useEffect, useRef, useState, type RefObject } from 'react';
import type { AudioParams } from '../hooks/useWebGL';
import type { DebugInfo, PerfInfo } from '../types/debug';

interface DebugOverlayProps {
  audioRef: RefObject<AudioParams>;
  debugRef?: RefObject<DebugInfo>;
  perfRef?: RefObject<PerfInfo | null>;
}

export function DebugOverlay({ audioRef, debugRef, perfRef }: DebugOverlayProps) {
  const [visible, setVisible] = useState(false);
  const [display, setDisplay] = useState('');
  const rafRef = useRef(0);

  // Keyboard toggle: backtick key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '`') setVisible(v => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!visible) {
      cancelAnimationFrame(rafRef.current);
      return;
    }

    let frameCount = 0;
    const tick = () => {
      frameCount++;
      if (frameCount % 6 === 0) {
        const a = audioRef.current;
        const d = debugRef?.current;
        const p = perfRef?.current;

        let text = '';
        if (p) {
          text += `fps        ${p.fps.toFixed(0)} @ ${p.dpr.toFixed(2)}x dpr\n`;
        }
        text +=
`folds      ${a.folds.toFixed(2)}
dissonance ${a.dissonance.toFixed(2)}
amplitude  ${a.amplitude.toFixed(3)}
harmonicity${a.harmonicity.toFixed(2)}
impact     ${a.impact.toFixed(3)}
coherence  ${a.coherence.toFixed(2)}
cymatic    ${a.cymatic.toFixed(1)} sides
solfeggio  ${a.solfeggio.toFixed(2)}
color      ${a.color[0].toFixed(2)}, ${a.color[1].toFixed(2)}, ${a.color[2].toFixed(2)}`;

        if (d) {
          const ratioStr = d.ratioLabel
            ? `${d.rawRatio.toFixed(4)} -> ${d.snappedRatio.toFixed(4)} (${d.ratioLabel})`
            : `${d.rawRatio.toFixed(4)} -> ${d.snappedRatio.toFixed(4)}`;
          const otStr = d.overtones.length > 0
            ? d.overtones.map(f => f.toFixed(0)).join(', ')
            : '--';

          text += `
---------- raw ----------
pitch      ${d.f0 > 0 ? d.f0.toFixed(1) + ' Hz (' + d.noteName + ')' : '--'}
clarity    ${d.clarity.toFixed(2)}
ratio      ${ratioStr}
overtones  ${otStr}
amp        ${d.rawAmplitude.toFixed(4)} raw  ${d.smoothedAmplitude.toFixed(4)} smooth`;
        }

        setDisplay(text);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [visible, audioRef, debugRef, perfRef]);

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

      {visible && display && (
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
          {display}
        </div>
      )}
    </>
  );
}
