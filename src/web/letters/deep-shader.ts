// The shaders for whoever looks from the side. They have the text of those for the front, with a few pieces in place of
// others. Everything is as on the flat board until the very end. Then a matrix takes it to where one sees it from there,
// with its height above the board as the third number. So the front pays nothing for any of this. A box that stands turned
// comes with other numbers, and as if it was the board itself.
import { NEAREST } from "#board/turn";
import { AWAY, GAPS } from "#engine/shader";
import { SOFT } from "#engine/shape";
import { FINER } from "#web/letters/plan";
import { BOARD_FRAGMENT, BOARD_VERTEX, BOX } from "#web/letters/shader";

/** One more kind of box, and only in here: the sides of a slab. */
const SIDES = 10;

/** This text, with each second piece in place of the first one. All of them have to be in there. */
function rewrite(text: string, pieces: readonly (readonly [from: string, to: string])[]): string {
  return pieces.reduce((all, [from, to]) => {
    if (!all.includes(from)) {
      throw new Error(`The shader for the front doesn't say this any more: ${from}`);
    }
    return all.replaceAll(from, () => to);
  }, text);
}
/** The same, and then more. */
const after = (from: string, more: string): readonly [string, string] => [from, `${from}\n${more}`];

export const DEEP_VERTEX = rewrite(BOARD_VERTEX, [
  // `one`: which entry it is, and whether these are its sides | the first row of its places, whether it's a label, and
  // how high it stands, which is below zero for what is below the board. Whatever lies flat on that comes without. And nobody
  // sees what has gone past the eye.
  after(
    "uniform float uBarPx;",
    `layout(location = 0) in uvec2 one;
uniform mat3 uTurn;
uniform vec3 uFirst;
uniform vec2 uMiddle;
uniform vec3 uEye;
uniform float uRise;
uniform float uLabels;
uniform vec2 uSoft;
uniform vec4 uSide;`,
  ),
  // What lies askew needs a bit more room for its soft edge: at least one pixel of the window.
  [
    `vec4 project(vec2 pt) {
  return vec4(pt / uScreen * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`,
    `float height;
vec4 project(vec2 pt) {
  vec3 at = uTurn * vec3(pt - uMiddle, height) + uFirst;
  return vec4(at.xy / uScreen * vec2(2.0, -2.0), 0.0, at.z);
}
vec2 softAt(vec2 pt) {
  vec3 away = vec3(uTurn[0].z, uTurn[1].z, uTurn[2].z);
  return uSoft * 1.5 * (uFirst.z + dot(away, vec3(pt - uMiddle, height)));
}`,
  ],
  [
    "  int idx = uFrom.x + gl_InstanceID;",
    `  bool isOrdered = uFrom.x < 0;
  int idx = isOrdered ? int(one.x & 0x7fffffffu) : uFrom.x + gl_InstanceID;`,
  ],
  ["int placeId = uFrom.y + ", "int placeId = (isOrdered ? int(one.y & 0xffffu) : uFrom.y) + "],
  [
    "  vec2 side = vec2(gl_VertexID & 1, gl_VertexID >> 1);",
    `  height = isOrdered ? float(int(one.y) >> 17) * scale * uRise : 0.0;
  if (height > uEye.z * ${1 - NEAREST}) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float share = isOrdered && ((one.y >> 16) & 1u) == 1u ? uLabels : 1.0;
  int vertex = min(gl_VertexID, 3);
  vec2 side = vec2(vertex & 1, vertex >> 1);`,
  ],
  // The foot of a slab is as large as its upper face. But it's further away. So in the plane of the face, it's a bit
  // smaller, and nearer to the point below the eye. Of the four sides one sees no more than two, those that are nearer to
  // that point. They are one strip around a corner. The face lies over it and has round corners. So it goes on below it.
  after(
    "    vec4 area = pan.xyxy + vec4(pos, pos + geom.xy) * scale;",
    `    if (isOrdered && (one.x >> 31) == 1u) {
      if (area.z <= clip.x || area.x >= clip.z || area.w <= clip.y || area.y >= clip.w) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
      }
      float nearer = float(paint.w) * scale * uRise / (uEye.z - height);
      vec2 way = mix(vec2(1.0), vec2(-1.0), lessThan(area.xy + area.zw, uEye.xy * 2.0));
      vec2 near = mix(area.zw, area.xy, way * 0.5 + 0.5);
      vec2 far = mix(area.xy, area.zw, way * 0.5 + 0.5);
      int part = gl_VertexID >> 1;
      vec2 at = vec2(part == 2 ? far.x : near.x, part == 0 ? far.y : near.y);
      vec2 soft = way * softAt(at);
      vec2 round = way * min(geom.z * scale, 0.5 * min(area.z - area.x, area.w - area.y));
      vec2 foot = uEye.xy + (at - uEye.xy) / (1.0 + nearer);
      point = (gl_VertexID & 1) == 1
        ? foot + soft * vec2(part == 2 ? 1.0 : -1.0, part == 0 ? 1.0 : -1.0)
        : at + vec2(part == 2 ? soft.x : round.x, part == 0 ? soft.y : round.y);
      vT = vec2(0.0);
      box = area;
      seen = own;
      inside = uSide;
      rim = vec4(0.0);
      sizes = vec4(geom.z * scale, 0.0, place.z, ${SIDES}.0);
      vClamp = vec4(uEye.xy, nearer, 0.0);
      vMeta = ivec4(0, 0, 1, int(last.z));
      gl_Position = project(point);
      return;
    }`,
  ),
  [
    "+ (side * 2.0 - 1.0) * (1.0 - still);",
    "+ (side * 2.0 - 1.0) * softAt(mix(area.xy, area.zw, side));",
  ],
  // Where a slab has no color of its own, its edge says what one sees there, but only from the side.
  after(
    "    sizes = vec4(geom.z * scale, line, place.z, float(paint.z));",
    `    if (paint.w > 0u && inside.a == 0.0) {
      inside = rim;
    }
    inside *= share;
    rim *= share;`,
  ),
  ["log2(max(1e-3, want))", `log2(max(1e-3, want * ${FINER}))`],
  ["  inside = unpackPremul(st.x);", "  inside = unpackPremul(st.x) * share;"],
]);

