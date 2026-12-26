// One WebGL2 program for a board: boxes, crossed boxes, letter pictures (two mask polarities and
// color emoji), and optional gray bars when zoomed far out, all in back-to-front order.
import { TIE } from "#engine/places";
import { COLOR_HIGH, COLOR_WIDE, MASK_HIGH, MASK_WIDE, RUNGS } from "#web/letters/store";

const HALF = 0.5 + TIE;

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
uniform int uBase;
uniform uint uTok;
uniform vec4 uView;
uniform float uPersp;
uniform float uFiner;
uniform float uBarPx;

const float HALF = ${HALF};

out vec2 vPoint;
out vec2 vT;
flat out vec4 vBox;
flat out vec4 vSeen;
flat out vec4 vColor;
flat out vec4 vRim;
flat out vec4 vClamp;
flat out ivec4 vMeta;

vec4 unpackPremul(uint c) {
  vec4 v = vec4((c >> 24) & 255u, (c >> 16) & 255u, (c >> 8) & 255u, c & 255u) / 255.0;
  return vec4(v.rgb * v.a, v.a);
}

vec4 project(vec2 p) {
  vec2 halfView = uView.xy * 0.5;
  vec2 centered = p - halfView;
  float z = centered.y * uView.z;
  return vec4(centered.x / halfView.x, -centered.y * uView.w / halfView.y, 0.0, (uPersp - z) / uPersp);
}

