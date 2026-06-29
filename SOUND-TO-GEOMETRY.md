# How sound becomes sacred geometry

The full breakdown of what the visualizer does, why we made each decision, and the science behind it. Written so you can explain it to someone who asks "but how does it actually work?"

---

## What this is

An app that listens to music and turns it into sacred geometry in real time. The shapes aren't random or decorative. They come from the actual harmonic content of whatever's playing, using the same math that connects music theory to polygon symmetry. The whole thing is meant to feel the way music feels during meditation or with your eyes closed: absorbing, a little hypnotic. You feed it sound, it gives you geometry that *is* the sound.

## What this is not

- Not a Winamp visualizer. Those react to volume with bars and blobs. We extract musical intervals, consonance, and harmonic purity, then map them to geometric properties. Different thing entirely.
- Not a psychedelic simulator. No fractals for the sake of fractals, no trippy color cycling. The visual language is sacred geometry: clean shapes, negative space, slow breathing.
- Not a medical device. The breath guide targets a known calming respiration rate, and some frequency targets have spiritual significance, but we're not prescribing treatment or claiming the visuals heal anything.

---

## The idea

Sound is vibration. Geometry is pattern. Same math.

Pluck a guitar string and it vibrates at 440Hz (an A). But it also vibrates at 880Hz, 1320Hz, 1760Hz. Whole number multiples called overtones. Those ratios (2:1, 3:1, 4:1) are the same ratios that show up in geometric shapes. A hexagon has 6-fold symmetry. A perfect fifth is 3:2. Multiply by 4, you get 6. Hexagon.

Not a metaphor. Literally the same number in two domains. We just make it visible.

---

## What we pull out of the audio

### Pitch (f0)

The main note. "This is an A at 440Hz."

A library called pitchy runs autocorrelation on the waveform, which is basically asking "how far apart are the repeating peaks?" Distance between peaks gives you the period, flip it and you get frequency.

The catch: pitch detection on noisy audio (room reflections, laptop fans, HVAC) gives garbage. So we only trust it when the algorithm is at least 65% confident. Below that, we hold the last good value. Otherwise the geometry spasms on noise.

### Volume (RMS amplitude)

How loud things are right now. We square every sample, average them, take the square root. Tracks perceived loudness better than just looking at peak values.

Below 0.008 RMS we call it silence. Air conditioning and computer fans sit below that threshold, so the geometry stays still when nobody's playing.

### Overtones

The extra frequencies riding on top of the main note. They're why a piano and a flute sound different playing the same pitch.

We run an FFT (breaks audio into individual frequency components) and scan for peaks at least -30dB relative to the fundamental. We keep the top 3.

Early version used a flat -50dB threshold. Problem: quiet passages had their overtones drowned by the noise floor. Measuring relative to the fundamental ("30dB quieter than the loudest note") works regardless of volume.

### Harmonicity

How "pure" the sound is. Singing bowl = high. Clap = low.

We check whether the overtones land on whole number multiples of the fundamental (2x, 3x, 4x). If they do, the sound has a clean harmonic series. If they're scattered randomly, it's noise. The ear evolved to tell these apart, which is why tonal sounds feel "musical" and inharmonic sounds feel like rustling or breaking.

---

## How sound maps to geometry

### Intervals become symmetry

The ratio between the fundamental and its strongest overtone sets how many times the mandala repeats around the circle. A perfect fifth (3:2 ratio) gives hexagonal symmetry. A fourth (4:3) gives roughly pentagonal.

Math: normalize the ratio to between 1 and 2, multiply by 4. So 3:2 = 1.5 x 4 = 6 folds.

Why this isn't arbitrary: musical consonance and geometric regularity are both expressions of simple integer ratios. Pythagoras figured this out. 2:1 is an octave, 3:2 is a fifth, 4:3 is a fourth. The same ratios appear in regular polygons and crystal lattices. When you hear a fifth and see a hexagon at the same time, the brain recognizes the pattern through two senses. Psychologists have a term for this: cross-modal congruence. Two senses receiving the same pattern at the same time. The brain relaxes when that happens.