/**
 * How far one gets on the board with one pixel of the window, to the right and down. And how many pixels of the window
 * one of the board has right here, in some direction.
 */
const NEAR = `vec2 stepX;
vec2 stepY;
float nearIn(vec2 way) {
  return 1.0 / length(vec2(dot(way, stepX), dot(way, stepY)));
}`;
/**
 * The distance to the edge of a box with round corners, below zero inside of it, from this far beside the middle of the
 * box. It counts in pixels of the window, and `by` says how many of those one of the board has there.
 */
const AWAY_FROM = `float awayFrom(vec2 at, vec2 reach, float round, out float by) {
  float corner = min(round, min(reach.x, reach.y));
  vec2 d = abs(at) - reach + corner;
  if (min(d.x, d.y) > 0.0) {
    float far = length(d);
    by = nearIn(d / far * sign(at));
    return (far - corner) * by;
  }
  vec2 near = vec2(nearIn(vec2(1.0, 0.0)), nearIn(vec2(0.0, 1.0)));
  vec2 each = (d - corner) * near;
  by = each.x > each.y ? near.x : near.y;
  return max(each.x, each.y);
}
float away(vec4 area, float round) {
  float by;
  return awayFrom(point - (area.xy + area.zw) * 0.5, (area.zw - area.xy) * 0.5, round, by);
}`;
/**
 * The sides of a slab. From each point of them, the way up ends at the edge of its upper face. How that edge stands there
 * says how light the side is. So around a round corner it changes softly. They go on a bit below the face, and through a
 * faint one, one would see that.
 */
