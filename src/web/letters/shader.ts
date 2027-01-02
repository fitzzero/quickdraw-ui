// One WebGL2 program for a board: boxes, crossed boxes, letter pictures (two mask polarities and
// color emoji), and optional gray bars when zoomed far out, all in back-to-front order.
import { TIE } from "#engine/places";
import { AWAY, CLIP, COVERED, CROSS, FILLED, GAPS } from "#engine/shader";
import { DOTS } from "#engine/shape";
import { COLOR_HIGH, COLOR_WIDE, MASK_HIGH, MASK_WIDE, RUNGS, SIZES } from "#web/letters/store";

const HALF = 0.5 + TIE;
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
${COVERED}
    if (sizes.w > ${GAPS - 0.5}) {
      float dot = max(1.0, sizes.y) * 2.0;
      vec2 straight = step(vec2(sizes.x), min(here, size - here));
      covered *= 1.0 - max(straight.x, straight.y) * step(dot, mod(here.x + here.y, dot * 2.0));
    }
${CROSS}
${FILLED}
    }`;

/**
 * Board vertex program. `uFrom` holds the first entry and first place row; `uLinePx` keeps thin
 * borders visible when zoomed out; for dots, `vClamp` holds pan, step, and whether they are a light.
 */
export const BOARD_VERTEX = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
precision highp sampler2D;
precision highp sampler2DArray;

uniform usampler2D uL;
uniform usampler2D uR;
uniform usampler2D uE;
uniform usampler2D uStyles;
uniform usampler2D uBoxes;
uniform sampler2D uPlaces;
uniform ivec2 uFrom;
uniform uint uTok;
uniform vec2 uScreen;
uniform float uBarPx;
uniform float uLinePx;

const float HALF = ${HALF};

out vec2 point;
out vec2 vT;
flat out vec4 box;
flat out vec4 seen;
flat out vec4 inside;
flat out vec4 rim;
flat out vec4 sizes;
flat out vec4 vClamp;
flat out ivec4 vMeta;
flat out float much;

vec4 unpackPremul(uint c) {
  vec4 v = vec4((c >> 24) & 255u, (c >> 16) & 255u, (c >> 8) & 255u, c & 255u) / 255.0;
  return vec4(v.rgb * v.a, v.a);
}

vec4 project(vec2 pt) {
  return vec4(pt / uScreen * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}

void main() {
  int idx = uFrom.x + gl_InstanceID;
  uvec4 L = texelFetch(uL, ivec2(idx & 1023, idx >> 10), 0);
  int placeId = uFrom.y + int(L.w & 0xffffu);
  int itemKind = int(L.w >> 30);

  vec4 place = texelFetch(uPlaces, ivec2(0, placeId), 0);
  vec4 own = texelFetch(uPlaces, ivec2(1, placeId), 0);
  vec4 last = texelFetch(uPlaces, ivec2(2, placeId), 0);
  much = last.x;
  float scale = abs(place.w);
  float still = step(0.0, place.w);
  vec2 pan = still > 0.5 ? floor(place.xy + HALF) : place.xy;
  if (still > 0.5) own = floor(own + HALF);
  vec4 clip = own;
  int outer = 0;
  if (last.z > 0.0) {
    int row = int(last.z);
    vec4 a = texelFetch(uPlaces, ivec2(1, row), 0);
    if (still > 0.5) a = floor(a + HALF);
    clip = vec4(max(own.xy, a.xy), min(own.zw, a.zw));
    outer = texelFetch(uPlaces, ivec2(0, row), 0).z > 0.0 ? row : 0;
  }
  vec2 side = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 pos = uintBitsToFloat(L.xy);

  if (itemKind != 0) {
    int b0 = int(L.z) * 2;
    int b1 = b0 + 1;
    vec4 geom = uintBitsToFloat(texelFetch(uBoxes, ivec2(b0 & 1023, b0 >> 10), 0));
    uvec4 paint = texelFetch(uBoxes, ivec2(b1 & 1023, b1 >> 10), 0);
    vec4 area = pan.xyxy + vec4(pos, pos + geom.xy) * scale;
    if (still > 0.5) {
      area = floor(area + HALF);
    }
    if (area.z <= clip.x || area.x >= clip.z || area.w <= clip.y || area.y >= clip.w) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vec2 corner = mix(area.xy, area.zw, side) + (side * 2.0 - 1.0) * (1.0 - still);
    vec2 pt = clamp(corner, clip.xy, max(clip.xy, clip.zw));
    point = pt;
    vT = vec2(0.0);
    box = area;
    seen = own;
    inside = unpackPremul(paint.x);
    rim = unpackPremul(paint.y);
    float line = geom.w > 0.0 ? max(geom.w * scale, uLinePx) : 0.0;
    sizes = vec4(geom.z * scale, line, place.z, float(paint.z));
    vClamp = vec4(pan, geom.w * scale, float(paint.y));
    vMeta = ivec4(0, 0, paint.z == ${DOTS}u ? 2 : 1, outer);
    gl_Position = project(pt);
    return;
  }

  int glyphId = int(L.z & 0xfffffu);
  int styleId = int(L.z >> 20);
  uvec4 st = texelFetch(uStyles, ivec2(styleId & 1023, styleId >> 10), 0);
  float fontSize = uintBitsToFloat(st.y);
  float roomRight = uintBitsToFloat(st.z);
  float barMid = uintBitsToFloat(st.w);
  if (roomRight < 1e8) {
    float maxRight = pan.x + roomRight * scale;
    if (still > 0.5) {
      maxRight = floor(maxRight + HALF);
    }
    clip.z = min(clip.z, maxRight);
  }

  vec2 p = pan + pos * scale;
  float want = fontSize * scale;

  if (uBarPx > 0.0 && want < uBarPx) {
    uint barUnits = (L.w >> 16) & 0x3fffu;
    if (barUnits == 0u || want < uBarPx * 0.34) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    float barWide = (float(barUnits - 1u) / 16.0) * want;
    float barHigh = max(1.0, want * 0.4);
    float midY = p.y + barMid * scale;
    vec4 area = vec4(p.x, midY - barHigh * 0.5, p.x + barWide, midY + barHigh * 0.5);
    if (still > 0.5) {
      area = floor(area + HALF);
    }
    if (area.z <= clip.x || area.x >= clip.z || area.w <= clip.y || area.y >= clip.w) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vec2 corner = mix(area.xy, area.zw, side) + (side * 2.0 - 1.0) * (1.0 - still);
    vec2 pt = clamp(corner, clip.xy, max(clip.xy, clip.zw));
    point = pt;
    vT = vec2(0.0);
    box = area;
    seen = own;
    inside = unpackPremul(st.x) * 0.4;
    rim = vec4(0.0);
    sizes = vec4(barHigh * 0.5, 0.0, place.z, 0.0);
    vClamp = vec4(0.0);
    vMeta = ivec4(0, 0, 1, outer);
    gl_Position = project(pt);
    return;
  }

  uvec4 S = uvec4(0u);
  vec2 origin = p;
  float stretch = 1.0;
  bool hasExact = false;

  if (still > 0.5) {
    float q = floor(p.x * 4.0 + 0.5);
    int exactIdx = (glyphId * 4 + (int(q) & 3)) * ${SIZES};
    origin = vec2(floor(q * 0.25), floor(p.y + 0.5));
    for (int k = 0; k < ${SIZES} && !hasExact; k++, exactIdx++) {
      S = texelFetch(uE, ivec2(exactIdx & 1023, exactIdx >> 10), 0);
      uint slotTok = (S.x >> 26) | ((S.y >> 26) << 6);
      hasExact =
        (S.y & 0xffffffu) != 0u && slotTok == uTok && abs(want - uintBitsToFloat(S.w)) <= 0.05;
    }
  }

  if (!hasExact) {
    int rung = clamp(int(ceil(log2(max(1e-3, want)) - 0.03)) - 1, 0, ${RUNGS - 1});
    int rungIdx = glyphId * ${RUNGS} + rung;
    S = texelFetch(uR, ivec2(rungIdx & 1023, rungIdx >> 10), 0);
    stretch = want / max(1e-3, uintBitsToFloat(S.w));
    origin = p;
  }

  if ((S.y & 0xffffffu) == 0u) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  int slotKind = int((S.y >> 24) & 3u);
  int layer = int((S.x >> 21) & 31u);
  vec2 wh = vec2(S.y & 0xfffu, (S.y >> 12) & 0xfffu);
  vec2 uv = vec2(S.x & 0x7ffu, (S.x >> 11) & 0x3ffu);
  vec2 offset = vec2(int(S.z << 16) >> 16, int(S.z) >> 16);
  vec2 q0 = origin + offset * stretch;
  vec2 q1 = q0 + wh * stretch;

  if (q1.x <= clip.x || q0.x >= clip.z || q1.y <= clip.y || q0.y >= clip.w) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  vec2 corner = mix(q0, q1, side);
  vec2 pt = clamp(corner, clip.xy, max(clip.xy, clip.zw));
  vec2 atlasSize = slotKind == 1 ? vec2(${COLOR_WIDE}.0, ${COLOR_HIGH}.0) : vec2(${MASK_WIDE}.0, ${MASK_HIGH}.0);
  point = pt;
  vT = (uv + (pt - q0) / stretch) / atlasSize;
  vClamp = vec4((uv + 0.5) / atlasSize, (uv + wh - 0.5) / atlasSize);
  box = vec4(0.0);
  seen = own;
  inside = unpackPremul(st.x);
  rim = vec4(0.0);
  sizes = vec4(0.0, 0.0, place.z, 1.0);
  vMeta = ivec4(layer, slotKind, 0, outer);
  gl_Position = project(pt);
}`;

