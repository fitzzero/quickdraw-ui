// How a shape becomes pixels. One program draws all of them: boxes, pictures, and boxes with a cross.
// The math stays plain, because the same lines have to work in Metal.
//
// A box comes in pixels of the page. Its row in the table says where that is on the screen, and how
// big. At rest, all edges stand on whole pixels, as in a browser.

import { TIE } from "#engine/places";

/** A kind has four bits. So this is what a painter adds to it for a dotted edge. */
export const GAPS = 16;

/** Four floats, two whole numbers with a sign, or a color. */
export type Holds = "floats" | "halves" | "color";
/** What a painter runs on the graphics card. */
export interface Program {
  readonly vertex: string;
  readonly fragment: string;
  /**
   * More that it reads for each shape, from the seventh input on: at which byte, and what that is. A shape has 40 bytes, so
   * everything from there on belongs to the one behind it.
   */
  readonly inputs?: readonly (readonly [byte: number, holds: Holds])[];
  /** It also draws everything that this one does. So whoever has it needn't wait for the other one. */
  readonly covers?: Program;
}

/** What another program adds to the first half of this one. */
interface More {
  readonly declares: string;
  /** What it works out for a shape. It can set `reach`, by which the shape gets larger on all sides. */
  readonly does: string;
}
/** Places the four corners of a shape. While it moves, its soft edge needs one pixel more. */
export const vertexWith = ({ declares, does }: More): string => `#version 300 es
precision highp float;
layout(location = 0) in vec4 shape;
layout(location = 1) in uvec2 from;
layout(location = 2) in uvec2 kind;
layout(location = 3) in uvec2 more;
layout(location = 4) in vec4 fill;
layout(location = 5) in vec4 edge;
uniform highp sampler2D places;
uniform vec2 screen;
const float HALF = ${0.5 + TIE};
out vec2 point;
flat out vec4 box;
flat out vec4 seen;
flat out vec4 piece;
flat out vec4 inside;
flat out vec4 rim;
flat out vec4 sizes;
flat out float much;
vec4 light(vec4 color) {
  return vec4(color.abg * color.r, color.r);
}
${declares}
void main() {
  uint what = kind.y & 15u;
  vec4 place = texelFetch(places, ivec2(0, kind.x), 0);
  seen = texelFetch(places, ivec2(1, kind.x), 0);
  vec4 last = texelFetch(places, ivec2(2, kind.x), 0);
  much = last.x;
  float scale = abs(place.w);
  float still = step(0.0, place.w);
  box = place.xyxy + vec4(shape.xy, shape.xy + shape.zw) * scale;
  piece = vec4(from, more);
  if (still == 1.0) {
    seen = floor(seen + HALF);
    box = floor(box + HALF);
    if (what == 1u) {
      box.zw = box.xy + floor(shape.zw * scale + 0.5);
    }
  }
  // The top bit of a line says that it's dotted. No picture is so high that it has that bit.
  vec2 edges = vec2(more.x, more.y & 0x7fffu) / 16.0 * scale;
  sizes = vec4(edges, place.z, float(what) + (more.y > 0x7fffu ? ${GAPS}.0 : 0.0));
  inside = light(fill);
  rim = light(edge);
  vec2 reach = vec2(1.0 - still);
  ${does}
  vec2 side = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 corner = mix(box.xy, box.zw, side) + (side * 2.0 - 1.0) * reach;
  // What cuts off the place around it does so here as well. Its own corners stay where they are.
  vec4 most = seen;
  if (last.z > 0.0) {
    vec4 around = texelFetch(places, ivec2(1, int(last.z)), 0);
    around = still == 1.0 ? floor(around + HALF) : around;
    most = vec4(max(seen.xy, around.xy), min(seen.zw, around.zw));
    // For its round corners, each pixel has to look there. Hardly any shape needs that, so its row comes along with how much one sees.
    much += texelFetch(places, ivec2(0, int(last.z)), 0).z > 0.0 ? last.z * 2.0 : 0.0;
  }
  point = clamp(corner, most.xy, max(most.xy, most.zw));
  gl_Position = vec4(point / screen * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;
export const VERTEX = vertexWith({ declares: "", does: "" });

/** Distance to the edge of a box with round corners, below zero inside of it. */
export const AWAY = `float away(vec4 area, float round) {
  vec2 reach = (area.zw - area.xy) * 0.5;
  float corner = min(round, min(reach.x, reach.y));
  vec2 d = abs(point - (area.xy + area.zw) * 0.5) - reach + corner;
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - corner;
}`;

/** A cross from corner to corner, as thick as the edge. */
export const CROSS = `    if (sort == 2.0) {
      vec2 slope = vec2(size.y, size.x) / length(size);
      float down = abs(dot(here, vec2(slope.x, -slope.y)));
      float up = abs(dot(vec2(size.x - here.x, here.y), vec2(slope.x, -slope.y)));
      covered = max(covered, clamp(sizes.y * 0.5 + 0.5 - min(down, up), 0.0, 1.0));
    }`;
/**
 * Colors a filled box, its inside edge, and an optional cross from corner to corner. `sizes.w` is its kind, and with
 * `GAPS` on top of that, the edge has gaps, but not at its corners. A soft one has all of its color so far inside of its
 * edge as its line says. Toward the edge it gets weaker, first quickly and then slowly.
 */
export const BOX = `    float outside = away(box, sizes.x);
    float sort = mod(sizes.w, ${GAPS}.0);
    if (sort == 3.0) {
      float far = pow(clamp(1.0 + outside / sizes.y, 0.0, 1.0), 0.625);
      color = inside * (1.0 - pow(1.0 - inside.a, 1.0 - far)) / inside.a;
    } else {
    float covered = sizes.y > 0.0 ? clamp(0.5 + outside + sizes.y, 0.0, 1.0) : 0.0;
    if (sizes.w > ${GAPS - 0.5}) {
      float dot = max(1.0, sizes.y) * 2.0;
      vec2 straight = step(vec2(sizes.x), min(here, size - here));
      covered *= 1.0 - max(straight.x, straight.y) * step(dot, mod(here.x + here.y, dot * 2.0));
    }
${CROSS}
    color = (rim * covered + inside * (1.0 - rim.a * covered)) * clamp(0.5 - outside, 0.0, 1.0);
    }`;

const CORNERS = `  if (sizes.z > 0.0) {
    color *= clamp(0.5 - away(seen, sizes.z), 0.0, 1.0);
  }`;
/** Clips a pixel to the round corners of `seen`, and lets only so much of it be seen as its place says. */
export const CLIP = `${CORNERS}
  color *= much;`;
/** The same on a page, where what code draws also ends at the round corners of the place around it. */
export const CLIPS = `${CORNERS}
  float part = much;
  if (much > 1.5) {
    int row = int(much * 0.5);
    part -= float(row) * 2.0;
    vec4 its = texelFetch(places, ivec2(0, row), 0);
    vec4 around = texelFetch(places, ivec2(1, row), 0);
    color *= clamp(0.5 - away(its.w > 0.0 ? floor(around + ${0.5 + TIE}) : around, its.z), 0.0, 1.0);
  }
  color *= part;`;

/** What a pixel knows of its shape. */
export const HEAD = `#version 300 es
precision highp float;
in vec2 point;
flat in vec4 box;
flat in vec4 seen;
flat in vec4 piece;
flat in vec4 inside;
flat in vec4 rim;
flat in vec4 sizes;
flat in float much;
uniform highp sampler2D store;
uniform highp sampler2D places;
out vec4 color;
${AWAY}`;

/**
 * Colors a pixel by how much of it the shape covers. `away` is the distance to the edge of a box
 * with round corners, below zero inside of it.
 */
export const FRAGMENT = `${HEAD}
void main() {
  vec2 size = box.zw - box.xy;
  vec2 here = point - box.xy;
  if (sizes.w == 1.0) {
    if (size == piece.zw) {
      color = texelFetch(store, ivec2(piece.xy + here), 0);
    } else {
      vec2 at = clamp(piece.xy + here / size * piece.zw, piece.xy + 0.5, piece.xy + piece.zw - 0.5);
      color = textureLod(store, at / vec2(textureSize(store, 0)), 0.0);
    }
    if (rim.a > 0.0) {
      color = inside * (rim.a > 0.75 ? 1.0 - color.r : color.r);
    }
  } else {
${BOX}
  }
${CLIPS}
}`;
/** All that the bones need. */
export const PLAIN: Program = { vertex: VERTEX, fragment: FRAGMENT };
