#version 300 es
precision highp float;

// Per-vertex attributes
layout(location = 0) in vec3 a_position;
layout(location = 1) in float a_glow;
layout(location = 2) in vec3 a_color;
// For quad-line rendering: second endpoint + side offset
layout(location = 3) in vec3 a_posB;
layout(location = 4) in float a_side; // -1 or +1 (edge), 0 (point), 2 (face)

// Uniforms
uniform mat4 u_mvp;
uniform vec2 u_resolution;
uniform float u_pointSize;
uniform float u_lineWidth; // screen-space half-width in pixels

// Varyings to fragment
out float v_glow;
out vec3 v_color;
flat out int v_mode; // 0 = edge, 1 = point, 2 = face
out float v_edge;    // edge quad: -1 to +1 across width (for soft falloff)

void main() {
    v_glow = a_glow;
    v_color = a_color;

    v_edge = 0.0;

    // Face triangle vertex — straight MVP transform
    if (a_side > 1.5) {
        v_mode = 2;
        gl_Position = u_mvp * vec4(a_position, 1.0);
        return;
    }

    // For GL_POINTS draw call (a_posB = 0,0,0 and a_side = 0)
    if (a_side > -0.5 && a_side < 0.5) {
        v_mode = 1;
        gl_Position = u_mvp * vec4(a_position, 1.0);
        gl_PointSize = u_pointSize * (0.5 + a_glow * 0.5);
        return;
    }

    // Edge quad (a_side is -1 or +1)
    v_mode = 0;
    v_edge = a_side; // interpolates across quad width for soft falloff

    // Quad-line rendering: expand edge into screen-space thick line
    vec4 clipA = u_mvp * vec4(a_position, 1.0);
    vec4 clipB = u_mvp * vec4(a_posB, 1.0);

    // NDC positions
    vec2 ndcA = clipA.xy / clipA.w;
    vec2 ndcB = clipB.xy / clipB.w;

    // Screen-space direction and perpendicular
    vec2 dir = normalize(ndcB - ndcA);
    vec2 perp = vec2(-dir.y, dir.x);

    // Offset in NDC: lineWidth pixels → NDC
    vec2 offset = perp * (u_lineWidth / u_resolution) * 2.0 * a_side;

    gl_Position = clipA + vec4(offset, 0.0, 0.0);
    gl_PointSize = 1.0;
}
