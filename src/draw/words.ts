// The words of a drawing as types. Each one hands on a chain that knows a bit more. So the
// compiler knows every box, and an editor lists only the words that fit.
import type { Kind, Place } from "#bones/tree";

/** What a box starts with. A "part" repeats another box. */
type Start = Kind | "box" | "row" | "column" | "part";

declare const drawn: unique symbol;
/** What the types know about a box: its start, facts such as "to Ask", and what is inside it. */
export interface Drawn<K = unknown, F = unknown, In = unknown> {
  readonly [drawn]: readonly [start: K, facts: F, inside: In];
}
/** Any box but a screen, which stands only at the top. */
interface AnyBox extends Drawn<Exclude<Start, "screen">> {}
/** Boxes by their names. */
interface Boxes {
  readonly [name: string]: AnyBox;
}
/** The boxes of each state. */
interface States {
  readonly [state: string]: Boxes;
}

/** What every function has. Here it's private, so that no editor lists it. */
declare class Quiet {
  private apply;
  private arguments;
  private bind;
  private call;
  private caller;
  private length;
  private name;
  private prototype;
  private toString;
}
/** What can follow every start. H says whether the box holds others. */
interface Words<K extends Start, F extends string, H extends boolean>
  extends Quiet, Drawn<K, F, Readonly<Record<never, never>>> {
  /** It takes all the room the others leave. */
  readonly rest: Next<K, F, H>;
  /** One is drawn, any number can be there. */
  readonly many: Next<K, F | "many", H>;
  /** It can hold more than fits. */
  readonly scrolls: Next<K, F, H>;
  /** How wide it is. Without it, a box fills its column. In a row it's as wide as its content. */
  wide(size: number): Next<K, F, H>;
  /** How high it is. Without it, a box fills its row. In a column it's as high as its content. */
  high(size: number): Next<K, F, H>;
  /** It's a solid slab, this thick. */
  thick(size: number): Next<K, F, H>;
  /** It lies on another box, takes no room and covers it. A size or `at` makes it smaller. */
  over<const A extends string>(box: A): Next<K, F | `over ${A}`, H>;
  /** It sits at this side, only as big as its content. */
  at(place: Place): Next<K, F, H>;
  /** It stands behind another box, this far away. */
  behind<const A extends string>(box: A, distance?: number): Next<K, F | `near ${A}`, H>;
  /** It stands in front of another box, this far away. */
  inFrontOf<const A extends string>(box: A, distance?: number): Next<K, F | `near ${A}`, H>;
  /** It stands to the right of another box, this far away. */
  rightOf<const A extends string>(box: A, distance?: number): Next<K, F | `near ${A}`, H>;
  /** It stands to the left of another box, this far away. */
  leftOf<const A extends string>(box: A, distance?: number): Next<K, F | `near ${A}`, H>;
  /** It stands above another box, this far away. */
  above<const A extends string>(box: A, distance?: number): Next<K, F | `near ${A}`, H>;
  /** It stands below another box, this far away. */
  below<const A extends string>(box: A, distance?: number): Next<K, F | `near ${A}`, H>;
  /** Its front looks this many degrees to your left or right. */
  turned(degrees: number, side: "left" | "right"): Next<K, F, H>;
  /** It's there only in this state of the box around it. */
  onlyIn<const S extends string>(state: S): Next<K, F | `only in ${S}`, H>;
  /** An arrow to another box, and what happens then: `.to("Ask", "opens")`. */
  to<const A extends string>(box: A, does?: string): Next<K, F | `to ${A}`, H>;
}
/** The chain after one more word. */
type Next<K extends Start, F extends string, H extends boolean> = K extends "screen"
  ? Page<F>
  : H extends true
    ? Holder<K, F>
    : K extends "part"
      ? Part<F>
      : Plain<K, F>;

interface Holds<K extends Start, F extends string> {
  /** What is inside, in its order. */
  <const In extends Boxes>(inside: In): Drawn<K, F, In>;
  /** What is inside in each of its states: `.states({ empty: { ... }, filled: { ... } })`. */
  states<const S extends States>(states: NoTwins<S>): Drawn<K, F, InStates<S>>;
}
/** A row or a column: it holds boxes. */
export interface Holder<K extends Start, F extends string = never>
  extends Words<K, F, true>, Holds<K, F> {}

interface Turns<K extends Start, F extends string> {
  /** It holds boxes, from left to right. */
  readonly row: Holder<K, F>;
  /** It holds boxes, from top to bottom. */
  readonly column: Holder<K, F>;
}
// Sentences as types: the compiler shows them when something else stands in the brackets.
type HoldsNothing = "a box that holds others is a row({ ... }) or a column({ ... })";
type SayWhich = "a box that holds others says .row or .column before its boxes";
type NothingOwn = "a part used again can't hold anything of its own";

/** A box that holds nothing. */
export interface Plain<K extends Start, F extends string = never>
  extends Words<K, F, false>, Turns<K, F> {
  (boxes: K extends "box" ? HoldsNothing : SayWhich): never;
}
/** A kind, which can show words. */
export interface Says<K extends Start> extends Words<K, never, false>, Turns<K, never> {
  /** What the screen says. Without words here, code gives them. */
  <const V extends string | Boxes>(words: V extends string ? V : SayWhich): Plain<K, "says">;
}
/** A part used again. */
export interface Part<F extends string> extends Words<"part", F, false> {
  (boxes: NothingOwn): never;
}
/** A screen. What is inside goes from top to bottom, unless it says `row`. */
export interface Page<F extends string = never> extends Words<"screen", F, true> {
  /** What is inside, or the title of the page. */
  <const V extends string | Boxes>(
    insideOrTitle: V,
  ): V extends string ? Page<F | "says"> : Drawn<"screen", F, V>;
  /** What is inside in each of its states: `.states({ empty: { ... }, filled: { ... } })`. */
  states<const S extends States>(states: NoTwins<S>): Drawn<"screen", F, InStates<S>>;
  /** What is inside goes from left to right. */
  readonly row: Page<F>;
}

/** Two boxes in one box need two names, also when they are never there at the same time. */
type NoTwins<S> = {
  readonly [T in keyof S]: {
    readonly [N in keyof S[T]]: N extends Others<S, T> ? Twin<N & string> : S[T][N];
  };
};
/** The names in all states but this one. */
type Others<S, T extends keyof S> = {
  [Q in keyof S]: Q extends T ? never : keyof S[Q];
}[keyof S];
type Twin<N extends string> = {
  readonly [M in `${N} is in another state too: give one of them another name`]: true;
};
/** What is inside, whatever state it belongs to. */
type InStates<S> = {
  readonly [N in { [T in keyof S]: keyof S[T] }[keyof S]]: {
    [T in keyof S]: N extends keyof S[T]
      ? S[T][N] extends Drawn<infer K, infer F, infer In>
        ? Drawn<K, F | `only in ${T & string}`, In>
        : never
      : never;
  }[keyof S];
};
