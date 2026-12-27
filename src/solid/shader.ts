// The program for a page on which things have a thickness. It's made from the text of the one for flat looks, with a few
// pieces in place of others. What is the same for a whole thing is only worked out for its corners, and never for each
// pixel. And whatever is thick is still one shape, so a graphics card goes over each pixel once.
import type { Program } from "#engine/shader";
import { PICTURE, SHAPE } from "#engine/shape";
import { MORE, RICH, SHADE } from "#flesh/numbers";
import { PROGRAM as FLAT } from "#flesh/shader";

/** This text, with each second piece in place of the first one. All of them have to be in there. */
function rewrite(text: string, pieces: readonly (readonly [from: string, to: string])[]): string {
  return pieces.reduce((all, [from, to]) => {
    if (!all.includes(from)) {
      throw new Error(`The program for flat looks doesn't say this any more: ${from}`);
    }
    return all.replace(from, () => to);
  }, text);
}

/** How much lighter something is that is nearer by a whole distance to the eye. */
const NEARER = 3;
const VERTEX = rewrite(FLAT.vertex, [
  [
    "flat out vec2 lies;",
    `flat out vec2 lies;
layout(location = 13) in ivec2 stands;
flat out float thick;
out float lighter;`,
  ],
  [
    "  rim = edge.abgr;",
    `  int leans = int(texelFetch(places, ivec2(2, kind.x), 0).y);
  thick = what == ${RICH}u || what == ${SHADE}u ? float(stands.x) / 16.0 * scale : 0.0;
  if (still == 1.0 && leans == 0) {
    thick = floor(thick + HALF);
  }
  lighter = 0.0;
  rim = edge.abgr;`,
  ],
  // Its shadow and its light go around all of it.
  [
    "prepare((box.zw - box.xy) * 0.5 + far.z,",
    "prepare((box.zw - box.xy + vec2(0.0, thick)) * 0.5 + far.z,",
  ],
  ["lies.x = far.x;", "lies.x = far.x + thick * 0.5;"],
  ["vec2(0.0, abs(far.x)) + far.z", "vec2(0.0, abs(far.x) + thick) + far.z"],
  [
    "  point = clamp(corner, seen.xy, max(seen.xy, seen.zw));",
    `  if (halo.a == 0.0) {
    corner.y += side.y * thick;
  }
  if (leans > 0 && what != ${MORE}u) {
    vec4 across = texelFetch(places, ivec2(0, leans), 0);
    vec4 down = texelFetch(places, ivec2(1, leans), 0);
    vec4 away = texelFetch(places, ivec2(2, leans), 0);
    mat3 pose = mat3(across.xyz, down.xyz, away.xyz);
    if (what == ${PICTURE}u) {
      // Words go along as they are, by whole pixels. So they stay as sharp as at rest. And all that begin at the same place
      // from the left go equally far, or one line would tremble beside another.
      vec3 from = vec3(box.x, away.w, 1.0);
      vec3 to = from * pose;
      vec2 by = floor(to.xy / to.z - from.xy + 0.5);
      box += by.xyxy;
      corner += by;
    } else {
      corner += side * 2.0 - 1.0;
      // What cuts it off lies flat in the window. So from here it's askew, and each corner meets it somewhere else.
      vec4 cut = vec4(seen.xy, max(seen.xy, seen.zw));
      vec2 middle = (box.xy + box.zw) * 0.5;
      vec2 ends = (cut.yw * (away.x * corner.x + away.z) - down.x * corner.x - down.z) / (down.y - cut.yw * away.y);
      corner.y = clamp(corner.y, ends.x, ends.y);
      ends = (cut.xz * (away.y * corner.y + away.z) - across.y * corner.y - across.z) / (across.x - cut.xz * away.x);
      corner.x = clamp(corner.x, ends.x, ends.y);
      seen.yw = (cut.yw * (away.x * middle.x + away.z) - down.x * middle.x - down.z) / (down.y - cut.yw * away.y);
      seen.xz = (cut.xz * (away.y * middle.y + away.z) - across.y * middle.y - across.z) / (across.x - cut.xz * away.x);
      point = corner;
      vec3 to = vec3(corner, 1.0) * pose;
      lighter = across.w + (1.0 - to.z) * ${NEARER}.0;
      lighter *= lighter < 0.0 ? 0.5 : 1.0;
      gl_Position = vec4(to.xy / screen * vec2(2.0, -2.0) + vec2(-1.0, 1.0) * to.z, 0.0, to.z);
      return;
    }
  }
  point = clamp(corner, seen.xy, max(seen.xy, seen.zw));`,
  ],
]);

/**
 * Below its face, one sees the side of a thing. It has the colors of its fill and of its edge, so nobody has to say others.
 * It's lighter where it meets the face, and where it ends there's a thin line of light. Glass only looks thick by that: with
 * a lighter side alone, one takes it for an edge.
 */
const SIDE = `    color.rgb += lighter * color.a * (0.35 + color.rgb);
    color *= body;
    float rest = 1.0 - body;
    if (thick > 0.0 && rest > 0.0) {
      float inner = -away(vec4(box.xy, box.z, box.w + thick), sizes.x);
      float covers = clamp(0.5 + inner, 0.0, 1.0) * rest;
      vec4 lit = run(rim, rimVia, rimTo, clamp(0.5 + at.x, 0.0, 1.0));
      vec3 own = insideTo.rgb / max(insideTo.a, 0.001);
      own = (own + lit.rgb * lit.a * (0.8 - 0.55 * lit.a)) * (0.5 + 0.35 * clamp(inner / thick, 0.0, 1.0));
      own = mix(own, lit.rgb, clamp(1.5 - abs(inner - 0.75), 0.0, 1.0) * (0.25 + 0.35 * lit.a));
      color += vec4(own, 1.0) * max(insideTo.a, lit.a) * covers;
      rest -= covers;
    }
    if (rest > 0.0 && halo.a > 0.0) {
      color += halo * blurred() * rest;
    }`;
const FRAGMENT = rewrite(FLAT.fragment, [
  ["flat in vec2 lies;", "flat in vec2 lies;\nflat in float thick;\nin float lighter;"],
  [
    `    color *= body;
    if (body < 1.0 && halo.a > 0.0) {
      color += halo * blurred() * (1.0 - body);
    }`,
    SIDE,
  ],
]);

/** The last number of a shape, which only a board needs otherwise: how thick it is, in sixteenths of a pixel. */
export const STANDS = 9;
export const PROGRAM: Program = {
  vertex: VERTEX,
  fragment: FRAGMENT,
  inputs: [...(FLAT.inputs ?? []), [(SHAPE + STANDS) * 4, false]],
};
