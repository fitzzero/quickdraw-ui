// What a look can say for a color: a number, one out of its palette, or a few that run into each other. And what its page lies on. A
// skin only has numbers, and `dress` in src/flesh makes them.
import type { Color } from "#skin/skin";

/** In hundredths, so a quarter is 25. The compiler says so when somebody writes 0.25. */
type Hundredths<N extends number> = `${N}` extends `0.${string}`
  ? "these are hundredths, so a quarter is 25 and not 0.25"
  : N;
/** A color by day and at night, as `palette` in src/flesh makes it. */
export interface Tone {
  readonly day: Color;
  readonly night: Color;
  /** Only so much of it: with 25, three quarters of what lies below it shine through. */
  readonly at: <const N extends number>(much: Hundredths<N>) => Tone;
  /** So far on the way to another color. With the color of the words, that's darker by day and lighter at night. */
  readonly mix: <const N extends number>(other: Paint, much: Hundredths<N>) => Tone;
  /** So far on the way to white, or to black. */
  readonly lighter: <const N extends number>(much: Hundredths<N>) => Tone;
  readonly darker: <const N extends number>(much: Hundredths<N>) => Tone;
  /** What one can read on it, when nothing shines through: white, or black where nobody could read that. */
  readonly on: Tone;
}
/** What a look can say for a color: a number, or one out of its palette. */
export type Paint = Color | Tone;
/** Two or three colors that run into each other. */
export interface Run<C = Paint> {
  readonly from: C;
  /** The one in the middle. */
  readonly via?: C;
  readonly to: C;
  /** Which way it goes. Without it, that's down. */
  readonly goes?: "down" | "right" | "down right" | "up right";
}

/** What the page lies on. */
export interface Behind<C = Paint> {
  readonly fill: C | Run<C>;
  /** One every so many pixels, and so large from its middle to its edge. */
  readonly dots?: { readonly every: number; readonly size: number; readonly ink: C };
  readonly far?: Far<C>;
}
/**
 * Two soft lights far behind the page, as of a city at night: one a bit to the left of its middle, and one a bit to the right.
 * How much one sees of a color says how strong its light is.
 */
export interface Far<C = Paint> {
  readonly from: C;
  readonly to: C;
}
