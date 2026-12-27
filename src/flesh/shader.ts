// The program for a page with flesh. It's the one of the bones, and beside that it knows boxes whose colors run,
// with a shadow and light around them, and what a page lies on. All of a box is one shape, so a graphics card
// goes over each pixel once.
import { fragmentWith, type Program, vertexWith } from "#engine/shader";
import { SHAPE } from "#engine/shape";
import { ENDS, FADED, GROUND, MORE, RICH } from "#flesh/numbers";

/** From here on, a shape's numbers belong to the one behind it, which holds the rest of a box. */
const NEXT = SHAPE * 4;
/** Two numbers count in sixteenths of a pixel. They can be below zero. */
const HALOS = 16;

/**
 * The colors of a fill run as in a CSS gradient: with less of a color one sees, less of it comes along. Those of an edge
 * run as in an SVG, where a color and how much one sees of it go apart. That's how the twin draws them.
 */
const VERTEX = vertexWith({
  declares: `layout(location = 6) in vec4 fillVia;
layout(location = 7) in vec4 fillTo;
layout(location = 8) in vec4 edgeVia;
layout(location = 9) in vec4 edgeTo;
layout(location = 10) in ivec2 shadowSize;
layout(location = 11) in ivec2 lightSize;
layout(location = 12) in vec4 shadow;
layout(location = 13) in vec4 glow;
flat out vec4 insideVia;
flat out vec4 insideTo;
flat out vec4 rimVia;
flat out vec4 rimTo;
flat out vec4 dark;
flat out vec4 bright;
flat out vec4 halos;`,
  does: `if (what == ${MORE}u) {
    box = vec4(0.0);
    reach = vec2(0.0);
  } else if (what == ${RICH}u || what == ${GROUND}u) {
    insideVia = light(fillVia);
    insideTo = light(fillTo);
    rim = edge.abgr;
    rimVia = edgeVia.abgr;
    rimTo = edgeTo.abgr;
    dark = light(shadow);
    bright = light(glow);
    halos = vec4(shadowSize, lightSize) / ${HALOS}.0 * scale;
    ivec4 way = ivec4(from.x & 255u, from.x >> 8u, from.y & 255u, from.y >> 8u);
    piece = vec4(way - way / 128 * 256) / 64.0;
    if (what == ${RICH}u) {
      if (dark.a > 0.0) {
        reach = max(reach, vec2(0.0, abs(halos.x)) + halos.y * ${ENDS} + 1.0);
      }
      if (bright.a > 0.0) {
        reach = max(reach, vec2(halos.z + halos.w * ${ENDS} + 1.0));
      }
    } else {
      halos.x = scale;
    }
  }`,
});

/**
 * How much of a soft box is at a point: the same as a blur in CSS, whose deviation is half of what it's called. Along
 * a straight side that's a single sum. Near a corner, four samples of it are close enough.
 */
const SOFT = `float upTo(float x) {
  vec2 a = vec2(abs(x), sign(x));
  float b = 1.0 + (0.278393 + (0.230389 + 0.078108 * a.x * a.x) * a.x) * a.x;
  b *= b;
  return 0.5 + 0.5 * a.y * (1.0 - 1.0 / (b * b));
}
float soft(vec4 area, float round, float blur) {
  vec2 reach = (area.zw - area.xy) * 0.5;
  vec2 at = abs(point - (area.xy + area.zw) * 0.5);
  float corner = min(round, min(reach.x, reach.y));
  float wide = max(blur * 0.5, 0.4);
  float each = 0.707107 / wide;
  vec2 start = reach - corner - wide * 2.5;
  if (at.x < start.x) {
    return upTo((reach.y - at.y) * each) - upTo((-reach.y - at.y) * each);
  }
  if (at.y < start.y) {
    return upTo((reach.x - at.x) * each) - upTo((-reach.x - at.x) * each);
  }
  float low = clamp(at.y - reach.y, -3.0 * wide, 3.0 * wide);
  float high = clamp(at.y + reach.y, -3.0 * wide, 3.0 * wide);
  float step = (high - low) * 0.25;
  float sum = 0.0;
  for (int k = 0; k < 4; k++) {
    float y = low + step * (float(k) + 0.5);
    float into = min(reach.y - corner - abs(at.y - y), 0.0);
    float half_ = reach.x - corner + sqrt(max(corner * corner - into * into, 0.0));
    float part = upTo((half_ - at.x) * each) - upTo((-half_ - at.x) * each);
    sum += part * exp(-y * y / (2.0 * wide * wide));
  }
  return sum * step * 0.398942 / wide;
}`;