const SIDES_OF = `uniform vec4 uShades;
vec4 sidesOf(vec2 lean, float round) {
  vec2 reach = (box.zw - box.xy) * 0.5;
  vec2 from = point - (box.xy + box.zw) * 0.5;
  vec2 way = vec2(abs(lean.x) < 1e-3 ? 1e-3 : lean.x, abs(lean.y) < 1e-3 ? 1e-3 : lean.y);
  vec2 one = (-reach - from) / way;
  vec2 two = (reach - from) / way;
  float first = max(min(one.x, two.x), min(one.y, two.y));
  float last = min(max(one.x, two.x), max(one.y, two.y));
  float by;
  float outside = awayFrom(from + lean * clamp((first + last) * 0.5, 0.0, 1.0), reach, round, by);
  vec2 at = from + lean * clamp(first, 0.0, 1.0);
  vec2 edge = max(abs(at) - reach + max(min(round, min(reach.x, reach.y)), 1e-2), 0.0);
  vec2 share = edge * edge / max(1e-6, dot(edge, edge));
  float light = share.x * (at.x < 0.0 ? uShades.x : uShades.y) + share.y * (at.y < 0.0 ? uShades.z : uShades.w);
  float beside = much < 1.0 ? clamp(1.0 + awayFrom(from, reach, round, by), 0.0, 1.0) : 1.0;
  return vec4(inside.rgb * light, inside.a) * clamp(0.5 - outside, 0.0, 1.0) * beside;
}`;
export const DEEP_FRAGMENT = rewrite(BOARD_FRAGMENT, [
  // A shadow still counts in pixels of the board.
  [AWAY, [AWAY.replace("float away", "float awayOnBoard"), NEAR, AWAY_FROM, SIDES_OF].join("\n")],
  after(
    "void main() {",
    `  stepX = dFdx(point);
  stepY = dFdy(point);`,
  ),
  // A letter lies askew, and its picture is up to four times as large as one sees it. So each pixel looks at four places.
  [
    "float raw = textureLod(uMask, vec3(uv, float(vMeta.x)), 0.0).r;",
    `vec2 dx = dFdx(vT) * 0.125;
      vec2 dy = dFdy(vT) * 0.125;
      float layer = float(vMeta.x);
      float raw = 0.25 * (
        textureLod(uMask, vec3(clamp(vT + dx + dy * 3.0, vClamp.xy, vClamp.zw), layer), 0.0).r +
        textureLod(uMask, vec3(clamp(vT - dx * 3.0 + dy, vClamp.xy, vClamp.zw), layer), 0.0).r +
        textureLod(uMask, vec3(clamp(vT + dx * 3.0 - dy, vClamp.xy, vClamp.zw), layer), 0.0).r +
        textureLod(uMask, vec3(clamp(vT - dx - dy * 3.0, vClamp.xy, vClamp.zw), layer), 0.0).r);`,
  ],
  // The same for a dot and for a box as from the front, with distances in pixels of the window. A gap in an edge begins and
  // ends softly here, because it lies askew.
  [
    "clamp(0.5 + sizes.x * 0.5 - length(off), 0.0, 1.0)",
    "clamp(0.5 + (sizes.x * 0.5 - length(off)) * nearIn(off / max(length(off), 1e-3)), 0.0, 1.0)",
  ],
  [
    BOX,
    `    float by;
    float outside = awayFrom(here - size * 0.5, size * 0.5, sizes.x, by);
    float sort = mod(sizes.w, ${GAPS}.0);
    if (sort == ${SIDES}.0) {
      color = sidesOf((point - vClamp.xy) * vClamp.z, sizes.x);
    } else if (sort == ${SOFT}.0) {
      float far = pow(clamp(1.0 + awayOnBoard(box, sizes.x) / sizes.y, 0.0, 1.0), 0.625);
      color = inside * (1.0 - pow(1.0 - inside.a, 1.0 - far)) / inside.a;
    } else {
      float covered = sizes.y > 0.0 ? clamp(0.5 + outside + sizes.y * by, 0.0, 1.0) : 0.0;
      if (sizes.w > ${GAPS - 0.5}) {
        float dash = max(1.0, sizes.y) * 2.0;
        vec2 straight = step(vec2(sizes.x), min(here, size - here));
        float beside = abs(mod(here.x + here.y + dash * 0.5, dash * 2.0) - dash) - dash * 0.5;
        float gap = 0.5 + beside / length(vec2(stepX.x + stepX.y, stepY.x + stepY.y));
        covered *= 1.0 - max(straight.x, straight.y) * clamp(gap, 0.0, 1.0);
      }
      if (sort == 2.0) {
        vec2 slope = vec2(size.y, size.x) / length(size);
        float down = abs(dot(here, vec2(slope.x, -slope.y))) - sizes.y * 0.5;
        float up = abs(dot(vec2(size.x - here.x, here.y), vec2(slope.x, -slope.y))) - sizes.y * 0.5;
        float far = min(down * nearIn(vec2(slope.x, -slope.y)), up * nearIn(slope));
        covered = max(covered, clamp(0.5 - far, 0.0, 1.0));
      } else if (sort == 5.0) {
        vec2 a = size * vec2(0.24, 0.53);
        vec2 b = size * vec2(0.43, 0.72);
        vec2 c = size * vec2(0.77, 0.31);
        vec2 ab = b - a;
        vec2 bc = c - b;
        vec2 o1 = here - a - ab * clamp(dot(here - a, ab) / dot(ab, ab), 0.0, 1.0);
        vec2 o2 = here - b - bc * clamp(dot(here - b, bc) / dot(bc, bc), 0.0, 1.0);
        float f1 = (length(o1) - sizes.y * 0.5) * nearIn(o1 / max(length(o1), 1e-3));
        float f2 = (length(o2) - sizes.y * 0.5) * nearIn(o2 / max(length(o2), 1e-3));
        covered = clamp(0.5 - min(f1, f2), 0.0, 1.0);
      }
      color = (rim * covered + inside * (1.0 - rim.a * covered)) * clamp(0.5 - outside, 0.0, 1.0);
    }`,
  ],
]);
