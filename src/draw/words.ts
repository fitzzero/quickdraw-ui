// The words of a drawing as types. Each one hands on a chain that knows a bit more. So the
// compiler knows every box, and an editor lists only the words that fit.
import type { Takes } from "#bones/takes";
import type { Kind, Place } from "#bones/tree";
import type { Press } from "#draw/needs";
import type {
  AMONG,
  HOLDS_NOTHING,
  NOTHING_OWN,
  SAY_WHICH,
  SAYS_NOTHING,
  SHOWS_NOTHING,
  TWIN,
  WORDS_FIRST,
} from "#draw/sentences";
import type { Linked } from "#engine/linked";
import type { Words as Written } from "#engine/marks";

/** What a box starts with. A "part" repeats another box. */
type Start = Kind | "box" | "row" | "column" | "table" | "part";
/** What can be on. */
type Turning = "button" | "link" | "toggle" | "tick";
/** What shows words. */
type Speaking = "title" | "text" | "field" | "choice" | Turning;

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
  readonly rest: Next<K, F | "rest", H>;
  /** One is drawn, any number can be there. */
  readonly many: Next<K, F | "many", H>;
  /** It can hold more than fits, and opens at its first entry. */
  readonly scrolls: Next<K, F | "scrolls", H>;
  /** The same, but it opens at its last entry, such as the newest message of a chat. */
  readonly scrollsFromTheEnd: Next<K, F | "scrolls", H>;
  /** How wide it is. Without it, a box fills its column. In a row it's as wide as its content. */
  wide(size: number): Next<K, F | "wide", H>;
  /** How high it is. Without it, a box fills its row. In a column it's as high as its content. */
  high(size: number): Next<K, F | "high", H>;
  /** It's a solid slab, this thick. */
  thick(size: number): Next<K, F, H>;
  /** It lies on another box, takes no room and covers it. A size or `at` makes it smaller. */
  over<const A extends string>(box: A): Next<K, F | `over ${A}`, H>;
  /**
   * It sits at this side. In each direction that it names it's only as big as its content:
   * `top` names one, `top left`, `top middle` and `middle` both.
   */
  at<const P extends Place>(place: P): Next<K, F | `at ${P}`, H>;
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
  /**
   * Where one sees it, code says that draws on the same page: a name at its line in a chart, or a word in a scene. Until then,
   * it isn't there. It keeps its room among the others.
   */
  readonly placed: Next<K, F | "placed", H>;
  /** It's there only in this state of the box around it. */
  onlyIn<const S extends string>(state: S): Next<K, F | `only in ${S}`, H>;
  /** An arrow to a box of this drawing: `.to("Ask", "opens")`. Where a link leads, code says. */
  to<const A extends string>(box: A, does?: string): Next<K, F | `to ${A}`, H>;
}
/** What can also follow a button, a link, a field, a choice, a slider or a toggle. */
interface Usable<K extends Start, F extends string, H extends boolean> {
  /** It's there, but nobody can use it. So code has nothing to give for it. */
  readonly disabled: Next<K, F | "disabled", H>;
}
/** And what can follow a button, a link or a toggle. */
interface Turned<K extends Start, F extends string, H extends boolean> {
  /**
   * A toggle that is on. Without this, it's off. For a button or a link: it's the one that somebody has chosen, such as
   * the tab one is on. In a page, code can say something else.
   */
  readonly on: Next<K, F, H>;
}
/** What can also follow a text. */
interface Meant<F extends string, H extends boolean> {
  /**
   * It's for this field, this choice, this slider or this switch: `text("E-mail address").for("Email")`. Before that, it's its label,
   * and whoever presses it is in the field. After it, it's a hint. And with `.onlyIn("wrong")`, it says what is wrong with what somebody
   * has typed.
   */
  for<const A extends string>(field: A): Next<"text", F | `for ${A}`, H>;
}
/** What can also follow a title, a text, a button or a link. */
export interface Lined<K extends Start, F extends string, H extends boolean> {
  /** At most so many lines. Words that don't fit end in "…". */
  lines(count: number): Next<K, F | "high", H>;
  /** At most so many lines. Words that don't fit end in "…". */
  linesUpTo(most: number): Next<K, F | "high", H>;
}
/** What can also follow a field. */
interface Typed<F extends string, H extends boolean> {
  /**
   * What somebody types there: `takes("email")`. A phone shows the right keys for that, and the browser can fill it in. With `"files"` or
   * `"picture"`, nobody types: they choose some, take a photo with a phone, or drop them on the field.
   */
  takes<const T extends Takes>(what: T): Next<"field", F | `takes ${T}`, H>;
  /** It's always so many lines high. Whatever doesn't fit rolls in it. */
  lines(count: number): Next<"field", F | "high", H>;
  /** It's one line high at first, and grows up to so many while somebody writes. */
  linesUpTo(most: number): Next<"field", F | "high", H>;
}
type WithWraps<K extends Start, F extends string, H extends boolean, T> = [
  Extract<K | F, "row">,
] extends [never]
  ? T
  : [Extract<F, "wraps">] extends [never]
    ? T & Wraps<K, F, H>
    : T;
