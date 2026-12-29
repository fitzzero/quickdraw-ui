// How far apart two colors are. Colors that say which thing is which have to be apart for everybody, and nobody can judge that
// by eye who sees all of them. So it's calculated, and a test holds every look against it.
import { type Lab, labOf, type Light, lightOf } from "#skin/lab";
import type { Color } from "#skin/skin";

/** Whoever has one of the two common kinds of red-green color blindness sees so much of each part: Machado and others, 2009. */
const BLIND: readonly (readonly Light[])[] = [
  [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
];
const seenBy = (light: Light, eyes: readonly Light[]): Light =>
  eyes.map((parts) => {
    const much = parts.reduce((sum, part, k) => sum + part * (light[k] ?? 0), 0);
    return Math.min(1, Math.max(0, much));
  }) as unknown as Light;
const between = (one: Lab, other: Lab): number =>
  Math.hypot(...one.map((part, k) => part - (other[k] ?? 0))) * 100;

export interface Apart {
  /** For most people. From 15 on, nobody has to look twice. */
  readonly seen: number;
  /** For somebody with red-green color blindness, whichever of the two kinds is worse. 8 is enough when a name stands beside it. */
  readonly blind: number;
}
export const ENOUGH: Apart = { seen: 15, blind: 8 };
/** In hundredths of the way from black to white. */
export function apart(one: Color, other: Color): Apart {
  const [a, b] = [lightOf(one), lightOf(other)];
  const far = BLIND.map((eyes) => between(labOf(seenBy(a, eyes)), labOf(seenBy(b, eyes))));
  return { seen: between(labOf(a), labOf(b)), blind: Math.min(...far) };
}
