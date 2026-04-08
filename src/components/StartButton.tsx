import { useRef } from 'react';

interface StartButtonProps {
  onMic: () => void;
  onFile: (file: File) => void;
  loading?: boolean;
  progress?: number;
}

const btnStyle: React.CSSProperties = {
  display: 'block',
  width: '220px',
  padding: '14px 0',
  fontSize: '15px',
  fontFamily: 'system-ui, sans-serif',
  fontWeight: 500,
  letterSpacing: '0.4px',
  color: '#fff',
  background: 'rgba(255, 255, 255, 0.08)',
  border: '1px solid rgba(255, 255, 255, 0.2)',
  borderRadius: '10px',
  cursor: 'pointer',
  backdropFilter: 'blur(12px)',
  transition: 'all 0.3s ease',
  textAlign: 'center' as const,
};

function hoverOn(e: React.MouseEvent<HTMLButtonElement>) {
  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.15)';
  e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.4)';
}
function hoverOff(e: React.MouseEvent<HTMLButtonElement>) {
  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
  e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.2)';
}

export function StartButton({ onMic, onFile, loading, progress }: StartButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  if (loading) {
    const pct = Math.round((progress ?? 0) * 100);
    return (
      <div style={{
        position: 'fixed', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)', zIndex: 10,
        textAlign: 'center', fontFamily: 'system-ui, sans-serif',
        color: 'rgba(255,255,255,0.7)', fontSize: '15px',
      }}>
        <div style={{ marginBottom: '12px' }}>Analyzing audio...</div>
        <div style={{
          width: '200px', height: '3px', borderRadius: '2px',
          background: 'rgba(255,255,255,0.1)', overflow: 'hidden',
        }}>
          <div style={{
            width: `${pct}%`, height: '100%',
            background: 'rgba(255,255,255,0.5)',
            transition: 'width 0.2s ease',
          }} />
        </div>
        <div style={{ marginTop: '8px', fontSize: '13px', opacity: 0.5 }}>{pct}%</div>
      </div>
    );
  }

  return (
    <div style={{
      position: 'fixed', top: '50%', left: '50%',
      transform: 'translate(-50%, -50%)', zIndex: 10,
      display: 'flex', flexDirection: 'column', gap: '12px',
      alignItems: 'center',
    }}>
      <button style={btnStyle} onClick={onMic}
        onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
        Use Microphone
      </button>
      <button style={btnStyle} onClick={() => inputRef.current?.click()}
        onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
        Upload Audio File
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="audio/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
        }}
      />
    </div>
  );
}
