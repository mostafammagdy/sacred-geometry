import { useRef, useState, useCallback } from 'react';
import { PitchDetector } from 'pitchy';
import { magnitudeSpectrum } from '../math/fft';
import { parabolicInterp } from '../math/fastMath';
import { analyzeFrame, INITIAL_STATE, type AnalyzerState } from '../math/analyzeFrame';
import { DEFAULT_AUDIO, type AudioParams } from './useWebGL';

const FRAME_RATE = 60;
const FFT_SIZE = 4096;
const LOOKAHEAD = 0.100; // 100ms — geometry anticipates audio attacks
const MIN_CLARITY = 0.65;
const OVERTONE_SCAN_MIN_HZ = 200;
const OVERTONE_SCAN_MAX_HZ = 4000;
const MAX_OVERTONES = 3;

// Number of scalar tracks + 8 activeNotes = 17 floats per frame
const TRACKS = 17;
// Offsets into the flat array for each param
const OFF = {
  amplitude: 0, folds: 1, dissonance: 2, harmonicity: 3,
  impact: 4, coherence: 5, colorR: 6, colorG: 7, colorB: 8,
  cymatic: 9, solfeggio: 10,
  // activeNotes[0..7] at offsets 11..18
  notes: 11,
} as const;

/**
 * Parallel Float32Array timeline — one contiguous allocation.
 * Layout: [frame0_amp, frame0_folds, ..., frame0_note7, frame1_amp, ...]
 * Total bytes for 3-min song: 10800 frames × 17 floats × 4 bytes = ~734KB
 */
interface Timeline {
  data: Float32Array;
  totalFrames: number;
}

function writeFrame(tl: Timeline, frame: number, p: AudioParams): void {
  const base = frame * TRACKS;
  tl.data[base + OFF.amplitude]   = p.amplitude;
  tl.data[base + OFF.folds]       = p.folds;
  tl.data[base + OFF.dissonance]  = p.dissonance;
  tl.data[base + OFF.harmonicity] = p.harmonicity;
  tl.data[base + OFF.impact]      = p.impact;
  tl.data[base + OFF.coherence]   = p.coherence;
  tl.data[base + OFF.colorR]      = p.color[0];
  tl.data[base + OFF.colorG]      = p.color[1];
  tl.data[base + OFF.colorB]      = p.color[2];
  tl.data[base + OFF.cymatic]     = p.cymatic;
  tl.data[base + OFF.solfeggio]   = p.solfeggio;
  for (let i = 0; i < 8; i++) {
    tl.data[base + OFF.notes + i] = p.activeNotes[i];
  }
}

// Reusable output object — single allocation, mutated each frame during playback
const _readBuf: AudioParams = {
  amplitude: 0, folds: 6, dissonance: 0.3, harmonicity: 0.7,
  impact: 0, coherence: 0.5, color: [0.4, 0.2, 0.7],
  cymatic: 5, solfeggio: 0, activeNotes: [0, 0, 0, 0, 0, 0, 0, 0],
};

function readFrame(tl: Timeline, frame: number): AudioParams {
  const base = frame * TRACKS;
  _readBuf.amplitude   = tl.data[base + OFF.amplitude];
  _readBuf.folds       = tl.data[base + OFF.folds];
  _readBuf.dissonance  = tl.data[base + OFF.dissonance];
  _readBuf.harmonicity = tl.data[base + OFF.harmonicity];
  _readBuf.impact      = tl.data[base + OFF.impact];
  _readBuf.coherence   = tl.data[base + OFF.coherence];
  _readBuf.color[0]    = tl.data[base + OFF.colorR];
  _readBuf.color[1]    = tl.data[base + OFF.colorG];
  _readBuf.color[2]    = tl.data[base + OFF.colorB];
  _readBuf.cymatic     = tl.data[base + OFF.cymatic];
  _readBuf.solfeggio   = tl.data[base + OFF.solfeggio];
  for (let i = 0; i < 8; i++) {
    _readBuf.activeNotes[i] = tl.data[base + OFF.notes + i];
  }
  return _readBuf;
}

/**
 * Offline audio file analyzer.
 * Decodes file → runs pitch/chord analysis at 60fps → stores in Float32Array timeline.
 * Playback reads from timeline with 100ms lookahead for zero-latency sync.
 */
