#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform float u_time;
uniform vec2  u_resolution;
uniform float u_folds;
uniform float u_dissonance;
uniform float u_amplitude;
uniform float u_harmonicity;
uniform float u_impact;
uniform float u_coherence;
uniform vec3  u_color;
uniform float u_quality;
uniform float u_cymatic;    // cymatic polygon sides (continuous, from pitch)
uniform float u_solfeggio;  // 0-1, proximity to Solfeggio frequency

const float PI  = 3.14159265;
const float TAU = 6.28318530;
const float PHI = 1.6180339887;

// ============================================================
// UTILITIES
// ============================================================

vec3 palette(float t, vec3 base) {
    vec3 a = base * 0.5 + 0.3;
    vec3 b = vec3(0.5, 0.5, 0.4);
    vec3 c = vec3(1.0, 1.0, 1.0);
    vec3 d = vec3(0.0, 0.15, 0.35);
    return a + b * cos(TAU * (c * t + d));
}

float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
}

vec2 rot(vec2 p, float a) {
    float c = cos(a), s = sin(a);
    return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
}

vec2 kaleido(vec2 p, float n) {
    float angle = PI / max(n, 2.0);
    float a = atan(p.y, p.x);
    // Place into sector
    float sector = mod(a + angle, 2.0 * angle) - angle;
    // Smooth mirror: sqrt(x^2 + eps) instead of abs(x)
    // This bends geometry at the seam instead of snapping it,
    // keeping vertices connected across fold boundaries
    float eps = 0.018;
    float folded = sqrt(sector * sector + eps * eps);
    return vec2(cos(folded), sin(folded)) * length(p);
}

// ============================================================
// SDF PRIMITIVES
// ============================================================

float sdPolygon(vec2 p, float r, float n) {
    float a = atan(p.y, p.x);
    float angle = TAU / n;
    float sector = mod(a, angle) - angle * 0.5;
    // Smooth the fold so polygon edges bend instead of splitting
    float eps = 0.006;
    float sa = sqrt(sector * sector + eps * eps);
    vec2 q = length(p) * vec2(cos(sa), sin(sa));
    return q.x - r;
}

float sdRing(vec2 p, float radius, float thickness) {
    return abs(length(p) - radius) - thickness;
}

float sdCircle(vec2 p, float r) {
    return length(p) - r;
}

// --- Golden spiral SDF (logarithmic spiral, growth rate = phi) ---
float sdGoldenSpiral(vec2 p, float tightness, float rotation) {
    float r = length(p);
    if (r < 0.01) return 1.0; // avoid center singularity
    float a = atan(p.y, p.x) + rotation;
    // Logarithmic spiral: r = e^(b*theta), where b = ln(phi)/(pi/2)
    // This means the spiral grows by phi every quarter turn
    float b = log(PHI) / (PI * 0.5) * tightness;
    // Find the nearest spiral arm
    float logR = log(r);
    float theta = (logR / b) - a;
    // Wrap to nearest arm
    theta = mod(theta + PI, TAU) - PI;
    // Convert angular distance to spatial distance
    float dist = abs(theta * b) * r;
    return dist;
}

float sdLine(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    float t = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * t);
}

// ============================================================
// FLOWER OF LIFE — hex grid of overlapping circles
// ============================================================

float flowerOfLife(vec2 p, float circleR, float n) {
    // Hex grid constants
    float s = circleR * 2.0; // spacing = diameter
    vec2 a = vec2(s, 0.0);
    vec2 b = vec2(s * 0.5, s * 0.866);

    // Convert to hex grid coords
    vec2 q = vec2(
        (p.x * b.y - p.y * b.x) / (a.x * b.y),
        p.y / b.y
    );

    vec2 qi = floor(q + 0.5);

    // Check nearest 7 hex cells (center + 6 neighbors)
    float d = 1e5;
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 cell = qi + vec2(float(i), float(j));
            vec2 center = a * cell.x + b * cell.y;
            d = min(d, sdCircle(p - center, circleR));
        }
    }
    return d;
}

// ============================================================
// METATRON'S CUBE — connecting lines + vertex jewels
// Returns vec2: x = connecting lines SDF, y = vertex jewels SDF
// ============================================================