One problem: real instruments are slightly out of tune, and rooms add reflections. The detected ratio rarely lands perfectly on 3:2. So we built a magnetic pull. If the ratio is within 3.5% of a sacred ratio (unison, minor third, major third, fourth, fifth, or golden ratio), we gently snap toward it. Otherwise the fold count jitters between 5.8 and 6.2 instead of locking cleanly to 6.

### Pitch becomes color

C = red, G = orange, D = yellow, and so on around the circle of fifths.

We don't map chromatically (C, C#, D, D# as evenly spaced colors). The circle of fifths puts harmonically related notes next to each other. C and G are close musically, so they're close on the color wheel. C and F# are far apart on both.

The result: a warm-sounding chord looks warm. A cold one looks cold. The brain finds this coherent even if you can't explain why. It's not a physical law (sound doesn't have color), but the mapping preserves tonal distance, and that's enough.

### Pitch becomes shape complexity

Lower frequencies make simpler shapes (triangles, squares). Higher frequencies make more complex ones (hexagons, octagons).

This mirrors Chladni plate experiments from the 1780s. Sprinkle sand on a metal plate, vibrate it, and the sand settles into geometric patterns along the nodal lines. Low frequency = few nodal lines = simple shape. High frequency = many lines = complex shape. Ernst Chladni documented this in 1787. Still used in acoustic engineering today.

We use a logarithmic curve because that's how cymatics complexity actually scales with frequency. An octave jump in the bass and an octave jump in the treble produce the same amount of visual change. ~100Hz gives a triangle, ~300Hz a square, ~500Hz a pentagon, ~700Hz a hexagon, ~1000Hz and up approaches a circle.

### Volume becomes breathing

Louder sound makes the mandala breathe outward and the 3D stella gently swell.

The smoothing is extremely slow (alpha 0.03). A sudden clap barely moves anything. Sustained sound gradually inflates it. Max increase is 15%. We wanted "somatic breathing," like the geometry is alive, not a strobe light.

There's a physiological reason for the slow speed. Visual pulsing above ~4Hz triggers alertness and can cause discomfort. Below ~0.5Hz it entrains the parasympathetic nervous system (the "rest and digest" system). The heavy smoothing keeps us in the calming range.

### Harmonicity becomes clarity

Pure tones make the geometry crisp. The Flower of Life fades in. The 3D stella's faces become sharp glass. Noisy sound makes things foggy.

A pure sound feels "clear" to the ear, so we made the geometry look "clear" to the eye. Same principle as the folds thing, just applied to texture instead of shape.

The Flower of Life only shows up when harmonicity exceeds 0.65 out of 1.0. You have to produce a genuinely pure tone to see it. We've been calling this "gamified mindfulness." You find yourself listening more carefully because you're trying to unlock a visual reward. It's a feedback loop: careful listening produces purer tone, which produces more resolved geometry, which makes you listen even more carefully.

### Dissonance becomes depth

Dissonant sounds push the mandala's three layers apart, creating visual depth. Consonant sounds flatten them together.

Dissonance = auditory tension. Layer separation = visual complexity. Consonance = resolution. Flat layers = visual rest. The brain maps tension to complexity across senses on its own. We just made it literal.

### Solfeggio frequencies

When the pitch lands near 396, 417, 528, 639, 741, or 852 Hz, a golden spiral and resonance ring appear.

The honest version: the healing claims around Solfeggio frequencies (528Hz "repairs DNA" etc.) are spiritual, not scientifically proven. We're not making medical claims. What is real: giving someone specific tonal targets to aim for creates focused listening. The golden spiral is a visual reward for hitting the target. Same gamified mindfulness as the Flower of Life, just with specific frequency goals.

We call them "Resonance Anchors," not healing frequencies. Historically significant tonal targets. Keeps our credibility intact while respecting where the idea comes from.

### Resolution bloom

When sound moves from dissonant to consonant (tension to release), the mandala briefly flashes brighter in an outward wave.

This is how music creates emotion. Every song is tension and release. The brain's reward system fires on the resolution, not the consonance itself. We add a visual bloom at that exact moment, so the ear hears release and the eye sees it at the same time. Doubles the dopamine hit.

### Breath guide

A faint warm-white ring expands and contracts on a 5.5-second cycle, independent of the music.

5.5 seconds per breath is about 11 breaths per minute. Research puts this near the optimal rate for heart rate variability coherence, where breathing, heart rate, and blood pressure oscillations sync up and the nervous system measurably calms down. The ring is subtle enough that you don't consciously track it. You notice it peripherally, and your breathing naturally matches it.

---

## The 3D stella octangula

Two tetrahedra (triangular pyramids) pushed through each other. 8 vertices, 12 edges, 8 transparent faces. Sits in the center of the mandala and slowly rotates.

### Why this shape

It's the simplest compound polyhedron, two Platonic solids merged. Sacred geometry traditions read it as the union of opposites (fire/water, masculine/feminine). Whether or not the symbolism lands for you, it's a striking 3D form that naturally draws the eye to the center of the mandala.

### How it responds to music

Each vertex maps to a note in the diatonic scale: C, D, E, F, G, A, B, C'. Detect a note and the matching vertex glows with its circle of fifths color. Play a chord and several vertices light up, edges connecting them. The transparent faces track harmonicity. Pure tone = sharp glass. Noise = foggy.

### What stays constant

The rotation speed. It's slow and fixed. Not tied to any audio parameter. The brain needs one stable reference point while everything else shifts. If rotation sped up with volume, the whole thing would feel chaotic instead of meditative.

---

## What we cut

**Contour bands** were always-on topographic ripples along every edge. Made the whole thing look like a hiking map. They only show up now during loud peaks (amplitude over 50%), which is where they actually belong.

**The golden spiral** used to be always visible. Problem is, a logarithmic spiral is asymmetric, and the mandala is radially symmetric. Your brain can't reconcile those two languages at the same time. Moved it to Solfeggio-only, where it gets to be the star instead of background noise.

**Five competing kaleidoscope folds.** This was the worst one. Five kaleido operations per frame, each with a different fold count. When the count transitioned (5.8 to 6.2), all five remapped at different rates and the screen tore into jagged seams. Looked like a broken mirror. Down to one kaleido now. Everything else uses built-in angular symmetry.

**Flower of Life ripples.** We had subtle texture on top of the circles. But the circles are already on top of the mandala, so it was three layers of texture deep. Nobody could read any of it. Stripped to clean outlines.

**Line wobble** was way too aggressive (amplitude 0.035, frequency 15). Sacred geometry is supposed to look like perfect glass. Ours looked aliased. Pulled it back to 0.012 and slowed it down. Alive but not broken.

**Glow.** We just had too much of it. Various brightness layers washing out the screen. Sacred geometry needs darkness around it to read properly. The look we're going for is glowing shapes floating in the void. Cut brightness across the board by 40-60%.

---

## File upload mode

### Why we built it

Live mic has two problems. Latency (the visual lags 20-50ms behind the sound) and noise (room acoustics, HVAC, mic quality). Uploaded files have neither.

### How it works

1. Upload an audio file
2. The app decodes it and steps through every 1/60th of a second, running the full analysis
3. Packs the results into a single block of memory (about 734KB for a 3-minute song)
4. Plays the audio while reading the pre-computed visuals with a 100ms lookahead

### The lookahead

The geometry reads 100ms into the future. When a drum hit is about to happen, the mandala starts swelling before you hear it. Instead of the visual chasing the sound, it feels like one thing. People perceive the geometry as causing the sound rather than reacting to it. That's the whole trick.

### Why the memory layout matters

A 3-minute song is 10,800 frames, 17 numbers per frame, 183,600 numbers total. If we stored those as JavaScript objects, the garbage collector would freeze the animation periodically to clean up. By packing everything into one flat Float32Array, there's one allocation up front and zero cleanup during playback. No stutters.

---

## The perceptual hierarchy

The brain can track maybe 3 or 4 changing variables at once. We picked our battles:

1. Shape and scale. The fold count and the breathing. This is 80% of the experience. What you notice.
2. Color and clarity. Circle of fifths hue and harmonicity sharpness. What you feel.
3. Depth, the breath ring, the bloom. These work on the nervous system without needing attention. What you don't notice you're noticing.

If everything reacted to everything at full strength, you'd just see chaos. You wouldn't be able to connect any single visual change to what you're hearing. And that connection is the whole product. Without it, we're just another screensaver.