/** The chain after one more word. */
type Next<K extends Start, F extends string, H extends boolean> = WithWraps<
  K,
  F,
  H,
  "says" extends F ? (K extends Speaking ? Said<K, F, H> : Chained<K, F, H>) : Chained<K, F, H>
>;
/** It has words that the screen shows. */
type Said<K extends Speaking, F extends string, H extends boolean> = Chained<K, F, H> &
  Worded<K, F, H>;
export interface Worded<K extends Speaking, F extends string, H extends boolean> {
  /**
   * These words are only an example, such as a name in a list. One sees them where somebody draws. In a page that runs,
   * code gives the real ones.
   */
  readonly example: Next<K, Exclude<F, "says">, H>;
}
export interface Wraps<K extends Start, F extends string, H extends boolean> {
  /** Whatever doesn't fit beside the others begins the next line. */
  readonly wraps: Next<K, F | "wraps", H>;
}
type Chained<K extends Start, F extends string, H extends boolean> = K extends "screen"
  ? Page<F>
  : K extends "choice"
    ? ChoiceChain<F>
    : K extends "slider"
      ? PlainSlider<F>
      : H extends true
        ? K extends "field"
          ? FieldWith<F>
          : K extends "text"
            ? TextWith<F>
            : K extends "title"
              ? Holder<"title", F> & Lined<"title", F, true>
              : K extends "button" | "link"
                ? ControlWith<K, F> & Lined<K, F, true>
                : K extends Turning
                  ? ControlWith<K, F>
                  : Holder<K, F>
        : K extends "part"
          ? Part<F>
          : K extends "field"
            ? PlainField<F>
            : K extends "text"
              ? PlainText<F>
              : K extends "title"
                ? Plain<"title", F> & Lined<"title", F, false>
                : K extends "button" | "link"
                  ? Control<K, F> & Lined<K, F, false>
                  : K extends Turning
                    ? Control<K, F>
                    : Plain<K, F>;
type ChoiceChain<F extends string> = [Extract<F, "row" | "column">] extends [never]
  ? [Extract<F, `takes ${string}`>] extends [never]
    ? [Extract<F, "several">] extends [never]
      ? PlainChoice<F>
      : SeveralChoice<F>
    : [Extract<F, "several">] extends [never]
      ? SearchChoice<F>
      : SearchSeveralChoice<F>
  : [Extract<F, "several">] extends [never]
    ? OpenChoice<F>
    : OpenSeveralChoice<F>;

interface Holds<K extends Start, F extends string> {
  /** What is inside, in its order. */
  <const V extends string | Boxes>(
    inside: V extends string ? Instead<V, NoWords<K>> : V,
  ): V extends string ? Next<K, F, true> : Drawn<K, F, V>;
  /** What is inside in each of its states: `.states({ empty: { ... }, filled: { ... } })`. */
  states<const S extends States>(states: NoTwins<S>): Drawn<K, F, InStates<S>>;
}
/** A row, a column or a table: it holds boxes. */
export interface Holder<K extends Start, F extends string = never>
  extends Words<K, F, true>, Holds<K, F> {}

interface Turns<K extends Start, F extends string> {
  /** It holds boxes, from left to right. */
  readonly row: Next<K, F | "row", true>;
  /** It holds boxes, from top to bottom. */
  readonly column: Next<K, F, true>;
}
/**
 * A sentence in the place of what stands in the brackets. V is in it, because the compiler learns
 * what V is only where it stands. And whatever is refused hands on what it would have made: so
 * nothing more is said about the rest of the chain.
 */
type Instead<V, Sentence> = V extends Sentence ? V : Sentence;
type NoWords<K> = K extends "box" | "row" | "column" | "table"
  ? typeof SAYS_NOTHING
  : typeof WORDS_FIRST;
type NoBoxes<K> = K extends "box" ? typeof HOLDS_NOTHING : typeof SAY_WHICH;

/** A box that holds nothing. */
export interface Plain<K extends Start, F extends string = never>
  extends Words<K, F, false>, Turns<K, F> {
  <const V extends string | Boxes>(
    nothing: V extends string ? Instead<V, NoWords<K>> : Instead<V, NoBoxes<K>>,
  ): V extends string ? Plain<K, F> : Drawn<K, F, V>;
}
/** A button, a link or a toggle that holds nothing, and one that holds boxes. */
export interface Control<K extends Turning, F extends string>
  extends Plain<K, F>, Usable<K, F, false>, Turned<K, F, false> {}
export interface ControlWith<K extends Turning, F extends string>
  extends Holder<K, F>, Usable<K, F, true>, Turned<K, F, true> {}
/** The same for a field. That's never on, and it can have many lines. */
export interface PlainField<F extends string>
  extends Plain<"field", F>, Usable<"field", F, false>, Typed<F, false> {}
export interface FieldWith<F extends string>
  extends Holder<"field", F>, Usable<"field", F, true>, Typed<F, true> {}
/** One or several out of a list. It holds no boxes, and what there is to choose from comes from code. */
export interface OpenSeveralChoice<F extends string>
  extends Words<"choice", F, false>, Usable<"choice", F, false> {}
