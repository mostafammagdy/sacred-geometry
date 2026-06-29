/**
 * Sacred ratio snapping (harmonic anchoring).
 * Applies a magnetic pull toward pure sacred ratios when within 2% threshold.
 */
const SACRED_RATIOS = [1.0, 1.2, 1.25, 1.333, 1.5, 1.618] as const;
const SNAP_THRESHOLD = 0.035;

const RATIO_LABELS: Record<number, string> = {
  1.0:   '1:1',
  1.2:   '6:5',
  1.25:  '5:4',
  1.333: '4:3',
  1.5:   '3:2',
  1.618: 'phi',
};

export function snapRatio(r: number): number {
  // Normalize to [1, 2]
  let ratio = r;
  while (ratio > 2.0) ratio /= 2.0;
  while (ratio < 1.0) ratio *= 2.0;

  for (const sacred of SACRED_RATIOS) {
    const deviation = Math.abs(ratio - sacred) / sacred;
    if (deviation < SNAP_THRESHOLD) {
      // Magnetic pull: 80% toward sacred ratio, stronger the closer we are
      const t = 1.0 - deviation / SNAP_THRESHOLD; // 0..1
      return ratio + (sacred - ratio) * t * 0.8;
    }
  }
  return ratio;
}

/**
 * Map a frequency to a hue (0..360) via the Circle of Fifths.
 * C=0°, G=30°, D=60°, A=90°, E=120°, B=150°,
 * F#=180°, Db=210°, Ab=240°, Eb=270°, Bb=300°, F=330°
 */
export function freqToHue(freq: number): number {
  if (freq <= 0) return 0;
  // Map frequency to MIDI note
  const midi = 12 * Math.log2(freq / 440) + 69;
  // Get pitch class (0=C, 1=C#, ..., 11=B)
  const pitchClass = ((Math.round(midi) % 12) + 12) % 12;
  // Circle of Fifths order: C G D A E B F# Db Ab Eb Bb F
  const fifthsOrder = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
  const pos = fifthsOrder.indexOf(pitchClass);
  return (pos / 12) * 360;
}

/**
 * Convert hue (0..360) + fixed saturation/value to RGB [0..1]
 */
export function hueToRGB(hue: number): [number, number, number] {
  const h = ((hue % 360) + 360) % 360;
  const s = 0.7;
  const v = 0.9;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60)       { r = c; g = x; b = 0; }
  else if (h < 120) { r = x; g = c; b = 0; }
  else if (h < 180) { r = 0; g = c; b = x; }
  else if (h < 240) { r = 0; g = x; b = c; }
  else if (h < 300) { r = x; g = 0; b = c; }
  else              { r = c; g = 0; b = x; }
  return [r + m, g + m, b + m];
}

/**
 * Map frequency to cymatic polygon side count.
 * Models real Chladni plate physics: lower frequencies produce simpler
 * standing wave patterns (fewer nodal lines), higher frequencies produce
 * more complex patterns.
 *
 * Returns a continuous float for smooth morphing between shapes.
 */
export function freqToCymatic(f0: number): number {
  if (f0 <= 0) return 3.0;
  // Logarithmic mapping: cymatics complexity grows with log(freq)
  // Calibrated so: ~100Hz→3, ~300Hz→4, ~500Hz→5, ~700Hz→6, ~1000Hz→8
  const sides = 2.0 + Math.log2(Math.max(f0, 80) / 80) * 1.6;
  return Math.min(Math.max(sides, 3.0), 12.0); // clamp 3-12
}

/**
 * Solfeggio frequency detection.
 * Returns 0-1: how close the detected frequency is to any Solfeggio tone.
 * 1.0 = exact match, 0.0 = far from any Solfeggio frequency.
 *
 * The 6 primary Solfeggio frequencies:
 *   396 Hz — liberating guilt/fear
 *   417 Hz — facilitating change
 *   528 Hz — transformation/miracles (DNA repair)
 *   639 Hz — connecting/relationships
 *   741 Hz — awakening intuition
 *   852 Hz — returning to spiritual order
 */
const SOLFEGGIO = [396, 417, 528, 639, 741, 852];
const SOLFEGGIO_TOLERANCE = 0.03; // 3% — same philosophy as sacred ratio snap

export function solfeggioPull(f0: number): number {
  if (f0 <= 0) return 0;
  // Check against all Solfeggio frequencies (and their octaves)
  let bestPull = 0;
  for (const sf of SOLFEGGIO) {
    // Check the base frequency and one octave above/below
    for (const octave of [sf * 0.5, sf, sf * 2.0]) {
      const deviation = Math.abs(f0 - octave) / octave;
      if (deviation < SOLFEGGIO_TOLERANCE) {
        // Quadratic pull: strongest at exact match
        const t = 1.0 - deviation / SOLFEGGIO_TOLERANCE;
        bestPull = Math.max(bestPull, t * t);
      }
    }
  }
  return bestPull;
}

/**
 * Map frequency to diatonic note index (0-7) for stella octangula vertices.
 * C=0, D=1, E=2, F=3, G=4, A=5, B=6, C'=7 (high C maps to 7).
 * Chromatic notes (sharps/flats) snap to the nearest diatonic note.
 * Returns -1 if f0 is invalid.
 */
const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export function freqToNoteName(f0: number): string {
  if (f0 <= 0) return '--';
  const midi = 12 * Math.log2(f0 / 440) + 69;
  const rounded = Math.round(midi);
  const pitchClass = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  return NOTE_NAMES[pitchClass] + octave;
}

export function ratioToLabel(snapped: number): string {
  for (const sacred of SACRED_RATIOS) {
    if (Math.abs(snapped - sacred) / sacred < SNAP_THRESHOLD) {
      return RATIO_LABELS[sacred] ?? '';
    }
  }
  return '';
}

// C  Db  D  Eb  E  F  Gb  G  Ab  A  Bb  B
const CHROMATIC_TO_DIATONIC = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];

export function freqToNoteIndex(f0: number): number {
  if (f0 <= 0) return -1;
  const midi = 12 * Math.log2(f0 / 440) + 69;
  const pitchClass = ((Math.round(midi) % 12) + 12) % 12;
  return CHROMATIC_TO_DIATONIC[pitchClass];
}