void main() {
  int idx = uBase + gl_InstanceID;
  uvec4 L = texelFetch(uL, ivec2(idx & 1023, idx >> 10), 0);
  int placeId = int(L.w & 0xffffu);
  int itemKind = int(L.w >> 30);

  vec4 place = texelFetch(uPlaces, ivec2(0, placeId), 0);
  vec4 seen = texelFetch(uPlaces, ivec2(1, placeId), 0);
  float scale = abs(place.w);
  float still = step(0.0, place.w);
  vec2 pan = still > 0.5 ? floor(place.xy + HALF) : place.xy;
  if (still > 0.5) {
    seen = floor(seen + HALF);
  }
  vec2 side = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 pos = uintBitsToFloat(L.xy);

  if (itemKind != 0) {
    int b0 = int(L.z) * 2;
    int b1 = b0 + 1;
    vec4 geom = uintBitsToFloat(texelFetch(uBoxes, ivec2(b0 & 1023, b0 >> 10), 0));
    uvec4 paint = texelFetch(uBoxes, ivec2(b1 & 1023, b1 >> 10), 0);
    vec4 box = pan.xyxy + vec4(pos, pos + geom.xy) * scale;
    if (still > 0.5) {
      box = floor(box + HALF);
    }
    if (box.z <= seen.x || box.x >= seen.z || box.w <= seen.y || box.y >= seen.w) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vec2 corner = mix(box.xy, box.zw, side) + (side * 2.0 - 1.0) * (1.0 - still);
    vec2 pt = uView.z == 0.0 ? clamp(corner, seen.xy, max(seen.xy, seen.zw)) : corner;
    vPoint = pt;
    vT = vec2(0.0);
    vBox = box;
    vSeen = seen;
    vColor = unpackPremul(paint.x);
    vRim = unpackPremul(paint.y);
    vClamp = vec4(geom.z * scale, geom.w * scale, place.z, 0.0);
    vMeta = ivec4(int(paint.z), 0, 1, 0);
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
    seen.z = min(seen.z, maxRight);
  }

  vec2 p = pan + pos * scale;
  float want = fontSize * scale;

  if (uBarPx > 0.0 && want < uBarPx) {
    uint barUnits = (L.w >> 16) & 0x3fffu;
    if (barUnits == 0u) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    float barWide = (float(barUnits - 1u) / 16.0) * want;
    float barHigh = max(1.0, want * 0.52);
    float midY = p.y + barMid * scale;
    vec4 box = vec4(p.x, midY - barHigh * 0.5, p.x + barWide, midY + barHigh * 0.5);
    if (box.z <= seen.x || box.x >= seen.z || box.w <= seen.y || box.y >= seen.w) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vec2 corner = mix(box.xy, box.zw, side) + (side * 2.0 - 1.0);
    vec2 pt = uView.z == 0.0 ? clamp(corner, seen.xy, max(seen.xy, seen.zw)) : corner;
    vPoint = pt;
    vT = vec2(0.0);
    vBox = box;
    vSeen = seen;
    vColor = unpackPremul(st.x) * 0.36;
    vRim = vec4(0.0);
    vClamp = vec4(barHigh * 0.4, 0.0, place.z, 0.0);
    vMeta = ivec4(0, 0, 1, 0);
    gl_Position = project(pt);
    return;
  }

  uvec4 S = uvec4(0u);
  vec2 origin = p;
  float stretch = 1.0;
  bool hasExact = false;

  if (still > 0.5 && uView.z == 0.0) {
    float q = floor(p.x * 4.0 + 0.5);
    int exactIdx = glyphId * 4 + (int(q) & 3);
    S = texelFetch(uE, ivec2(exactIdx & 1023, exactIdx >> 10), 0);
    origin = vec2(floor(q * 0.25), floor(p.y + 0.5));
    uint slotTok = (S.x >> 26) | ((S.y >> 26) << 6);
    hasExact = (S.y & 0xffffffu) != 0u && slotTok == uTok;
    if (hasExact) {
      float ratio = want / uintBitsToFloat(S.w);
      if (ratio > 1.01) {
        stretch = ratio;
      }
    }
  }

  if (!hasExact) {
    float nearScale = 1.0;
    if (uView.z != 0.0) {
      float z = (p.y - uView.y * 0.5) * uView.z;
      nearScale = uPersp / max(1.0, uPersp - z);
    }
    int rung = clamp(int(ceil(log2(max(1e-3, want * nearScale)) - 0.03 + uFiner)) - 1, 0, ${RUNGS - 1});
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

  if (uView.z == 0.0 && (q1.x <= seen.x || q0.x >= seen.z || q1.y <= seen.y || q0.y >= seen.w)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  vec2 corner = mix(q0, q1, side);
  vec2 pt = uView.z == 0.0 ? clamp(corner, seen.xy, max(seen.xy, seen.zw)) : corner;
  vec2 atlasSize = slotKind == 1 ? vec2(${COLOR_WIDE}.0, ${COLOR_HIGH}.0) : vec2(${MASK_WIDE}.0, ${MASK_HIGH}.0);
  vPoint = pt;
  vT = (uv + (pt - q0) / stretch) / atlasSize;
  vClamp = vec4((uv + 0.5) / atlasSize, (uv + wh - 0.5) / atlasSize);
  vBox = vec4(0.0, 0.0, place.z, 0.0);
  vSeen = seen;
  vColor = unpackPremul(st.x);
  vRim = vec4(0.0);
  vMeta = ivec4(layer, slotKind, 0, 0);
  gl_Position = project(pt);
}`;

export const BOARD_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;

uniform sampler2DArray uMask;
uniform sampler2DArray uColor;
uniform float uTaps;

in vec2 vPoint;
in vec2 vT;
flat in vec4 vBox;
flat in vec4 vSeen;
flat in vec4 vColor;
flat in vec4 vRim;
flat in vec4 vClamp;
flat in ivec4 vMeta;

out vec4 color;

float away(vec4 area, float roundRadius) {
  vec2 reach = (area.zw - area.xy) * 0.5;
  float corner = min(roundRadius, min(reach.x, reach.y));
  vec2 d = abs(vPoint - (area.xy + area.zw) * 0.5) - reach + corner;
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - corner;
}

void main() {
  if (vMeta.z == 0) {
    vec2 dx = dFdx(vT);
    vec2 dy = dFdy(vT);
    vec2 uv = clamp(vT, vClamp.xy, vClamp.zw);
    if (vMeta.y == 1) {
      color = textureGrad(uColor, vec3(uv, float(vMeta.x)), dx, dy) * vColor.a;
    } else {
      float raw;
      if (uTaps < 1.5) {
        raw = textureLod(uMask, vec3(uv, float(vMeta.x)), 0.0).r;
      } else {
        raw = 0.0;
        for (int tap = 0; tap < 4; tap++) {
          vec2 off = vec2(float(tap & 1) - 0.5, float(tap >> 1) - 0.5) * 0.5;
          vec2 sampleUv = clamp(vT + dx * off.x + dy * off.y, vClamp.xy, vClamp.zw);
          raw += textureLod(uMask, vec3(sampleUv, float(vMeta.x)), 0.0).r;
        }
        raw *= 0.25;
      }
      float alpha = vMeta.y == 2 ? 1.0 - raw : raw;
      color = vColor * alpha;
    }
    if (vBox.z > 0.0) {
      float clipDist = away(vSeen, vBox.z);
      color *= clamp(0.5 - clipDist, 0.0, 1.0);
    }
    return;
  }

  float outside = away(vBox, vClamp.x);
  float covered = vClamp.y > 0.0 ? clamp(0.5 + outside + vClamp.y, 0.0, 1.0) : 0.0;
  if (vMeta.x == 2) {
    vec2 size = vBox.zw - vBox.xy;
    vec2 here = vPoint - vBox.xy;
    vec2 slope = vec2(size.y, size.x) / max(1e-4, length(size));
    float down = abs(dot(here, vec2(slope.x, -slope.y)));
    float up = abs(dot(vec2(size.x - here.x, here.y), vec2(slope.x, -slope.y)));
    covered = max(covered, clamp(vClamp.y * 0.5 + 0.5 - min(down, up), 0.0, 1.0));
  }
  color = mix(vColor, vRim, covered) * clamp(0.5 - outside, 0.0, 1.0);
  if (vClamp.z > 0.0) {
    float clipDist = away(vSeen, vClamp.z);
    color *= clamp(0.5 - clipDist, 0.0, 1.0);
  }
}`;