const FRAGMENT = fragmentWith({
  declares: `flat in vec4 insideVia;
flat in vec4 insideTo;
flat in vec4 rimVia;
flat in vec4 rimTo;
flat in vec4 dark;
flat in vec4 bright;
flat in vec4 halos;
vec4 run(vec4 from, vec4 via, vec4 to, float at) {
  float twice = clamp(at, 0.0, 1.0) * 2.0;
  return twice < 1.0 ? mix(from, via, twice) : mix(via, to, twice - 1.0);
}
${SOFT}`,
  does: ` else if (sizes.w == ${FADED}.0) {
    vec2 at = clamp(piece.xy + here / size * piece.zw, piece.xy + 0.5, piece.xy + piece.zw - 0.5);
    color = textureLod(store, at / vec2(textureSize(store, 0)), 0.0);
    color = rim.a > 0.0 ? inside * (rim.a > 0.75 ? 1.0 - color.r : color.r) : color * inside.a;
    color *= clamp(0.5 - away(box, 0.0), 0.0, 1.0);
  } else if (sizes.w == ${GROUND}.0) {
    vec2 at = here / size - 0.5;
    color = run(inside, insideVia, insideTo, 0.5 + dot(at, piece.xy));
    if (bright.a > 0.0) {
      vec2 off = mod(here, halos.z) - halos.z * 0.5;
      vec4 dot_ = bright * clamp(0.5 + (halos.w - length(off)) / halos.x, 0.0, 1.0);
      color = dot_ + color * (1.0 - dot_.a);
    }
  } else if (sizes.w == ${RICH}.0) {
    float outside = away(box, sizes.x);
    float body = clamp(0.5 - outside, 0.0, 1.0);
    color = vec4(0.0);
    if (body > 0.0) {
      vec2 at = here / size - 0.5;
      color = run(inside, insideVia, insideTo, 0.5 + dot(at, piece.xy));
      if (sizes.y > 0.0 && outside > -1.0 - sizes.y) {
        vec4 line = run(rim, rimVia, rimTo, 0.5 + dot(at, piece.zw));
        line = vec4(line.rgb, 1.0) * line.a * clamp(0.5 + outside + sizes.y, 0.0, 1.0);
        color = line + color * (1.0 - line.a);
      }
      color *= body;
    }
    if (body < 1.0) {
      vec4 around = vec4(0.0);
      if (dark.a > 0.0) {
        around = dark * soft(box + vec4(0.0, halos.x, 0.0, halos.x), sizes.x, halos.y);
      }
      if (bright.a > 0.0) {
        vec4 light = bright * soft(box + vec4(-halos.zz, halos.zz), sizes.x + halos.z, halos.w);
        around = light + around * (1.0 - light.a);
      }
      color += around * (1.0 - body);
    }
  }`,
});

export const PROGRAM: Program = {
  vertex: VERTEX,
  fragment: FRAGMENT,
  inputs: [
    [NEXT, true],
    [NEXT + 4, true],
    [NEXT + 8, true],
    [NEXT + 12, true],
    [NEXT + 16, false],
    [NEXT + 24, false],
    [NEXT + 28, true],
    [NEXT + 32, true],
  ],
};
