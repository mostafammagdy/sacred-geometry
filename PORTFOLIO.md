# Sacred Geometry Music Visualizer

## One-liner

A real-time WebGL app that listens to music and generates sacred geometry mathematically derived from the harmonic content of the sound.

## What it does

Feed it live microphone input or upload an audio file. The app extracts pitch, overtones, consonance, and amplitude from the audio in real time, then maps those features to geometric properties using the same integer ratios that link music theory to polygon symmetry. The result is a mandala that morphs, breathes, and changes color in direct mathematical correspondence with the music -- not arbitrary visualizer effects.

A 3D stella octangula (two interpenetrating tetrahedra) sits at the center. Each vertex maps to a diatonic note and glows when that note is detected. The faces are transparent glass whose clarity tracks harmonic purity.

## Tech stack

- **Frontend**: React 19, TypeScript 6, Vite 8
- **Rendering**: WebGL2 dual-pass pipeline (fullscreen 2D SDF mandala + 3D wireframe overlay)
- **Audio**: Web Audio API, AnalyserNode, custom radix-2 FFT, pitchy for pitch detection
- **Deployment**: Vercel
- **Testing**: Vitest (69 unit tests covering the full DSP + mapping pipeline)

## Architecture

### Audio analysis pipeline

```
Mic/File -> Time-domain samples -> FFT (frequency spectrum)
                                -> Pitch detection (autocorrelation via pitchy)
                                -> Overtone scanning (relative -30dB peak picking)
                                -> Feature extraction:
                                     - RMS amplitude (noise-gated)
                                     - Fundamental frequency (clarity-gated)
                                     - Harmonicity (overtone alignment score)
                                     - Consonance (Plomp-Levelt + integer ratio scoring)
                                     - Spectral flux (onset/impact detection)
```

All analysis runs through a single pure function (`analyzeFrame`) shared by live and offline modes. No React hooks, no Web Audio -- just math. This makes it fully unit-testable with synthesized signals.

### Sound-to-geometry mapping

| Audio feature | Geometric property | Math |
|---|---|---|
| Interval ratio (f_overtone / f0) | Fold count (radial symmetry) | ratio * 4, sacred ratio snapping within 3.5% |
| Pitch (Hz) | Color | Circle of Fifths hue mapping (preserves tonal distance) |
| Pitch (Hz) | Cymatic polygon sides | Logarithmic Chladni plate model: 2 + log2(f/80) * 1.6 |
| Amplitude (RMS) | Scale / breathing | Heavily smoothed (alpha 0.03), max 15% expansion |
| Harmonicity | Visual clarity + Flower of Life gate | Appears at harmonicity > 0.65 |
| Dissonance | Parallax layer depth | Tension = visual complexity, resolution = flatness |
| Consonance resolution | Bloom flash | Coherence * impact -> radial brightness wave |
| Solfeggio proximity | Golden spiral + resonance ring | 3% tolerance, octave-aware detection |
| Detected notes | Stella vertex glow | Diatonic mapping, C=0 through B=6 |

### Offline pre-analysis (file upload)

For uploaded audio files, the app pre-computes the entire analysis at 60fps before playback:

- Decodes audio -> walks 4096-sample chunks at 1/60s intervals
- Stores results in a contiguous Float32Array (17 floats per frame, ~734KB for 3 minutes)
- Zero GC pressure during playback (single allocation, mutated read buffer)
- 100ms lookahead: geometry anticipates audio attacks (deterministic sync)
- Time-based timeline lookup (refresh-rate independent)

### Rendering

**Pass 1 -- Mandala (fullscreen SDF)**:
- Kaleidoscopic fold with configurable symmetry
- Signed distance fields for polygon outlines, Metatron's Cube, Flower of Life, cymatic shapes
- Palette function driven by Circle of Fifths color
- Domain distortion for organic movement
- Contour bands gated behind amplitude > 50%
- Breath guide ring (5.5s cycle targeting HRV coherence)

