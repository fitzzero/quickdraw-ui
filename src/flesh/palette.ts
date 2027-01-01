// The colors of a look, each one once, by day and at night. Whoever says `brand` in a look gets the one or the other, depending on which
// side it's for. So a look says everything only once. And out of each color come others: a bit darker, or half see-through.
import { brightness } from "#skin/lab";
import { faded, mixColor } from "#skin/mix";
import type { Color, Far, Paint, Tone, WholeLook } from "#skin/skin";

/** A color by day, and at night. */
type Pair = readonly [day: Color, night: Color];
export type Side = "day" | "night";
const [WHITE, BLACK] = [0xffffffff, 0x000000ff];

/** `const { page, ink, brand } = palette({ brand: [0x2155c4ff, 0x3a6fe0ff], ... })`. A single number is the same on both sides. */
export const palette = <const P extends Readonly<Record<string, Color | Pair>>>(
  colors: P,
): { readonly [N in keyof P]: Tone } =>
  Object.fromEntries(
    Object.entries(colors).map(([name, color]) => [
      name,
      typeof color === "number" ? tone(color, color) : tone(...color),
    ]),
  ) as { readonly [N in keyof P]: Tone };

/** One of them, with all that comes out of it. */
const tone = (day: Color, night: Color): Tone => new Made(day, night) as unknown as Tone;
/** Only its two numbers are to be seen for whoever goes through a look. `on` has an `on` again, so there would be no end to it. */
class Made implements Readonly<Record<Side, Color>> {
  readonly day: Color;
  readonly night: Color;
  constructor(day: Color, night: Color) {
    this.day = day;
    this.night = night;
  }
  mix(other: Paint, much: number): Tone {
    const [day, night] = typeof other === "number" ? [other, other] : [other.day, other.night];
    return tone(mixColor(this.day, day, partOf(much)), mixColor(this.night, night, partOf(much)));
  }
  at(much: number): Tone {
    return tone(faded(this.day, partOf(much)), faded(this.night, partOf(much)));
  }
  lighter(much: number): Tone {
    return this.mix(WHITE, much);
  }
  darker(much: number): Tone {
    return this.mix(BLACK, much);
  }
  get on(): Tone {
    return tone(readable(this.day), readable(this.night));
  }
}
/** With more than all of a color, or less than nothing, it would run over into the next one. */
const partOf = (hundredths: number): number => Math.min(100, Math.max(0, hundredths)) / 100;
/** White, wherever one can read that. Else black, and then that stands out even more. */
const readable = (color: Color): Color => (1.05 / (brightness(color) + 0.05) < 4.5 ? BLACK : WHITE);

/** By what it can do, and not by its class: a look and `dress` can come out of two copies of this file. */
const isTone = (one: object): one is Tone => "mix" in one && typeof one.mix === "function";
/** A look with colors out of a palette, by day or at night: nothing is left in it but numbers. */
export function sided(look: WholeLook, side: Side): WholeLook<Color>;
export function sided(far: Far, side: Side): Far<Color>;
export function sided(one: unknown, side: Side): unknown {
  if (typeof one !== "object" || one === null) {
    return one;
  }
  if (isTone(one)) {
    return one[side];
  }
  const said = Object.entries(one);
  const all = said
    .map(([name, own]) => [name, sided(own, side)] as const)
    .filter(([, own]) => own !== undefined);
  // Only the other side says something about that. So it isn't there on this one, and nothing empty stays in its place.
  if (all.length === 0 && said.length > 0) {
    return undefined;
  }
  return Array.isArray(one) ? all.map(([, own]) => own) : Object.fromEntries(all);
}
/** Whether any of its colors is another one at night. */
export const hasPairs = (one: unknown): boolean =>
  typeof one === "object" &&
  one !== null &&
  (isTone(one) ? one.day !== one.night : Object.values(one).some(hasPairs));
/** Two sides of the same thing as one. Only its colors can differ, and some of those can be there on one side only. */
export function paired<T>(day: T, night: T): T {
  const one = day ?? night;
  if (typeof one === "number") {
    return (day === night ? day : tone(day as Color, night as Color)) as T;
  }
  if (typeof one !== "object" || one === null) {
    return one;
  }
  const all = Object.keys({ ...(day as object), ...(night as object) }).map((name) => {
    const key = name as keyof T;
    return [name, paired(day?.[key], night?.[key])] as const;
  });
  return (Array.isArray(one) ? all.map(([, own]) => own) : Object.fromEntries(all)) as T;
}
