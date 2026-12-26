// One rounded box per instance. The math stays plain, because the same lines have
// to work in Metal.

/** Places the four corners of a box, one pixel further out: the soft edge needs room. */
export const VERTEX = `#version 300 es
layout(location = 0) in vec4 rect;
layout(location = 1) in float radius;
layout(location = 2) in vec4 color;
uniform vec2 view;
out vec2 point;
flat out vec4 box;
flat out float corner;
flat out vec4 paint;
void main() {
  vec2 side = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  point = rect.xy + side * rect.zw + side * 2.0 - 1.0;
  box = rect;
  corner = radius;
  paint = color;
  gl_Position = vec4(point.x / view.x * 2.0 - 1.0, 1.0 - point.y / view.y * 2.0, 0.0, 1.0);
}`;

/**
 * Colors a pixel by how much of it the box covers. `outside` is the distance to the
 * box's edge, below zero inside. `pixel` is the width of one pixel in the box's units.
 */
export const FRAGMENT = `#version 300 es
precision highp float;
in vec2 point;
flat in vec4 box;
flat in float corner;
flat in vec4 paint;
out vec4 result;
float roundBox(vec2 p, vec2 reach, float r) {
  vec2 q = abs(p) - reach + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  vec2 reach = box.zw * 0.5;
  float r = min(corner, min(reach.x, reach.y));
  float outside = roundBox(point - box.xy - reach, reach, r);
  float pixel = fwidth(point.x);
  float alpha = paint.a * clamp(0.5 - outside / pixel, 0.0, 1.0);
  result = vec4(paint.rgb * alpha, alpha);
}`;
