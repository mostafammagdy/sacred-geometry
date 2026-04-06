#version 300 es
precision highp float;

// Fullscreen quad — 4 vertices, triangle strip, no VBO needed
// gl_VertexID: 0→(-1,-1) 1→(1,-1) 2→(-1,1) 3→(1,1)
out vec2 v_uv;

void main() {
    float x = float((gl_VertexID & 1) * 2 - 1);
    float y = float((gl_VertexID >> 1) * 2 - 1);
    v_uv = vec2(x, y) * 0.5 + 0.5;
    gl_Position = vec4(x, y, 0.0, 1.0);
}