export const BOARD_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;

uniform sampler2D uPlaces;
uniform sampler2DArray uMask;
uniform sampler2DArray uColor;

in vec2 point;
in vec2 vT;
flat in vec4 box;
flat in vec4 seen;
flat in vec4 inside;
flat in vec4 rim;
flat in vec4 sizes;
flat in vec4 vClamp;
flat in ivec4 vMeta;
flat in float much;

out vec4 color;
${AWAY}

void main() {
  if (vMeta.z == 0) {
    vec2 uv = clamp(vT, vClamp.xy, vClamp.zw);
    if (vMeta.y == 1) {
      color = textureGrad(uColor, vec3(uv, float(vMeta.x)), dFdx(vT), dFdy(vT)) * inside.a;
    } else {
      float raw = textureLod(uMask, vec3(uv, float(vMeta.x)), 0.0).r;
      color = inside * (vMeta.y == 2 ? 1.0 - raw : raw);
    }
  } else if (vMeta.z == 2) {
    vec2 off = (fract((point - vClamp.xy) / vClamp.z + 0.5) - 0.5) * vClamp.z;
    float far = distance(point, (box.xy + box.zw) * 0.5) / (box.z - box.x) * 2.0;
    float light = vClamp.w > 0.0 ? max(1.0 - far, 0.0) : 1.0;
    color = inside * light * clamp(0.5 + sizes.x * 0.5 - length(off), 0.0, 1.0);
  } else {
    vec2 size = box.zw - box.xy;
    vec2 here = point - box.xy;
${BOX}
  }
  if (vMeta.w > 0) {
    vec4 its = texelFetch(uPlaces, ivec2(0, vMeta.w), 0);
    vec4 a = texelFetch(uPlaces, ivec2(1, vMeta.w), 0);
    color *= clamp(0.5 - away(its.w > 0.0 ? floor(a + ${HALF}) : a, its.z), 0.0, 1.0);
  }
${CLIP}
}`;
