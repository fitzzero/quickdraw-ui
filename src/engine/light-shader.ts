// How light and glass become pixels: what goes from point to point, what lies between two edges, and lines through many
// points. They have a program of their own, beside the one that draws the boxes of a page. A painter in software goes
// through a whole program for each pixel, so with one for both, every box would take twice as long. And an app that has
// none of this doesn't load it.
//
// All of it happens in the window. The points of a shape go there first, along with whatever they're on, and only then
// they get thick. So a line is as sharp on something that leans as beside it. The math stays plain, because the same
// lines have to work in Metal.
//
// An app downloads these texts as they are here, with every word in them. So what there is to say about them stands above them.
import { NEAREST, TIE } from "#engine/places";
import { BRIGHT, DARK, DARKEST, FALLS, REACHES, SHINES, SPOT } from "#engine/round";
import { GAPS, type Program } from "#engine/shader";
import { GLOW, LINK, MORE, PARTS, SHAPE, SHEET } from "#engine/shape";

/** A sheet is drawn so many pixels of the screen beyond its edges, or they couldn't end softly. */
const BEYOND = 4;

/** Through the camera of its place, if that has one: where one sees both points of a shape on the page. */
const SEEN_BY = `vec4 seenBy(int eye, vec4 at, ivec2 away) {
  if (eye == 0) {
    return at;
  }
  vec2 z = vec2(away) / ${PARTS}.0;
  mat3x4 camera = mat3x4(numbers(eye, 0), numbers(eye, 1), numbers(eye, 2));
  vec3 one = vec4(at.xy, z.x, 1.0) * camera;
  vec3 other = vec4(at.zw, z.y, 1.0) * camera;
  return vec4(one.xy / max(one.z, ${NEAREST}), other.xy / max(other.z, ${NEAREST}));
}`;
/**
 * Places the four corners of a shape.
 *
 * - `looks` says how much one sees of it, how round its corners are, and how round those of the place around it.
 * - Whatever has come toward the hand takes all of this along, by `pose`. What cuts that off lies flat in the window: `cut`. And
 *   `back` is the way back from there, for what cuts it off on the thing itself: its own box, `seen`, and the place around it, `wide`.
 * - In `one` stand the two corners of a sheet on the left, the upper one first, and in `two` both on the right. From its back, they go
 *   around the other way.
 * - The own two points of a link stand behind it, and here those before and after them. So they change places.
 * - Light covers nothing, and only adds to what is there. A soft shadow does cover that.
 * - `sizes.y` says how far a line shines. Below zero, that's how round it is, because nothing is both.
 */