export function useOfflineAnalyzer() {
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);

  const timelineRef = useRef<Timeline>({ data: new Float32Array(0), totalFrames: 0 });
  const bufferRef = useRef<AudioBuffer | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const startTimeRef = useRef(0);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);

  function pickOvertones(
    freqBuf: Float32Array, f0: number, sampleRate: number,
  ): number[] {
    const f0Bin = Math.round(f0 * FFT_SIZE / sampleRate);
    const f0Mag = f0Bin < freqBuf.length ? freqBuf[f0Bin] : -100;
    const threshDB = f0Mag - 30;

    const minBin = Math.ceil(OVERTONE_SCAN_MIN_HZ * FFT_SIZE / sampleRate);
    const maxBin = Math.floor(OVERTONE_SCAN_MAX_HZ * FFT_SIZE / sampleRate);
    const overtones: number[] = [];

    for (let i = Math.max(minBin, 2); i < Math.min(maxBin, freqBuf.length - 1); i++) {
      if (freqBuf[i] > freqBuf[i - 1] && freqBuf[i] > freqBuf[i + 1] && freqBuf[i] > threshDB) {
        const peakFreq = parabolicInterp(
          freqBuf[i - 1], freqBuf[i], freqBuf[i + 1],
          i, sampleRate, FFT_SIZE,
        );
        if (Math.abs(peakFreq - f0) / f0 > 0.05) {
          overtones.push(peakFreq);
        }
      }
    }
    return overtones.slice(0, MAX_OVERTONES);
  }

  const loadFile = useCallback(async (file: File) => {
    setLoading(true);
    setProgress(0);
    setReady(false);
    setPlaying(false);

    const arrayBuffer = await file.arrayBuffer();
    const audioCtx = new AudioContext();
    const buffer = await audioCtx.decodeAudioData(arrayBuffer);
    bufferRef.current = buffer;
    ctxRef.current = audioCtx;
    setDuration(buffer.duration);

    const sampleRate = buffer.sampleRate;
    const channelData = buffer.getChannelData(0);
    const totalFrames = Math.ceil(buffer.duration * FRAME_RATE);

    // Single contiguous Float32Array — zero GC pressure during playback
    const tl: Timeline = {
      data: new Float32Array(totalFrames * TRACKS),
      totalFrames,
    };

    const detector = PitchDetector.forFloat32Array(FFT_SIZE);
    (detector as unknown as { minVolumeDecibels: number }).minVolumeDecibels = -30;

    const chunk = new Float32Array(FFT_SIZE);
    let prev: AnalyzerState = { ...INITIAL_STATE };
    let lastGoodF0 = 0;
    let lastGoodClarity = 0;
    let lastGoodOvertones: number[] = [];

    for (let frame = 0; frame < totalFrames; frame++) {
      const centerSample = Math.floor((frame / FRAME_RATE) * sampleRate);
      const start = centerSample - Math.floor(FFT_SIZE / 2);

      chunk.fill(0);
      for (let i = 0; i < FFT_SIZE; i++) {
        const srcIdx = start + i;
        if (srcIdx >= 0 && srcIdx < channelData.length) {
          chunk[i] = channelData[srcIdx];
        }
      }

      const [freq, clarity] = detector.findPitch(chunk, sampleRate);

      // One FFT per frame — reused for both overtone picking and analyzeFrame
      const freqBuf = magnitudeSpectrum(chunk);

      let f0: number, clar: number, overtones: number[];
      if (clarity >= MIN_CLARITY && freq > 0) {
        f0 = freq;
        clar = clarity;
        overtones = pickOvertones(freqBuf, f0, sampleRate);
        lastGoodF0 = f0;
        lastGoodClarity = clar;
        lastGoodOvertones = overtones;
      } else {
        f0 = lastGoodF0;
        clar = lastGoodClarity;
        overtones = lastGoodOvertones;
      }

      const { params, next } = analyzeFrame(chunk, freqBuf, f0, clar, overtones, prev);  // debug not needed offline

      writeFrame(tl, frame, params);
      prev = next;

      if (frame % 500 === 0) {
        setProgress(frame / totalFrames);
        await new Promise(r => setTimeout(r, 0));
      }
    }

    timelineRef.current = tl;
    setProgress(1);
    setLoading(false);
    setReady(true);
  }, []);

  const play = useCallback(() => {
    const buffer = bufferRef.current;
    const ctx = ctxRef.current;
    if (!buffer || !ctx) return;

    if (ctx.state === 'suspended') ctx.resume();

    if (sourceRef.current) {
      try { sourceRef.current.stop(); } catch { /* already stopped */ }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start();
    sourceRef.current = source;
    startTimeRef.current = ctx.currentTime;
    setPlaying(true);

    source.onended = () => setPlaying(false);
  }, []);

  const stop = useCallback(() => {
    if (sourceRef.current) {
      try { sourceRef.current.stop(); } catch { /* already stopped */ }
      sourceRef.current = null;
    }
    setPlaying(false);
  }, []);

  /**
   * Read pre-computed params at current time + lookahead.
   * Time-based lookup — works at any refresh rate (60Hz, 120Hz, 144Hz).
   */
  const getParams = useCallback((currentTime: number): AudioParams => {
    const tl = timelineRef.current;
    if (tl.totalFrames === 0) return { ...DEFAULT_AUDIO };

    const frameIndex = Math.floor((currentTime + LOOKAHEAD) * FRAME_RATE);
    const clamped = Math.max(0, Math.min(frameIndex, tl.totalFrames - 1));
    return readFrame(tl, clamped);
  }, []);

  const getPlaybackTime = useCallback((): number => {
    const ctx = ctxRef.current;
    if (!ctx || !playing) return 0;
    return ctx.currentTime - startTimeRef.current;
  }, [playing]);

  return {
    loadFile, play, stop, getParams, getPlaybackTime,
    loading, progress, ready, playing, duration,
  };
}
