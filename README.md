# Sacred Geometry Music Visualizer

A real-time mandala generator that derives sacred geometry from the harmonic structure of live audio. The visual and the audio are two expressions of the same underlying math -- not decoration, not random.

**Live demo:** https://sacred-geometry-ivory.vercel.app

---

## How It Works

The app listens to your microphone and runs a multi-stage audio analysis pipeline. Each stage extracts a different mathematical property from the sound, which directly drives a specific visual parameter. Nothing is arbitrary -- every geometric change maps to a real acoustic property.

### The Pipeline: Sound In, Geometry Out

```
Microphone
    |
    v
[1] Pitch Detection (McLeod Pitch Method)
    |-- Fundamental frequency (f0) in Hz
    |-- Clarity score (0-1, confidence gate)
    |
    v
[2] Overtone Analysis (FFT peak picking)
    |-- Top 3 overtone frequencies
    |-- Parabolic interpolation for sub-bin accuracy
    |
    v
[3] Harmonic Analysis (pure math, no lookup tables)
    |
    |-- Interval Ratio: overtone / fundamental
    |   Normalized to [1, 2] (one octave)
    |
    |-- Sacred Ratio Snapping: if the ratio is within 3.5% of
    |   a pure ratio (1:1, 6:5, 5:4, 4:3, 3:2, phi), apply
    |   magnetic pull toward it. The geometry "locks in."
    |
    |-- Consonance Score: Plomp-Levelt psychoacoustic model +
    |   small-integer-ratio weighting. Scores every frequency
    |   pair. Average = overall consonance.
    |
    |-- Harmonicity: how closely the detected overtones align
    |   with a pure harmonic series (f0, 2f0, 3f0...).
    |   Pure sine = 1.0, noisy/unvoiced = 0.0.
    |
    |-- Cymatic Shape: maps frequency to polygon side count
    |   following real Chladni plate physics. Low freq = simpler
    |   patterns (triangle), high freq = complex (hexagon+).
    |
    |-- Solfeggio Detection: proximity to the 6 Solfeggio
    |   healing frequencies (396, 417, 528, 639, 741, 852 Hz).
    |
    |-- Circle of Fifths Color: root note mapped to hue via
    |   the Circle of Fifths. C=0deg, G=30deg, D=60deg...
    |   Related notes get adjacent colors, tritones clash.
    |
    v
[4] Temporal Smoothing (exponential moving average)
    Each parameter has its own smoothing rate:
    |-- Amplitude:   fast  (alpha 0.20) -- breathing feels responsive
    |-- Impact:      fast  (alpha 0.30) -- transients feel instant
    |-- Harmonicity: medium (alpha 0.10)
    |-- Dissonance:  medium (alpha 0.08)
    |-- Folds:       slow  (alpha 0.05) -- geometry morphs, not teleports
    |-- Coherence:   slow  (alpha 0.05)
    |-- Color:       very slow (alpha 0.03) -- color washes, not pops
    |
    v
[5] GPU Shader (WebGL2, runs every frame at 60fps)
    Reads smoothed parameters as uniforms and renders the mandala.
```

### What Each Acoustic Property Controls

| Sound Property | Uniform | Visual Effect |
|---|---|---|
| **Interval ratio** (overtone/fundamental) | `u_folds` | Fold symmetry count. A perfect 5th (3:2) gives ~6-fold symmetry. A tritone gives ~5.66 -- the mandala can't quite resolve. |
| **Consonance** (Plomp-Levelt score) | `u_dissonance` | High consonance = open, flat mandala. Dissonance = tunneling inward, tighter vignette, depth layers separate (parallax). |
| **RMS amplitude** | `u_amplitude` | Breathing scale pulse. Also drives contour band density -- louder = tighter topographic bands filling the geometry. |
| **Harmonicity** (overtone alignment) | `u_harmonicity` | Pure tones = clean Platonic lines, fewer fractal iterations. Complex sounds = domain distortion (vibrating lines), more fractal depth. Also reveals the Flower of Life overlay. |
| **Spectral flux** (energy delta) | `u_impact` | Momentary bloom on transients (claps, drum hits, plucks). |
| **Coherence** (consonance x harmonicity) | `u_coherence` | When sound is both pure AND harmonically resolved, subtle +15% luminance and faint warm tint. Not a reward -- subliminal. |
| **Root note** (via Circle of Fifths) | `u_color` | Hue shifts with the note. Perfect 5th = adjacent warm hues. Tritone = opposing clashing colors. |
| **Frequency** (Chladni plate model) | `u_cymatic` | Separate polygon layer whose shape follows real cymatics physics. Low pitch = triangle, high = hexagon+. |
| **Solfeggio proximity** | `u_solfeggio` | When near a healing frequency (396/528/741 Hz etc.), geometry crystallizes -- sharpens and a warm resonance ring appears. |

