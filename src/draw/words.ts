// The words of a drawing as types. Each one hands on a chain that knows a bit more. So the
// compiler knows every box, and an editor lists only the words that fit.
import type { Kind, Place } from "#bones/tree";
import type {
  HOLDS_NOTHING,
  NOTHING_OWN,
  SAY_WHICH,
  SAYS_NOTHING,
  TWIN,
  WORDS_FIRST,
} from "#draw/sentences";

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
  /**
   * It sits at this side. In each direction that it names it's only as big as its content:
   * `top` names one, `top left`, `top middle` and `middle` both.
   */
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
  /** An arrow to a box of this drawing: `.to("Ask", "opens")`. Where a link leads, code says. */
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
  <const V extends string | Boxes>(
    inside: V extends string ? Instead<V, NoWords<K>> : V,
  ): V extends string ? Next<K, F, true> : Drawn<K, F, V>;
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
/**
 * A sentence in the place of what stands in the brackets. V is in it, because the compiler learns
 * what V is only where it stands. And whatever is refused hands on what it would have made: so
 * nothing more is said about the rest of the chain.
 */
type Instead<V, Sentence> = V extends Sentence ? V : Sentence;
type NoWords<K> = K extends "box" | "row" | "column" ? typeof SAYS_NOTHING : typeof WORDS_FIRST;
type NoBoxes<K> = K extends "box" ? typeof HOLDS_NOTHING : typeof SAY_WHICH;

/** A box that holds nothing. */
export interface Plain<K extends Start, F extends string = never>
  extends Words<K, F, false>, Turns<K, F> {
  <const V extends string | Boxes>(
    nothing: V extends string ? Instead<V, NoWords<K>> : Instead<V, NoBoxes<K>>,
  ): V extends string ? Plain<K, F> : Drawn<K, F, V>;
}
/** A kind, which can show words. */
export interface Says<K extends Start> extends Words<K, never, false>, Turns<K, never> {
  /** What the screen says. Without words here, code gives them. */
  <const V extends string | Boxes>(
    words: V extends string ? V : Instead<V, NoBoxes<K>>,
  ): V extends string ? Plain<K, "says"> : Drawn<K, never, V>;
}
/** A part used again. */
export interface Part<F extends string> extends Words<"part", F, false> {
  (nothing: typeof NOTHING_OWN): Part<F>;
}
/** A screen that has said something. What is inside goes from top to bottom, unless it says `row`. */
export interface Page<F extends string = never>
  extends Words<"screen", F, true>, Holds<"screen", F> {
  /** What is inside goes from left to right. */
  readonly row: Page<F>;
}
/** A screen. */
export interface Screen extends Words<"screen", never, true> {
  /** What is inside, or the title of the page. */
  <const V extends string | Boxes>(
    insideOrTitle: V,
  ): V extends string ? Page<"says"> : Drawn<"screen", never, V>;
  /** What is inside in each of its states: `.states({ empty: { ... }, filled: { ... } })`. */
  states<const S extends States>(states: NoTwins<S>): Drawn<"screen", never, InStates<S>>;
  /** What is inside goes from left to right. */
  readonly row: Page;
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
type Twin<N extends string> = { readonly [M in `${N} ${typeof TWIN}`]: true };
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