const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 shape;
layout(location = 2) in uvec2 kind;
layout(location = 3) in uvec2 more;
layout(location = 4) in vec4 fill;
layout(location = 5) in vec4 edge;
layout(location = 6) in vec4 behind;
layout(location = 7) in ivec2 deep;
layout(location = 8) in ivec2 deeper;
uniform highp sampler2D places;
uniform vec2 screen;
const float HALF = ${0.5 + TIE};
out vec2 point;
flat out vec4 one;
flat out vec4 two;
flat out vec4 inside;
flat out vec4 rim;
flat out vec4 sizes;
flat out vec4 seen;
flat out vec4 cut;
flat out vec4 wide;
flat out vec3 looks;
flat out mat3 back;
vec4 light(vec4 color, float covers) {
  return vec4(color.abg * color.r, color.r * covers);
}
vec2 unit(vec2 way) {
  float far = length(way);
  return far > 0.0001 ? way / far : vec2(0.0);
}
float crossed(vec2 a, vec2 b) {
  return a.x * b.y - a.y * b.x;
}
vec4 numbers(int row, int part) {
  return texelFetch(places, ivec2(part, row), 0);
}
${SEEN_BY}
vec2 inWindow(vec2 at, vec4 place, mat3 pose) {
  vec3 to = vec3(place.xy + at * abs(place.w), 1.0) * pose;
  return to.xy / to.z;
}
void main() {
  uint what = kind.y & 15u;
  gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
  if (what == ${MORE}u) {
    return;
  }
  vec4 place = numbers(int(kind.x), 0);
  seen = numbers(int(kind.x), 1);
  vec4 last = numbers(int(kind.x), 2);
  looks = vec3(last.x, place.z, last.z > 0.0 ? numbers(int(last.z), 0).z : 0.0);
  mat3 pose = mat3(1.0);
  cut = vec4(-1.0, -1.0, screen + 1.0);
  int leans = int(last.y);
  if (leans > 0) {
    pose = mat3(numbers(leans, 0).xyz, numbers(leans, 1).xyz, numbers(leans, 2).xyz);
    cut = numbers(leans + 1, 0);
  }
  back = mat3(cross(pose[1], pose[2]), cross(pose[2], pose[0]), cross(pose[0], pose[1]));
  wide = last.z > 0.0 ? numbers(int(last.z), 1) : vec4(-99999.0, -99999.0, 99999.0, 99999.0);
  if (place.w > 0.0) {
    place.xy = floor(place.xy + HALF);
    seen = floor(seen + HALF);
    cut = floor(cut + HALF);
    wide = floor(wide + HALF);
  }
  one = seenBy(int(last.w), shape, deep);
  two = seenBy(int(last.w), behind, deeper);
  one = vec4(inWindow(one.xy, place, pose), inWindow(one.zw, place, pose));
  two = vec4(inWindow(two.xy, place, pose), inWindow(two.zw, place, pose));
  vec2 side = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 ends = side * 2.0 - 1.0;
  float scale = abs(place.w);
  if (what == ${SHEET}u) {
    float turn = crossed(two.xy - one.xy, one.zw - one.xy) + crossed(two.zw - two.xy, one.zw - two.xy);
    if (turn <= 0.0 && (more.x & 4u) != 0u) {
      return;
    }
    float covers = float(more.x >> 8u) / 255.0;
    inside = light(fill, covers);
    rim = light(edge, covers);
    sizes = vec4(float(more.x & 3u), float(more.y) / 255.0, scale, float(what));
    vec4 own = side.x < 0.5 ? one : two;
    vec2 along = side.y < 0.5 ? two.xy - one.xy : two.zw - one.zw;
    float isEnd = float((more.x >> uint(gl_VertexID & 1)) & 1u);
    point = mix(own.xy, own.zw, side.y);
    point += (unit(own.zw - own.xy) * ends.y + unit(along) * ends.x * isEnd) * ${BEYOND}.0;
  } else {
    if (what == ${LINK}u) {
      vec4 around = vec4(one.xy, two.zw);
      one = vec4(two.xy, one.zw);
      two = around;
    }
    bool shines = what == ${GLOW}u;
    float glow = shines ? float(more.y & 0x7fffu) / 16.0 * scale : 0.0;
    float covers = shines ? float(more.x) / 255.0 : 1.0;
    inside = light(fill, covers);
    rim = light(edge, covers);
    float other = shines ? glow : float(more.y) / -255.0;
    sizes = vec4(shines ? 0.0 : float(more.x) / 16.0 * scale, other, scale, float(what));
    sizes.w += more.y > 0x7fffu ? ${GAPS}.0 : 0.0;
    vec2 way = unit(one.zw - one.xy);
    way = way == vec2(0.0) ? vec2(1.0, 0.0) : way;
    float reach = max(max(sizes.x, 1.0) * 0.5 + 1.0, glow);
    point = mix(one.xy, one.zw, side.x) + (way * ends.x + vec2(-way.y, way.x) * ends.y) * reach;
  }
  gl_Position = vec4(point / screen * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

// --- lines, in pixels of the screen

/** From the nearest point of the way between two others to here. */
const BESIDE = `vec2 beside(vec2 at, vec2 from, vec2 to) {
  vec2 way = to - from;
  float far = dot(way, way);
  return at - from - way * (far > 0.0 ? clamp(dot(at - from, way) / far, 0.0, 1.0) : 0.0);
}`;
/** How much of a pixel a line covers whose middle is so far away. */
const COVERED = `float covered(float far) {
  return clamp(0.5 + max(sizes.x, 1.0) * 0.5 - far, 0.0, 1.0);
}`;
/** Two pieces meet at the middle point. Beyond the line that halves their angle, a pixel belongs to the second one. */
const PAST = `float past(vec2 at, vec2 before, vec2 middle, vec2 after) {
  vec2 way = unit(middle - before) + unit(after - middle);
  way = dot(way, way) > 0.000001 ? way : vec2(before.y - middle.y, middle.x - before.x);
  return dot(at - middle, way);
}`;
/** What two pieces cover of a pixel together. When it lies between them, that's more than each of them does. */
const BOTH = `float both(float own, vec2 way, float other, vec2 its) {
  float alike = clamp(1.0 + dot(unit(way), unit(its)), 0.0, 1.0);
  return own + other - mix(max(0.0, own + other - 1.0), min(own, other), alike);
}`;
/** A piece of a line leaves to its neighbors what is theirs, and takes along what they cover on its own side of a bend. */
const LINKED = `float linked(vec2 at, float own) {
  vec2 way = beside(at, one.xy, one.zw);
  vec2 its = beside(at, two.xy, one.xy);
  float other = two.xy == one.xy ? 0.0 : covered(length(its));
  if (other > 0.0) {
    own = past(at, two.xy, one.xy, one.zw) < 0.0 ? 0.0 : both(own, way, other, its);
  }
  its = beside(at, one.zw, two.zw);
  other = two.zw == one.zw ? 0.0 : covered(length(its));
  if (other > 0.0 && own > 0.0) {
    own = past(at, one.xy, one.zw, two.zw) < 0.0 ? both(own, way, other, its) : 0.0;
  }
  return own;
}`;
/** All the light that falls here from a piece of a line. It adds up with that of the other pieces, at any angle. */
const SHONE = `float shone(float down, float off, float far) {
  float reach = sizes.y * sizes.y;
  float high = max(reach - off * off, 0.0);
  float end = sqrt(high);
  vec2 ends = clamp(vec2(-down, far - down), -end, end);
  vec2 twice = ends * ends;
  vec2 sum = ends * (high * high - twice * (high * 2.0 / 3.0 - twice * 0.2));
  return (sum.y - sum.x) * 0.9375 / (reach * reach * sizes.y);
}`;
/** How much of a line, or of its light, is here. And how far that is on the way to its other end. */
const LINE_AT = `vec2 lineAt(vec2 at) {
  float far = length(one.zw - one.xy);
  vec2 way = far > 0.0 ? (one.zw - one.xy) / far : vec2(1.0, 0.0);
  float down = dot(at - one.xy, way);
  float off = crossed(way, at - one.xy);
  float near = clamp(down, 0.0, far);
  float away = length(vec2(down - near, off));
  float part = far > 0.0 ? near / far : 0.0;
  if (sizes.w > ${GAPS}.5) {
    return vec2(shone(down, off, far), part);
  }
  if (sizes.y > 0.0) {
    float shine = max(1.0 - away * away / (sizes.y * sizes.y), 0.0);
    return vec2(shine * shine, part);
  }
  float own = covered(away);
  own = own > 0.0 && sizes.w == ${LINK}.0 ? linked(at, own) : own;
  return vec2(own * min(sizes.x, 1.0), part);
}`;

// --- sheets

/** How far beyond an edge that goes this way, in pixels of the screen. */
const BEYOND_EDGE = `float beyond(vec2 at, vec2 from, vec2 to) {
  vec2 way = to - from;
  return crossed(at - from, way) / max(length(way), 0.0001);
}`;
/**
 * How much of a sheet is here, how far down that is between its two edges, and how close to one of its sides. Where it goes on in the
 * next one, it has no side. Its color goes from the upper edge to the lower one, also when those have other directions.
 */
const SHEET_AT = `vec3 sheetAt(vec2 at) {
  vec2 a = one.xy;
  vec2 b = two.xy;
  vec2 c = two.zw;
  vec2 d = one.zw;
  float turn = crossed(b - a, d - a) + crossed(c - b, d - b) < 0.0 ? -1.0 : 1.0;
  vec4 far = vec4(beyond(at, a, b), beyond(at, c, d), beyond(at, d, a), beyond(at, b, c)) * turn;
  far.z = mod(sizes.x, 2.0) > 0.5 ? far.z : -9999.0;
  far.w = sizes.x > 1.5 ? far.w : -9999.0;
  vec4 covers = clamp(0.5 - far, 0.0, 1.0);
  vec2 body = max(covers.xz + covers.yw - 1.0, 0.0);
  float near = max(max(far.x, far.y), max(far.z, far.w));
  vec2 e = b - a;
  vec2 f = d - a;
  vec2 g = a - b + c - d;
  vec2 h = at - a;
  float twice = crossed(g, f);
  float once = crossed(e, f) + crossed(h, g);
  float none = crossed(h, e);
  once = abs(once) > 0.0001 ? once : 0.0001;
  float part = -none / once;
  if (abs(twice) > 0.001 * abs(once)) {
    float root = sqrt(max(once * once - 4.0 * none * twice, 0.0));
    vec2 parts = vec2(-once - root, root - once) / (2.0 * twice);
    part = abs(parts.x - 0.5) < abs(parts.y - 0.5) ? parts.x : parts.y;
  }
  return vec3(body.x * body.y, clamp(part, 0.0, 1.0), clamp(sizes.z + 0.5 + near, 0.0, 1.0));
}`;

/** Light falls on something round: along a tube, it's the same everywhere. `src/engine/round.ts` has the numbers. */
const ROUNDED = `vec4 rounded(vec4 ink, vec2 at) {
  vec2 way = unit(one.zw - one.xy);
  vec2 from = at - one.xy;
  from = (from - way * dot(from, way)) * 2.0 / max(sizes.x, 1.0) - vec2(${SPOT.join(", ")});
  float far = dot(from, from);
  float shine = max(1.0 - far / ${REACHES ** 2}, 0.0);
  vec3 lit = ink.rgb * mix(1.0, max(${BRIGHT} - ${FALLS} * far, ${DARK}), -sizes.y);
  return vec4(min(lit - ink.a * ${SHINES} * sizes.y * shine * shine, ink.a), ink.a);
}`;

/** All that a pixel can ask for. */
const ASKED = [BESIDE, COVERED, PAST, BOTH, LINKED, SHONE, LINE_AT, BEYOND_EDGE, SHEET_AT, ROUNDED];
/**
 * Colors a pixel.
 *
 * - Two neighbors have to ask about the very same point, or a joint would get a hole now and then. So `at` is a whole one.
 * - The pieces of a shadow lie on each other where they meet. By `DARKEST`, that's as dark there as with one piece for all of them.
 * - What is dark has few steps from one color to the next, and one sees each of them. A bit of `grain` hides that.
 */
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 point;
flat in vec4 one;
flat in vec4 two;
flat in vec4 inside;
flat in vec4 rim;
flat in vec4 sizes;
flat in vec4 seen;
flat in vec4 cut;
flat in vec4 wide;
flat in vec3 looks;
flat in mat3 back;
out vec4 color;
vec2 unit(vec2 way) {
  float far = length(way);
  return far > 0.0 ? way / far : vec2(0.0);
}
float crossed(vec2 a, vec2 b) {
  return a.x * b.y - a.y * b.x;
}
${ASKED.join("\n")}
float outside(vec2 at, vec4 area, float round) {
  vec2 reach = (area.zw - area.xy) * 0.5;
  float corner = min(round, min(reach.x, reach.y));
  vec2 d = abs(at - (area.xy + area.zw) * 0.5) - reach + corner;
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - corner;
}
float within(vec2 at, vec4 area) {
  vec2 far = clamp(min(at - area.xy, area.zw - at) + 0.5, 0.0, 1.0);
  return far.x * far.y;
}
void main() {
  vec2 at = floor(point) + 0.5;
  if (sizes.w == ${SHEET}.0) {
    vec3 sheet = sheetAt(at);
    color = mix(inside, rim, sheet.y);
    color.rgb += color.rgb * sizes.y * sheet.z;
    color *= sheet.x;
  } else {
    vec2 line = lineAt(at);
    color = mix(inside, rim, line.y);
    if (sizes.y > 0.0 && color.a > 0.0) {
      line.x = (1.0 - pow(1.0 - min(color.a, ${DARKEST}), line.x)) / color.a;
    }
    color = (sizes.y < 0.0 ? rounded(color, at) : color) * line.x;
  }
  float grain = fract(52.9829189 * fract(dot(at + one.xy * 7.0, vec2(0.06711056, 0.00583715))));
  color.rgb += (grain - 0.5) / 255.0 * step(0.0005, max(color.r, max(color.g, color.b)));
  vec3 lies = back * vec3(at, 1.0);
  lies /= lies.z;
  float own = clamp(0.5 - outside(lies.xy, seen, looks.y), 0.0, 1.0);
  own *= looks.z > 0.0 ? clamp(0.5 - outside(lies.xy, wide, looks.z), 0.0, 1.0) : within(lies.xy, wide);
  color *= own * within(at, cut) * looks.x;
}`;

/** Draws beams, sheets and lines, whatever draws the boxes around them. */
export const LIGHT: Program = {
  vertex: VERTEX,
  fragment: FRAGMENT,
  inputs: [
    [SHAPE * 4, "floats"],
    [4 * 4, "halves"],
    [(SHAPE + 4) * 4, "halves"],
  ],
};