vec2 metatronsCube(vec2 uv, float folds, float innerR, float outerR, float time) {
    float nf = max(floor(folds + 0.5), 3.0); // snap to integer fold count
    float lineD = 1e5;
    float jewelD = 1e5;
    float jewelSize = 0.008;

    // Generate vertices for inner and outer polygons
    for (int i = 0; i < 12; i++) {
        if (float(i) >= nf) break;
        float ai = TAU * float(i) / nf;

        // Inner vertex
        vec2 vi = vec2(cos(ai), sin(ai)) * innerR;
        jewelD = min(jewelD, sdCircle(uv - vi, jewelSize));

        // Outer vertex (rotated by half-step for star pattern)
        float ao = ai + PI / nf;
        vec2 vo = vec2(cos(ao), sin(ao)) * outerR;
        jewelD = min(jewelD, sdCircle(uv - vo, jewelSize * 0.7));

        // Radial connections: inner vertex → adjacent outer vertices
        // These show the harmonic relationship between fold layers
        lineD = min(lineD, sdLine(uv, vi, vo));
        float aoNext = ao + TAU / nf;
        vec2 voNext = vec2(cos(aoNext), sin(aoNext)) * outerR;
        lineD = min(lineD, sdLine(uv, vi, voNext));
    }

    // Center jewel
    jewelD = min(jewelD, sdCircle(uv, jewelSize * 1.2));

    return vec2(lineD, jewelD);
}

// ============================================================
// SINGLE MANDALA LAYER (reusable for depth parallax)
// ============================================================

float mandalaLayer(vec2 uv, float folds, float amplitude, float harmonicity, float time) {
    vec2 kp = kaleido(uv, folds);

    // Domain distortion — very subtle heat shimmer, not jagged aliasing
    float distort = (1.0 - harmonicity) * 0.012;
    kp += distort * vec2(
        sin(kp.y * 10.0 + time * 2.0),
        cos(kp.x * 10.0 + time * 1.8)
    );

    float rk = length(kp);

    // Central flower
    float flower = sdPolygon(kp, 0.11 + 0.015 * sin(time * 0.5), folds);

    // Inner ring
    float ring1 = sdRing(kp, 0.20, 0.006 + amplitude * 0.004);

    // Petal arcs
    vec2 petalP = kp - vec2(0.28, 0.0);
    float petals = sdPolygon(petalP, 0.09 + 0.015 * sin(time * 0.7), max(folds - 1.0, 3.0));

    // Mid ring
    float ring2 = sdRing(kp, 0.38, 0.005 + harmonicity * 0.006);

    // Outer polygon (double folds) — sdPolygon has built-in angular symmetry
    float outerShape = sdPolygon(uv, 0.50, folds * 2.0);
    float outerRing = abs(outerShape) - 0.004;

    // Outermost ring
    float ring3 = sdRing(kp, 0.60, 0.003);

    // Fractal detail — re-folded at same fold count (no competing seams)
    vec2 fkp = kaleido(kp * 2.5, folds);
    float fractalDetail = sdPolygon(fkp, 0.13, folds);
    float fractalRing = abs(fractalDetail) - 0.003;

    // Spokes
    float spoke = abs(kp.y) - 0.0015;

    // Combine
    float d = flower;
    d = smin(d, ring1, 0.015);
    d = smin(d, petals, 0.025);
    d = smin(d, ring2, 0.015);
    d = smin(d, outerRing, 0.015);
    d = smin(d, ring3, 0.015);

    float fractalMix = 1.0 - harmonicity;
    d = smin(d, fractalRing, 0.015 + fractalMix * 0.02);

    float spokeMask = smoothstep(0.5, 0.1, rk);
    d = smin(d, spoke + 0.015 * (1.0 - spokeMask), 0.008);

    // --- CYMATIC POLYGON (Chladni plate shape from pitch) ---
    // sdPolygon directly on uv — clean readable shape from detected frequency
    float cymaticShape = sdPolygon(uv, 0.32, u_cymatic);
    float cymaticRing = abs(cymaticShape) - 0.003;
    d = smin(d, cymaticRing, 0.02);

    // --- NESTED POLYGON PROGRESSION ---
    // Clean concentric polygons — sdPolygon directly, no kaleido seams
    vec2 nest1UV = rot(uv, time * 0.05);
    float nest1 = sdPolygon(nest1UV, 0.27, folds + 1.0);
    d = smin(d, abs(nest1) - 0.002, 0.012);

    vec2 nest2UV = rot(uv, -time * 0.04);
    float nest2 = sdPolygon(nest2UV, 0.39, folds + 2.0);
    d = smin(d, abs(nest2) - 0.002, 0.012);

    return d;
}

