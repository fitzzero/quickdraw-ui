// What an app gives to a scene: pieces of floor, what stands on them, and from where one looks. All of it is in the numbers of
// the app. How large that is on the page, only the scene knows.
import type { Id } from "#engine/list";
import type { Spot } from "#engine/shape";
import type { SpacePen } from "#scene/pen";

/** A piece of the floor. How large it is goes with how much has room on it, so what is left empty is free. */
export interface Plot {
  readonly id: Id;
  readonly name: string;
  readonly size: number;
  /**
   * What somebody hears who can't see it. Without it, that's the name, and where there is more than has room, how much: "Pier: 38 of
   * 32, too full".
   */
  readonly says?: string | undefined;
}
interface Named {
  readonly id: Id;
  readonly name: string;
  /** What somebody hears who can't see it, such as "Crane 4, 5.4 kilowatts, 2.9 tons". Without it, that's the name. */
  readonly says?: string | undefined;
  /** What sort of thing it is. The look has a color for each. */
  readonly kind?: string | undefined;
  /** Somebody should look at it. A light on it blinks a few times and stays on, and its name is always there. */
  readonly calls?: boolean | undefined;
}
/** Two numbers at one glance: how much of the floor it takes, and how high it is. */
export interface Tower extends Named {
  /** The plot that it stands on. */
  readonly on?: Id | undefined;
  /** So much of that, counted as the `size` of a plot is. Twice as much takes twice the floor. */
  readonly floor: number;
  /** From 0 to the `most` of the scene. */
  readonly high: number;
}
/**
 * Something else than a tower. Its points count from 0 to 1: from the left side of its plot to the right one, from the floor up to
 * as high as a tower can be, and from the front to the back. Without `on`, that's the whole floor.
 */
interface InSpace extends Named {
  readonly on?: Id | undefined;
}
/** A line through these points. With two of them, it's a beam. */
export interface SceneLine extends InSpace {
  readonly through: readonly Spot[];
  readonly thick?: number | undefined;
  readonly glow?: number | undefined;
}
/** Glass between an upper and a lower edge, which have equally many points. */
export interface ScenePane extends InSpace {
  readonly upper: readonly Spot[];
  readonly lower: readonly Spot[];
}
export type Thing = Tower | SceneLine | ScenePane;
export const isWire = (thing: Thing): thing is SceneLine => "through" in thing;
/** Whatever is none of the others. A server can leave out what it doesn't know, and without its numbers it's still a tower. */
export const isTower = (thing: Thing): thing is Tower => !isWire(thing) && !("upper" in thing);

/** From where somebody looks, in degrees. */
export interface SceneStand {
  /** So far they have gone around to the right side of it. */
  readonly around: number;
  /** So far they look down on it. From 90, right above, all of it is flat: that's its front. */
  readonly above: number;
}
/** What a scene tells whoever draws something of their own into it. */
export interface SceneFloor {
  /** In milliseconds, evenly, and with nothing to do with the time of day. */
  readonly time: number;
  /** Somebody wants less motion. */
  readonly isCalm: boolean;
  /** Light only shines at night. */
  readonly isNight: boolean;
  /** Where a point is in space that counts from 0 to 1 over this plot. Without an `id`, that's the whole floor. */
  readonly on: (at: Spot, id?: Id) => Spot;
}

export interface SceneOptions {
  /** What it's about, for whoever can't see it. */
  readonly says: string;
  readonly things: readonly Thing[];
  /** Without any, all things share one floor. */
  readonly plots?: readonly Plot[] | undefined;
  /** What the highest tower that there can be has. */
  readonly most: number;
  /**
   * Without it, that's `"even"`: twice as much is twice as high, as one reads it. With `"root"`, four times as much is only twice as
   * high. So one also sees what is small beside something large, but nobody can read any more how much larger that is.
   */
  readonly grows?: "root" | "even" | undefined;
  /** When it changes, the camera flies there. A phone, and whoever wants less motion, begin right above. */
  readonly stand?: SceneStand | undefined;
  /** A hand can pull it around. */
  readonly canTurn?: boolean | undefined;
  /** This one is lit, and its name is there. */
  readonly chosen?: Id | undefined;
  /** So many of the highest towers have a name while nobody points at any. */
  readonly named?: number | undefined;
  readonly onPoint?: ((id: Id | undefined) => void) | undefined;
  readonly onPress?: ((id: Id) => void) | undefined;
  /** What the boxes of its names are called in the drawing. Without it, that's `Thing` and `Plot`. */
  readonly words?: { readonly thing?: string; readonly plot?: string } | undefined;
  /** When it lies behind a page: the box whose room it takes there. What stands around that can cover a bit of it. */
  readonly within?: string | undefined;
  /**
   * Draws something of one's own on the floor, below everything that stands there. It says after how many milliseconds it wants to
   * do that again: 0 for the next picture, and nothing when it can stay.
   */
  readonly draw?: ((pen: SpacePen, ground: SceneFloor) => number | undefined) | undefined;
}
