export interface DebugInfo {
  f0: number;
  clarity: number;
  noteName: string;
  rawRatio: number;
  snappedRatio: number;
  ratioLabel: string;
  overtones: number[];
  rawAmplitude: number;
  smoothedAmplitude: number;
}

/** Real-time render performance, written by the WebGL loop, read by the overlay. */
export interface PerfInfo {
  fps: number;
  dpr: number;
}

export const DEFAULT_PERF_INFO: PerfInfo = {
  fps: 0,
  dpr: 1,
};

export const DEFAULT_DEBUG_INFO: DebugInfo = {
  f0: 0,
  clarity: 0,
  noteName: '--',
  rawRatio: 1.5,
  snappedRatio: 1.5,
  ratioLabel: '',
  overtones: [],
  rawAmplitude: 0,
  smoothedAmplitude: 0,
};
