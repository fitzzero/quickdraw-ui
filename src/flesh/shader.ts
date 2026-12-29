// The program for a page with flesh. It knows all that a page in the bones needs, and beside that boxes whose
// colors run, with a shadow or light around them, and what a page lies on. A box is one shape with all of that, so a
// graphics card goes over each pixel once. A painter in software goes through the whole program for every pixel,
// whatever it is. So this says each thing once, for all kinds.
import { CLIP, CROSS, HEAD, type Program, ROUNDED, vertexWith } from "#engine/shader";
import { ASIDE, MORE, PICTURE, SHAPE } from "#engine/shape";
import { ENDS, FADED, FAR, FAR_REACH, GROUND, RICH, SHADE, WET } from "#flesh/numbers";

/** From here on, a shape's numbers belong to the one behind it, which holds the rest of a box. */
const NEXT = SHAPE * 4;
/** Two numbers count in sixteenths of a pixel. They can be below zero. */
const HALOS = 16;

/**
 * A blur is a sum over the whole box, for each pixel. Two short formulas come close to it, and what they need of the box
 * is worked out here, once for each corner. While the blur is large beside the box, the one for square corners is right,
 * for a box that is smaller by what its round corners lack. Else it's a matter of how far away the box is, whose
 * corners are rounder than they were (after Raph Levien, "Blurred rounded rectangles"). An end that is round already
 * draws back a little instead. For the looks in garden/, that's within 2 of 100 of a real blur, and for any other box
 * within 5.
 */
const BLUR = `void prepare(vec2 around, float round, float blur) {
  float wide = max(blur * 0.5, 0.4);
  float low = min(around.x, around.y);
  float slim = low / max(around.x, around.y);
  vec2 isLong = step(around.yx, around);
  float corner = min(round, low);
  float norm = 0.0;
  if (min(corner, low * 0.5) < wide * 0.9) {
    around -= 0.2146 * corner * corner * mix(vec2(0.5 * slim), vec2(1.0 - 0.5 * slim), isLong) / around.yx;
    corner = -1.0;
  } else {
    float wanted = length(vec2(corner, wide * 2.121));
    float back = 0.44 * wide * wide / low * clamp((wanted - low) / (wanted - corner), 0.0, 1.0);
    vec2 ends = exp(-around * around / (2.0 * wide * wide));
    around -= mix(vec2(back * slim), vec2(back + 0.566 * wide * abs(ends.x - ends.y)), isLong);
    corner = min(wanted, low);
    norm = (exp2(0.5 * min(length(vec2(min(round, low), wide * 1.556)), low) / corner) - 1.189207) / 0.225006;
  }
  soft = vec4(around, corner, norm);
  lies.y = 0.707107 / wide;
}`;

/**
 * The colors of a fill run as in a CSS gradient: with less of a color one sees, less of it comes along. Those of an edge
 * run as in an SVG, where a color and how much one sees of it go apart. That's how the twin draws them.
 */
const VERTEX = vertexWith({
  declares: `layout(location = 6) in vec4 fillVia;
layout(location = 7) in vec4 fillTo;
layout(location = 8) in vec4 edgeVia;
layout(location = 9) in vec4 edgeTo;
layout(location = 10) in ivec2 falls;
layout(location = 11) in ivec2 grows;
layout(location = 12) in vec4 shine;
flat out vec4 insideVia;
flat out vec4 insideTo;
flat out vec4 rimVia;
flat out vec4 rimTo;
flat out vec4 halo;
flat out vec4 soft;
flat out vec2 lies;
${BLUR}`,
  does: `rim = edge.abgr;
  insideVia = inside;
  insideTo = inside;
  rimVia = rim;
  rimTo = rim;
  halo = vec4(0.0);
  if (what == ${MORE}u) {
    box = vec4(0.0);
    reach = vec2(0.0);
  } else if (what == ${RICH}u || what == ${SHADE}u || what == ${GROUND}u || what == ${WET}u) {
    insideVia = light(fillVia);
    insideTo = light(fillTo);
    rimVia = edgeVia.abgr;
    rimTo = edgeTo.abgr;
    halo = light(shine);
    ivec4 way = ivec4(from.x & 255u, from.x >> 8u, from.y & 255u, from.y >> 8u);
    piece = vec4(way - way / 128 * 256) / 64.0;
    vec3 far = vec3(falls, grows.x) / ${HALOS}.0 * scale;
    if (what == ${GROUND}u || what == ${WET}u) {
      soft = vec4(far.zy, scale, 0.0);
      if (what == ${WET}u) {
        rimVia = shape * scale;
        box = seen;
      }
    } else if (halo.a > 0.0) {
      float slow = min(sizes.x / max(far.z, 0.001), 1.0) - 1.0;
      prepare((box.zw - box.xy) * 0.5 + far.z, sizes.x + far.z * (1.0 + slow * slow * slow), far.y);
      lies.x = far.x;
      reach = max(reach, vec2(0.0, abs(far.x)) + far.z + far.y * ${ENDS} + 1.0);
    }
  }`,
});

/**
 * `far` is one of the lights far behind the page, over what is there already. What is dark has few steps from one color to the next,
 * and one sees each of them, so a bit of grain hides that.
 */