// ============================================================
// MAIN
// ============================================================

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
    float r = length(uv);

    // Breathing
    float breath = 1.0 + u_amplitude * 0.15 + 0.02 * sin(u_time * 0.8);
    vec2 baseUV = uv / breath;
    baseUV = rot(baseUV, u_time * 0.08);

    vec3 col = vec3(0.0);

    // ===========================================================
    // ENHANCEMENT 3: DEPTH LAYERS (parallax)
    // 3 mandala copies at different scales + rotation offsets
    // Separation driven by dissonance (consonant = flat, dissonant = deep)
    // ===========================================================

    float depthSpread = 0.08 + u_dissonance * 0.15; // how much layers differ in scale
    float rotSpread = 0.03 + u_dissonance * 0.06;   // rotation offset between layers

    for (int layer = 0; layer < 3; layer++) {
        float li = float(layer);
        float layerDepth = (li - 1.0); // -1, 0, 1

        // Scale: back layers smaller, front layers bigger
        float scale = 1.0 + layerDepth * depthSpread;
        vec2 layerUV = baseUV * scale;

        // Slight rotation offset per layer
        layerUV = rot(layerUV, layerDepth * rotSpread + li * 0.02 * sin(u_time * 0.3));

        // Main layer gets full detail, background layers get just the core kaleido shape (cheap)
        float d;
        if (layer == 1) {
            d = mandalaLayer(layerUV, u_folds, u_amplitude, u_harmonicity, u_time);
        } else {
            // Cheap: just kaleido fold + central polygon + one ring
            vec2 cheapKP = kaleido(layerUV, u_folds);
            float cheapFlower = sdPolygon(cheapKP, 0.12, u_folds);
            float cheapRing = sdRing(cheapKP, 0.40, 0.004);
            d = smin(cheapFlower, cheapRing, 0.02);
        }

        // Edge glow — the primary visual
        float glow = 0.002 / (abs(d) + 0.002);

        // Layer opacity: center layer strongest, outer layers fainter
        float layerAlpha = layer == 1 ? 1.0 : 0.30;

        // Color per layer
        float colorShift = li * 0.15;
        vec3 lineColor = palette(length(layerUV) * 2.5 + u_time * 0.2 + colorShift, u_color);

        // Contour bands: ONLY at high amplitude (climax moments), fade in above 0.5
        float bandGate = smoothstep(0.5, 0.8, u_amplitude);
        float bandContrib = 0.0;
        if (bandGate > 0.01) {
            float bandFreq = 30.0 + u_amplitude * 40.0;
            float bandPhase = d * bandFreq - u_time * 0.5;
            float bands = 0.5 + 0.5 * sin(bandPhase);
            float bandFade = exp(-abs(d) * 10.0);
            bandContrib = bands * bandFade * 0.15 * bandGate;
        }

        vec3 bandColor = palette(length(layerUV) * 1.5 + u_time * 0.15 + colorShift + 0.3, u_color);
        col += (glow * lineColor * 0.6 + bandContrib * bandColor) * layerAlpha;

        // Subtle fill on the central flower (only main layer)
        if (layer == 1) {
            vec2 kp = kaleido(layerUV, u_folds);
            float flower = sdPolygon(kp, 0.11, u_folds);
            float flowerFill = smoothstep(0.01, -0.03, flower);
            col += flowerFill * u_color * 0.12;

            // Petal fill
            vec2 petalP = kp - vec2(0.28, 0.0);
            float petals = sdPolygon(petalP, 0.09, max(u_folds - 1.0, 3.0));
            float petalFill = smoothstep(0.01, -0.02, petals);
            col += petalFill * palette(atan(layerUV.y, layerUV.x) / TAU + u_time * 0.05, u_color) * 0.08;
        }
    }

    // ===========================================================
    // METATRON'S CUBE — connecting lines + vertex jewels
    // Lines: visibility driven by consonance (1 - dissonance)
    // Jewels: always visible at polygon vertices
    // ===========================================================

    vec2 metUV = rot(baseUV, u_time * 0.04); // slow rotation
    vec2 met = metatronsCube(metUV, u_folds, 0.20, 0.50, u_time);
    float metLines = met.x;
    float metJewels = met.y;

    // Connecting lines — thin, visibility driven by consonance
    float consonance = 1.0 - u_dissonance;
    float lineVisibility = smoothstep(0.3, 0.7, consonance);
    float metLineGlow = 0.0015 / (abs(metLines) + 0.0015);
    vec3 metLineColor = palette(length(metUV) * 2.0 + u_time * 0.15 + 0.2, u_color);
    col += metLineGlow * metLineColor * lineVisibility * 0.18;

    // Vertex jewels — small bright dots, always present but subtle
    float jewelGlow = 0.003 / (metJewels * metJewels + 0.003);
    vec3 jewelColor = palette(u_time * 0.08, u_color) * 1.2 + vec3(0.15);
    col += jewelGlow * jewelColor * 0.10;

    // ===========================================================
    // FLOWER OF LIFE — harmonicity reward
    // Only emerges when tone is pure; hidden in noise
    // ===========================================================

    float folVisibility = smoothstep(0.65, 0.95, u_harmonicity);
    if (folVisibility > 0.01) {
        float folRadius = 0.06 + 0.01 * sin(u_time * 0.4);
        vec2 folUV = rot(baseUV, -u_time * 0.03);
        float fol = flowerOfLife(folUV, folRadius, u_folds);

        float folGlow = 0.002 / (abs(fol) + 0.002);
        float folRadialFade = smoothstep(0.45, 0.12, r);

        vec3 folColor = palette(length(folUV) * 4.0 + u_time * 0.1 + 0.5, u_color);
        col += folGlow * folColor * folVisibility * folRadialFade * 0.18;
    }

    // ===========================================================
    // SOLFEGGIO REWARD — golden spiral + resonance ring
    // Only visible near healing frequencies (396, 417, 528, 639, 741, 852 Hz)
    // Complex mandala details fade, spiral + ring become the star
    // ===========================================================

    if (u_solfeggio > 0.05) {
        // Golden spiral emerges as solfeggio reward
        float spiralTight = 0.8 + u_amplitude * 0.4;
        float spiralRot = u_time * 0.15;
        float spiral = sdGoldenSpiral(baseUV, spiralTight, spiralRot);
        float spiralGlow = 0.0015 / (spiral + 0.0015);
        float spiralFade = smoothstep(0.65, 0.1, r);
        vec3 spiralColor = palette(length(baseUV) * 3.0 + u_time * 0.1 + 0.7, u_color);
        col += spiralGlow * spiralColor * spiralFade * 0.2 * u_solfeggio;

        // Resonance ring
        float resRadius = 0.35 + 0.1 * sin(u_time * 0.2);
        float resRing = sdRing(baseUV, resRadius, 0.002 + u_solfeggio * 0.004);
        float resGlow = 0.002 / (abs(resRing) + 0.002);
        vec3 resColor = mix(u_color, vec3(1.0, 0.9, 0.6), 0.5);
        col += resGlow * resColor * u_solfeggio * 0.2;

        // Subtle sharpening
        col *= 1.0 + u_solfeggio * 0.06;
    }

    // ===========================================================
    // BLOOM ON RESOLUTION
    // When coherence is high (consonant) and impact fires (transient),
    // the mandala "blooms" — brief outward brightness wave.
    // This rewards the nervous system for tension → release.
    // ===========================================================

    float bloom = smoothstep(0.7, 1.0, u_coherence) * u_impact;
    // Radial wave expanding outward
    float bloomWave = smoothstep(0.5, 0.0, abs(r - 0.3 - bloom * 0.2));
    col += u_color * bloom * bloomWave * 0.4;
    // Overall brightness lift during resolution
    col *= 1.0 + bloom * 0.15;

    // ===========================================================
    // BREATH GUIDE
    // 5.5-second cycle (ideal breathing rate: ~11 breaths/min)
    // Subtle radial ring that expands and contracts independently
    // of the music. User syncs their breathing to it.
    // ===========================================================

    float breathPhase = sin(u_time * TAU / 5.5); // -1 to 1 over 5.5s
    float breathRadius = 0.25 + 0.10 * breathPhase; // gentle expand/contract
    float breathRing = sdRing(uv, breathRadius, 0.002);
    float breathGlow = 0.0012 / (abs(breathRing) + 0.0012);
    // Very subtle — warm white, fades with distance from ring
    vec3 breathColor = vec3(1.0, 0.95, 0.85);
    col += breathGlow * breathColor * 0.06;

    // ===========================================================
    // POST-PROCESSING
    // ===========================================================

    // Dissonance vignette
    float vignette = 1.0 - smoothstep(0.3, 1.0, r * (0.8 + u_dissonance * 0.8));
    col *= mix(1.0, vignette, 0.3 + u_dissonance * 0.5);

    // Impact bloom — restrained
    col += vec3(u_impact * 0.35) * smoothstep(0.5, 0.0, r);

    // Coherence peak
    float peak = smoothstep(0.75, 1.0, u_coherence);
    col *= 1.0 + peak * 0.10;

    // Amplitude ambient glow — very faint, preserve the void
    col += u_color * u_amplitude * 0.015;

    // Background
    vec3 bg = vec3(0.008, 0.006, 0.012);
    bg += u_color * 0.015 * exp(-r * 3.0);
    col = max(col, bg);

    // Clamp before gamma so nothing blows out
    col = clamp(col, 0.0, 1.0);

    // Gamma
    col = pow(col, vec3(1.0 / 2.2));

    fragColor = vec4(col, 1.0);
}
