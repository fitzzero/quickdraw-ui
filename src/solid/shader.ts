// The program for a page on which things have a thickness. It's made from the text of the one for flat looks, with a few
// pieces in place of others. What is the same for a whole thing is only worked out for its corners, and never for each
// pixel. And whatever is thick is still one shape, so a graphics card goes over each pixel once.
import type { Program } from "#engine/shader";
import { MORE, PICTURE, SHAPE } from "#engine/shape";
import { FADED, RICH, SHADE, STANDS } from "#flesh/numbers";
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
/** Where the flat edges of `cut` meet a thing that isn't flat: from above and below at one x, and from the sides at one y. */
const MEETS = `vec2 rowsAt(float x, vec4 cut, vec3 down, vec3 away) {
  return (cut.yw * (away.x * x + away.z) - down.x * x - down.z) / (down.y - cut.yw * away.y);
}
vec2 columnsAt(float y, vec4 cut, vec3 across, vec3 away) {
  return (cut.xz * (away.y * y + away.z) - across.y * y - across.z) / (across.x - cut.xz * away.x);
}`;
/**
 * The place of a thing that has come toward the hand says in which row of the table that stands: how each point goes, how
 * much lighter it is, and where the middle is that all of its words go by. In the row after that stands what cuts it off,
 * flat in the window. What cuts something off on the thing itself, such as a field, stands at its own place, and goes along.
 */
const STANDS_OUT = `  if (leans > 0 && what != ${MORE}u) {
    vec4 across = texelFetch(places, ivec2(0, leans), 0);
    vec4 down = texelFetch(places, ivec2(1, leans), 0);
    vec4 away = texelFetch(places, ivec2(2, leans), 0);
    mat3 pose = mat3(across.xyz, down.xyz, away.xyz);
    vec4 cut = texelFetch(places, ivec2(0, leans + 1), 0);
    if (still == 1.0) {
      cut = floor(cut + HALF);
    }
    if (what == ${PICTURE}u && rim.a > 0.0 && down.w < 2.0) {
      // Words go along as they are, by whole pixels. So they stay as sharp as at rest. And all that begin at the same place
      // from the left go equally far, or one line would tremble beside another.
      vec3 from = vec3(box.x, away.w, 1.0);
      vec3 to = from * pose;
      vec4 by = floor(to.xy / to.z - from.xy + 0.5).xyxy;
      box += by;
      corner += by.xy;
      seen += by;
      seen = vec4(max(seen.xy, cut.xy), min(seen.zw, cut.zw));
      most = seen;
    } else {
      if (what == ${PICTURE}u) {
        // A photo leans like everything else, and so do words on something that stands turned. So they're between two pixels
        // everywhere, also at their edges.
        sizes.w = ${FADED}.0;
        inside = rim.a > 0.0 ? inside : vec4(1.0);
      }
      cut.zw = max(cut.xy, cut.zw);
      corner = clamp(corner + side * 2.0 - 1.0, most.xy, max(most.xy, most.zw));
      vec2 ends = rowsAt(corner.x, cut, down.xyz, away.xyz);
      corner.y = clamp(corner.y, ends.x, ends.y);
      ends = columnsAt(corner.y, cut, across.xyz, away.xyz);
      corner.x = clamp(corner.x, ends.x, ends.y);
      vec2 middle = (box.xy + box.zw) * 0.5;
      ends = rowsAt(middle.x, cut, down.xyz, away.xyz);
      seen.yw = vec2(max(seen.y, ends.x), min(seen.w, ends.y));
      ends = columnsAt(middle.y, cut, across.xyz, away.xyz);
      seen.xz = vec2(max(seen.x, ends.x), min(seen.z, ends.y));
      point = corner;
      vec3 to = vec3(corner, 1.0) * pose;
      // What stands turned has the colors that it would have when it lay flat. A browser draws it like that, too.
      lighter = across.w + (down.w > 0.0 ? 0.0 : (1.0 - to.z) * ${NEARER}.0);
      lighter *= lighter < 0.0 ? 0.5 : 1.0;
      gl_Position = vec4(to.xy / screen * vec2(2.0, -2.0) + vec2(-1.0, 1.0) * to.z, 0.0, to.z);
      return;
    }
  }`;