**Pass 2 -- Stella Octangula (3D wireframe)**:
- Quad-line rendering with screen-space thickness for anti-aliased edges
- `flat int v_mode` varying to branch face/edge/point fragments
- Soft edge feathering via `v_edge` varying + smoothstep
- MSAA antialiasing
- Backface culling with correct CCW winding order
- Additive blending with depthMask(false) for transparent faces
- Per-vertex glow attribute updated from activeNotes each frame

## Engineering decisions

### Framerate-independent smoothing

All exponential smoothing alphas are dt-corrected: `alpha_dt = 1 - (1 - alpha)^(dt / baseDt)`. Smoothing converges at the same perceived speed on 30Hz, 60Hz, and 144Hz displays. Verified by unit tests that run the same smoothing at three framerates and assert convergence to the same value.

### Sacred ratio snapping

Detected interval ratios within 3.5% of a sacred ratio (unison, minor third, major third, fourth, fifth, golden ratio) get magnetically pulled toward the exact value. Strength increases as deviation decreases. This prevents the fold count from jittering between 5.8 and 6.2 while still allowing free movement between snap points.

### Float32 time wrapping

`u_time` is wrapped at 1000s to prevent GLSL float32 precision loss during long sessions. All shader animations have periods under 6s, so the 1000s cycle is transparent.

### Perceptual hierarchy

The brain tracks ~3-4 changing variables at once. The mapping is layered:
1. Primary (noticed): shape (folds) and scale (breathing)
2. Secondary (felt): color and clarity
3. Subconscious (not tracked): depth, breath guide, bloom

### What was removed and why

- 5 competing kaleidoscope fold counts -> 1 (seam interference on transitions)
- Always-on contour bands -> amplitude-gated (visual mud at rest)
- Always-on golden spiral -> solfeggio reward only (asymmetric vs radial conflict)
- Excessive domain distortion (broke SDF edge quality)
- High ambient glow (filled negative space, killed readability)

## Testing

69 unit tests across 5 test files, all using synthesized audio signals (no mic, no room noise, deterministic):

- **FFT**: peak detection at correct bins for 440Hz, two-tone signals, silence, DC
- **Fast math**: RMS accuracy (sine = 0.707), smoothing convergence, dt-correction at 30/60/144fps
- **Music theory**: sacred ratio snapping, Circle of Fifths hue mapping, Chladni plate cymatic curve, solfeggio detection for all 6 frequencies + octave variants, diatonic note mapping
- **Consonance**: Plomp-Levelt + integer ratio scoring (unison=1.0, fifth=0.92, tritone=0.20)
- **Full pipeline**: silent decay, known-signal feature ranges, 30-frame convergence, onset detection, activeNotes bounds

## Debug tooling

- **Debug overlay** (backtick key): real-time display of all smoothed params + raw diagnostics (detected pitch in Hz with note name, interval ratio raw vs snapped with label, overtone list, raw vs smoothed amplitude)
- All diagnostic data piped via a ref (zero React re-renders), updated at ~10fps

## Lines of code

| Category | Files | Purpose |
|---|---|---|
| Math/DSP | 6 | FFT, pitch analysis, consonance, music theory, smoothing |
| Hooks | 5 | Audio engine, pitch detection, chord analysis, offline analyzer, WebGL |
| Shaders | 4 | Mandala SDF (vert+frag), wireframe (vert+frag) |
| Components | 4 | Canvas, start button, debug overlay, app root |
| Tests | 6 | Test signals utility + 5 test suites |
| Types | 2 | AudioParams, DebugInfo |

## What makes this different from a typical music visualizer

Typical visualizers (Winamp, iTunes, etc.) map FFT bins to bars or blobs. The relationship between sound and visual is volume -> size, frequency -> position. There's no musical meaning.

This app maps musical *relationships* (intervals, consonance, harmonic series) to geometric *properties* (symmetry, color, complexity) using the same integer ratios that appear in both domains. A perfect fifth (3:2) produces hexagonal symmetry (6-fold) because 1.5 * 4 = 6. That's not arbitrary -- it's the same math showing up in two places. The brain perceives this coherence even without understanding why, which is what makes it feel "right" rather than just "reactive."
