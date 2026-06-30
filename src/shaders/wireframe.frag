#version 300 es
precision highp float;

in float v_glow;
in vec3 v_color;
flat in int v_mode; // 0 = edge, 1 = point, 2 = face
in float v_edge;    // edge quad: -1 to +1 across width

uniform float u_harmonicity; // 0–1: noisy → pure tone

out vec4 fragColor;

void main() {
    // ── Face triangle: transparent fill, clarity from harmonicity ──
    if (v_mode == 2) {
        // Pure tones → sharp glass (clarity→1), noise → foggy (clarity→0.5)
        float clarity = 0.5 + u_harmonicity * 0.5;
        float faceAlpha = (0.04 + v_glow * 0.10) * clarity;
        vec3 faceColor = v_color * (0.12 + v_glow * 0.35) * clarity;
        fragColor = vec4(faceColor, faceAlpha);
        return;
    }

    // ── Point jewel: soft circle with glow halo ──
    if (v_mode == 1) {
        float intensity = 0.18 + v_glow * 0.42;
        float alpha = 0.35 + v_glow * 0.45;
        vec2 pc = gl_PointCoord * 2.0 - 1.0;
        float dist = dot(pc, pc);
        float pointMask = 1.0 - smoothstep(0.4, 1.0, dist);
        fragColor = vec4(v_color * intensity, alpha * pointMask);
        return;
    }

    // ── Edge quad: bright line with soft feathered edges ──
    float intensity = 0.30 + v_glow * 0.70;
    float alpha = 0.50 + v_glow * 0.50;
    // Soft falloff: 1.0 at center, fades to 0 at edges
    float edgeDist = abs(v_edge);
    float edgeSoft = 1.0 - smoothstep(0.4, 1.0, edgeDist);
    fragColor = vec4(v_color * intensity, alpha * edgeSoft);
}