/** A searchable choice for any number of options, where each chosen one stands in the field. */
export interface SearchSeveralChoice<F extends string>
  extends Words<"choice", F, false>, Usable<"choice", F, false> {}
/** A searchable choice where one option is chosen, and `several` can still follow. */
export interface SearchChoice<F extends string> extends SearchSeveralChoice<F> {
  /** Any number of options can be chosen, and each stands in the field. */
  readonly several: Next<"choice", F | "several", false>;
}
/** An open choice where one option is chosen, and `several` can still follow. */
export interface OpenChoice<F extends string> extends OpenSeveralChoice<F> {
  /** All options lie open on the page, and one can choose any number of them. */
  readonly several: Next<"choice", F | "several", false>;
}
/** An open choice for any number of options, where `row` or `column` can still say which way they go. */
export interface SeveralChoice<F extends string> extends OpenSeveralChoice<F> {
  /** All options lie open on the page, side by side. */
  readonly row: Next<"choice", F | "row", false>;
  /** All options lie open on the page, below each other. */
  readonly column: Next<"choice", F | "column", false>;
  /** Somebody types into the choice to find options in its list. */
  takes(what: "search"): Next<"choice", F | "takes search", false>;
}
/** A choice before `row`, `column`, `several` or `takes("search")` has said how one chooses. */
export interface PlainChoice<F extends string> extends OpenChoice<F>, SeveralChoice<F> {}
/** A knob on a line. It shows no words and holds no boxes, and between which numbers it goes comes from code. */
export interface PlainSlider<F extends string = never>
  extends Words<"slider", F, false>, Usable<"slider", F, false> {
  (nothing: typeof SHOWS_NOTHING): PlainSlider<F>;
}
/** And for a text, which can be for one of them. */
export interface PlainText<F extends string>
  extends Plain<"text", F>, Meant<F, false>, Lined<"text", F, false> {}
export interface TextWith<F extends string>
  extends Holder<"text", F>, Meant<F, true>, Lined<"text", F, true> {}

/** A kind, which can show words. */
export interface Says<K extends Start> extends Words<K, never, false>, Turns<K, never> {
  /** What the screen says. Without words here, code gives them. */
  <const V extends string | Boxes>(
    words: V extends string ? V : Instead<V, NoBoxes<K>>,
  ): V extends string ? Next<K, "says", false> : Drawn<K, never, V>;
}
/** The same for what somebody can use. */
export interface SaysUsed<K extends Start> extends Says<K>, Usable<K, never, false> {}
export interface SaysTurned<K extends Start> extends SaysUsed<K>, Turned<K, never, false> {}
export interface SaysField extends SaysUsed<"field">, Typed<never, false> {}
export interface SaysChoice extends PlainChoice<never> {
  /**
   * What stands there as long as nothing is chosen: `choice("Choose a size")`. Or the example options when all of them lie open on the
   * page: `choice("Small", "Medium", "Large").row`. Without words here, code gives them.
   */
  <const V extends string>(first: V, ...more: readonly string[]): Next<"choice", "says", false>;
}
export interface SaysText extends Says<"text">, Meant<never, false>, Lined<"text", never, false> {}
/** Some of the words that code gives to a text. */
interface Among {
  /**
   * A link in a text: `words("See ", link("the plan", "/plans/7"))`. It leads to an address, or in the place of that, a function says
   * what a press does. An address that would run something, such as `javascript:`, leaves only the words.
   */
  (says: string | Written, to: string | Press): Linked<typeof AMONG>;
}
/** The same for a link, which can also stand in a text. That comes last, or the compiler would speak of it whatever is wrong with a box. */
export interface SaysLink extends SaysTurned<"link">, Lined<"link", never, false>, Among {}
/** A part used again. */
export interface Part<F extends string> extends Words<"part", F, false> {
  (nothing: typeof NOTHING_OWN): Part<F>;
  /**
   * How one always sees that part here: `same("Sidebar").as("signed out")`. Everything in it that knows this state is in it,
   * whatever code says. Without it, code says so on each page.
   */
  as<const S extends string>(state: S): Part<F | `as ${S}`>;
}
/** A screen that has said something. What is inside goes from top to bottom, unless it says `row`. */
export interface Page<F extends string = never>
  extends Words<"screen", F, true>, Holds<"screen", F> {
  /** What is inside goes from left to right. */
  readonly row: Next<"screen", F | "row", true>;
}
/** A screen that has said nothing yet. */
export interface EmptyScreen extends Words<"screen", never, true> {
  /** What is inside, or the title of the page. */
  <const V extends string | Boxes>(
    insideOrTitle: V,
  ): V extends string ? Page<"says"> : Drawn<"screen", never, V>;
  /** What is inside in each of its states: `.states({ empty: { ... }, filled: { ... } })`. */
  states<const S extends States>(states: NoTwins<S>): Drawn<"screen", never, InStates<S>>;
  /** What is inside goes from left to right. */
  readonly row: Next<"screen", "row", true>;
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