const POINT = "  point = clamp(corner, most.xy, max(most.xy, most.zw));";
const VERTEX = rewrite(FLAT.vertex, [
  [
    "flat out vec2 lies;",
    `flat out vec2 lies;
layout(location = 13) in ivec2 stands;
flat out float thick;
out float lighter;
${MEETS}`,
  ],
  [
    "  rim = edge.abgr;",
    `  int leans = int(texelFetch(places, ivec2(2, kind.x), 0).y);
  thick = what == ${RICH}u || what == ${SHADE}u ? float(stands.x) / 16.0 * scale : 0.0;
  if (still == 1.0 && leans == 0) {
    thick = sign(thick) * floor(abs(thick) + HALF);
  }
  float deep = abs(thick);
  lighter = 0.0;
  rim = edge.abgr;`,
  ],
  // Its shadow and its light go around all of it.
  [
    "prepare((box.zw - box.xy) * 0.5 + far.z,",
    "prepare((box.zw - box.xy + vec2(0.0, deep)) * 0.5 + far.z,",
  ],
  ["lies.x = far.x;", "lies.x = far.x + deep * 0.5;"],
  ["vec2(0.0, abs(far.x)) + far.z", "vec2(0.0, abs(far.x) + deep) + far.z"],
  [
    POINT,
    `  if (halo.a == 0.0) {
    corner.y += side.y * deep;
  }
${STANDS_OUT}
${POINT}`,
  ],
]);

/**
 * Below its face, one sees the side of a thing. It has the colors of its fill and of its edge, so nobody has to say others.
 * It's lighter where it meets the face, and where it ends there's a thin line of light. Glass only looks thick by that: with
 * a lighter side alone, one takes it for an edge. Where a picture lies on the face, the side is all that one sees.
 */
const SIDE = `    color.rgb += lighter * color.a * (0.35 + color.rgb);
    color *= thick < 0.0 ? 0.0 : body;
    float rest = 1.0 - body;
    if (thick != 0.0 && rest > 0.0) {
      float inner = -away(vec4(box.xy, box.z, box.w + abs(thick)), sizes.x);
      // At its upper corners, both end at the same line, so there's nothing of it to see beside the soft edge of the face.
      float covers = max(0.0, clamp(0.5 + inner, 0.0, 1.0) - body);
      vec4 lit = run(rim, rimVia, rimTo, clamp(0.5 + at.x, 0.0, 1.0));
      vec3 own = insideTo.rgb / max(insideTo.a, 0.001);
      own = (own + lit.rgb * lit.a * (0.8 - 0.55 * lit.a)) * (0.5 + 0.35 * clamp(inner / abs(thick), 0.0, 1.0));
      own = mix(own, lit.rgb, clamp(1.5 - abs(inner - 0.75), 0.0, 1.0) * (0.25 + 0.35 * lit.a));
      color += vec4(own, 1.0) * max(insideTo.a, lit.a) * covers;
      rest -= covers;
    }
    if (rest > 0.0 && halo.a > 0.0) {
      color += halo * blurred() * rest;
    }`;
/**
 * Words on something that stands turned are drawn finer than the screen is. So each pixel looks at four points of them, or
 * their edges would get steps. These are as far apart as there are more of them than pixels. So where both are the same, as on
 * the way to another look, they're one, and the words stay as sharp as they are.
 */
const AT_ONCE = "color = textureLod(store, at / vec2(textureSize(store, 0)), 0.0);";
const FOUR = `vec2 one = 1.0 / vec2(textureSize(store, 0));
      if (rim.a > 0.0 && !isWhole) {
        vec2 across = dFdx(at);
        vec2 down = dFdy(at);
        across *= 0.5 - 0.5 / max(1.0, length(across));
        down *= 0.5 - 0.5 / max(1.0, length(down));
        // Right behind the edge of a piece, the next one begins.
        vec2 most = abs(across) + abs(down) + 0.5;
        at = clamp(at, piece.xy + most, piece.xy + piece.zw - most);
        color = textureLod(store, (at + across + down) * one, 0.0) + textureLod(store, (at + across - down) * one, 0.0);
        color += textureLod(store, (at - across + down) * one, 0.0) + textureLod(store, (at - across - down) * one, 0.0);
        color *= 0.25;
      } else {
        color = textureLod(store, at * one, 0.0);
      }`;
const FRAGMENT = rewrite(FLAT.fragment, [
  [AT_ONCE, FOUR],
  ["flat in vec2 lies;", "flat in vec2 lies;\nflat in float thick;\nin float lighter;"],
  [
    `    color *= body;
    if (body < 1.0 && halo.a > 0.0) {
      color += halo * blurred() * (1.0 - body);
    }`,
    SIDE,
  ],
]);

export const PROGRAM: Program = {
  vertex: VERTEX,
  fragment: FRAGMENT,
  inputs: [...(FLAT.inputs ?? []), [(SHAPE + STANDS) * 4, "halves"]],
  covers: FLAT,
};