const FRAGMENT = `${HEAD}
flat in vec4 insideVia;
flat in vec4 insideTo;
flat in vec4 rimVia;
flat in vec4 rimTo;
flat in vec4 halo;
flat in vec4 soft;
flat in vec2 lies;
uniform highp sampler2D beside;
vec4 pick(vec2 at) {
  return at.y < ${ASIDE}.0
    ? textureLod(store, at / vec2(textureSize(store, 0)), 0.0)
    : textureLod(beside, (at - vec2(0.0, ${ASIDE})) / vec2(textureSize(beside, 0)), 0.0);
}
vec4 run(vec4 from, vec4 via, vec4 to, float at) {
  float twice = clamp(at, 0.0, 1.0) * 2.0;
  return twice < 1.0 ? mix(from, via, twice) : mix(via, to, twice - 1.0);
}
float blurred() {
  vec2 at = abs(point - (box.xy + box.zw) * 0.5 - vec2(0.0, lies.x));
  vec2 d = at - soft.xy + soft.z;
  vec2 square = max(d, 0.0);
  square *= square;
  float round = mix(sqrt(sqrt(dot(square, square))), sqrt(square.x + square.y), soft.w);
  float far = round + min(max(d.x, d.y), 0.0) - soft.z;
  vec4 inner = soft.z < 0.0 ? vec4(soft.xy - at, soft.xy + at) : vec4(-far, vec3(9999.0));
  vec4 a = abs(inner * lies.y);
  vec4 b = 1.0 + (0.278393 + (0.230389 + 0.078108 * a * a) * a) * a;
  b *= b;
  vec4 part = 0.5 + 0.5 * sign(inner) * (1.0 - 1.0 / (b * b));
  return (part.x + part.z - 1.0) * (part.y + part.w - 1.0);
}
vec4 far(vec4 light, vec2 middle, vec2 here, vec2 size, vec4 below) {
  vec2 from = here - middle * size;
  float most = length(max(middle, 1.0 - middle) * size) * ${FAR_REACH};
  float left = max(0.0, 1.0 - dot(from, from) / (most * most));
  float much = light.a * left * left;
  return vec4(light.rgb * much, much) + below * (1.0 - much);
}
void main() {
  vec2 size = box.zw - box.xy;
  vec2 here = point - box.xy;
  float sort = sizes.w;
  bool isWhole = sort == ${PICTURE}.0;
  bool isPicture = isWhole || sort == ${FADED}.0;
  float outside = away(box, isPicture ? 0.0 : sizes.x);
  float body = clamp(0.5 - outside, 0.0, 1.0);
  if (isPicture) {
    if (isWhole && size == piece.zw) {
      color = texelFetch(store, ivec2(piece.xy + here), 0);
    } else {
      vec2 at = clamp(piece.xy + here / size * piece.zw, piece.xy + 0.5, piece.xy + piece.zw - 0.5);
      color = pick(at);
    }
    if (rim.a > 0.0) {
      color = inside * (rim.a > 0.75 ? 1.0 - color.r : color.r);
    } else if (!isWhole) {
      color *= inside.a;
    }
    if (!isWhole) {
      color *= body;
    }
  } else {
    vec2 at = here / size - 0.5;
    color = run(inside, insideVia, insideTo, 0.5 + dot(at, piece.xy));
    bool isGround = sort == ${GROUND}.0 || sort == ${WET}.0;
    if (isGround) {
      if (sizes.y > 0.0) {
        color = far(rimTo, vec2(${FAR[1].join()}), here, size, far(rim, vec2(${FAR[0].join()}), here, size, color));
        float grain = fract(52.9829189 * fract(dot(point, vec2(0.06711056, 0.00583715))));
        color.rgb += (grain - 0.5) / 255.0;
      }
      vec2 off = mod(here, soft.x) - soft.x * 0.5;
      vec4 spot = halo * clamp(0.5 + (soft.y - length(off)) / soft.z, 0.0, 1.0);
      color = spot + color * (1.0 - spot.a);
      if (sort == ${WET}.0) {
        color *= smoothstep(0.0, 1.0, (rimVia.z - distance(here, rimVia.xy)) / rimVia.w);
      }
    }
    float covered = sizes.y > 0.0 && !isGround ? clamp(0.5 + outside + sizes.y, 0.0, 1.0) : 0.0;
${CROSS}
    if (covered > 0.0) {
      vec4 line = run(rim, rimVia, rimTo, 0.5 + dot(at, piece.zw));
      line = vec4(line.rgb, 1.0) * line.a * covered;
      color = line + color * (1.0 - line.a);
    }
    color *= body;
    if (body < 1.0 && halo.a > 0.0) {
      color += halo * blurred() * (1.0 - body);
    }
  }
${ROUNDED}
${CLIP}
}`;

export const PROGRAM: Program = {
  vertex: VERTEX,
  fragment: FRAGMENT,
  inputs: [
    [NEXT, "color"],
    [NEXT + 4, "color"],
    [NEXT + 8, "color"],
    [NEXT + 12, "color"],
    [NEXT + 16, "halves"],
    [NEXT + 24, "halves"],
    [NEXT + 28, "color"],
  ],
};