### Geometric Layers in the Mandala

The shader builds the mandala from these layers, all driven by the uniforms above:

1. **Central flower polygon** -- side count = `u_folds`
2. **Inner ring** -- thickness modulated by amplitude
3. **Petal arcs** -- offset polygons, sides = `u_folds - 1`
4. **Mid ring** -- thickness from harmonicity
5. **Outer polygon** -- double the fold count
6. **Outermost ring**
7. **Fractal detail** -- re-folded inner pattern, visibility from harmonicity
8. **Spokes** -- radial lines from center, masked by radius
9. **Cymatic polygon** -- Chladni-plate shape from pitch frequency
10. **Nested polygon progression** -- concentric polygons with increasing sides, counter-rotating
11. **Radial connections** -- lines from inner to outer vertices, visibility from consonance
12. **Vertex jewels** -- bright dots at polygon vertices
13. **Flower of Life** -- hex grid of overlapping circles, visibility from harmonicity
14. **Golden spiral** -- logarithmic spiral with phi (1.618) growth rate, tightness from amplitude
15. **Solfeggio resonance ring** -- warm golden ring when near healing frequencies
16. **SDF contour bands** -- topographic-style colored bands following geometry contours, density from amplitude
17. **Depth parallax** -- 3 mandala copies at different scales, separation from dissonance

All kaleidoscope folds use smooth mirroring (`sqrt(x^2 + eps)` instead of `abs(x)`) so geometry bends at fold seams rather than splitting -- the mandala behaves as one connected organism.

---

## Noise Handling

Real microphones pick up fans, HVAC, keyboard clicks. The pipeline handles this at multiple levels:

- **Amplitude gate**: RMS below 0.008 = silence. Uniforms hold their last good value instead of feeding noise.
- **Pitch confidence gate**: pitchy returns a clarity score. Below 0.65, the pitch is rejected and the last confident pitch is held.
- **Relative overtone threshold**: peaks must be within -30dB of the fundamental, not an absolute threshold. Background noise doesn't register as overtones.
- **Sacred ratio snap threshold**: widened to 3.5% so real-world (imperfect) audio actually triggers geometric lock-in.

---

## Stack

- **React + TypeScript + Vite** -- build tooling
- **Raw WebGL2** -- fullscreen fragment shader, no Three.js
- **vite-plugin-glsl** -- imports `.frag` / `.vert` directly in TS
- **pitchy** -- McLeod Pitch Method for accurate fundamental detection
- **Web Audio API** -- AnalyserNode for FFT + time-domain data
- **Vercel** -- deployment

---

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173`, click "Begin", allow microphone access.

Debug overlay: click the "Debug" button (top-right) to see live values for all parameters.

---

## Project Structure

```
src/
  math/
    fastMath.ts        -- expSmooth, parabolicInterp, computeRMS, computeHarmonicity
    consonance.ts      -- Plomp-Levelt scoring + sacred ratio weighting
    musicTheory.ts     -- snapRatio, freqToHue, hueToRGB, freqToCymatic, solfeggioPull
  hooks/
    useAudioEngine.ts  -- mic input, AudioContext, AnalyserNode
    usePitchDetector.ts-- pitchy wrapper with clarity gating
    useChordAnalyzer.ts-- orchestrator: pitch + FFT -> smoothed shader params
    useWebGL.ts        -- WebGL2 context, shader compile, render loop, uniforms
  shaders/
    mandala.vert       -- fullscreen quad vertex shader
    mandala.frag       -- all geometry, all layers, all effects
  components/
    Canvas.tsx         -- canvas element + useWebGL hook
    StartButton.tsx    -- mic permission trigger (iOS-safe)
    DebugOverlay.tsx   -- live parameter display
  App.tsx              -- wires everything together
```
