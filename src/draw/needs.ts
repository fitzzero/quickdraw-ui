// What each box needs from code, as types. bones/needs.ts works out the same for running code,
// and a test holds the two together.
import type { Drawing } from "#draw/check";
import type { Drawn } from "#draw/words";
import type { Words } from "#engine/marks";
import type { Sketch } from "#engine/sketch";

declare global {
  /** What somebody gives to a field is the browser's own. On iOS there is none, and nobody else asks what's in it. */
  interface File {}
}

/** What happens on a press. `null` says that nothing can be pressed now. */
export type Press = (() => void) | null;
/** Whatever lies over something can be closed: by Escape, by the back button, or by a press beside it. */
interface Closing {
  onClose?: Press;
}
interface Faulty {
  /**
   * What is wrong with it right now, such as "That's no address". As long as it has words, the text says them that is `for` this one and
   * `only in wrong`, the field, the choice, the slider or the switch looks like it, and whoever listens hears them. With `true`, that
   * text says what the drawing says.
   */
  readonly wrong?: string | boolean | undefined;
}
interface Called {
  /**
   * What it's called for whoever can't see it, when its words don't say that. That's for a sign in each row of a list, such
   * as "Options for Passport". Without this, a sign is called like its box.
   */
  readonly called?: string;
}
// `says` are the thing's words, in place of those in the drawing. Whether the screen shows them
// or an icon is up to the look. Without words in the drawing, code has to give them.
/** `on`: it's the one that somebody has chosen, such as the tab one is on. Without it, the drawing says that. */
interface Chosen extends Called {
  readonly says?: string;
  readonly on?: boolean;
  /**
   * For the head of a table: its rows are sorted by this column, from the smallest one down with `"up"`, or from the largest.
   * It only says so. The app sorts them, and hands them on in that order.
   */
  readonly sorted?: "up" | "down" | undefined;
}
export type Button = Press | ({ readonly onPress: Press } & Chosen);
/** Where it goes. */
export type Link = string | ({ readonly to: string } & Chosen);
export interface Field extends Faulty {
  /**
   * What stands in it, and `""` for nothing. It's always text, and the same for everybody: a day is `"2027-03-12"`, a time `"18:30"` and
   * a color `"#2155c4"`, however the reader writes them.
   */
  readonly value: string;
  /** `null` says that nobody can type now. It keeps its words, the focus and the cursor. */
  readonly onType: ((text: string) => void) | null;
  readonly onEnter?: () => void;
  /** With this, Escape belongs to the field, and doesn't close the dialog around it. */
  readonly onEscape?: () => void;
  /**
   * The focus has gone elsewhere. It doesn't come when the field is gone as well: whoever has taken that away, as with a
   * press on "Save", knows it already.
   */
  readonly onLeave?: () => void;
  readonly says?: string;
  /** One sees a password, and not only a dot for each letter: `true` after a press on a button such as "Show password". */
  readonly shown?: boolean;
  /**
   * For a day, a time or a number: the first and the last one that make sense, such as today, written as in `value`. The device offers
   * nothing else then. Somebody can still type it, and code hears of that and says what is `wrong`.
   */
  readonly least?: string | number | undefined;
  readonly most?: string | number | undefined;
}
/** What a field gets that takes files or a picture. */
export interface Files extends Faulty {
  /**
   * Somebody has chosen these, taken a photo with their phone, or dropped them there. The field goes on showing its own words, so what
   * becomes of them the app says. For a picture, it's only pictures, whatever somebody drops. `null` says that nobody can give any now.
   */
  readonly onFiles: ((files: readonly File[]) => void) | null;
  /** More than one can come at once. Without this, it's only the first. */
  readonly several?: boolean;
  readonly says?: string;
}
/** One of those that somebody can choose. A text or a number is its own words. */
export type Option = string | number | { readonly id: string | number; readonly says: string };
/** One out of a list. Either the device opens that list, or `row` or `column` lays all options open on the page. */
export interface Choice extends Called, Faulty {
  /** The chosen one, by its `id`. With `null` nothing is chosen, and a closed choice shows the words of the drawing. */
  readonly value: string | number | null;
  /** All that there is to choose from. It's `undefined` as long as nobody knows, and then nobody can choose. */
  readonly options: readonly Option[] | undefined;
  /** Gets the `id` of the one that somebody has chosen. `null` says that nobody can choose now. */
  readonly onChoose: ((value: never) => void) | null;
  readonly says?: string;
}
/** Any number out of a list, all open on the page. */
export interface ChoiceSeveral extends Called, Faulty {
  /** The chosen ones, by their `id`s. With `[]` nothing is chosen. */
  readonly value: readonly (string | number)[];
  /** All that there is to choose from. It's `undefined` as long as nobody knows, and then nobody can choose. */
  readonly options: readonly Option[] | undefined;
  /** Gets the `id`s of the ones that are chosen now. `null` says that nobody can choose now. */
  readonly onChoose: ((values: never) => void) | null;
  readonly says?: string;
}
export interface Toggle extends Called, Faulty {
  readonly on: boolean;
  /** `null` says that nobody can turn it now. */
  readonly onToggle: ((on: boolean) => void) | null;
  readonly says?: string;
}
/** A number between two others, chosen with a knob on a line. */
export interface Slider extends Called, Faulty {
  /** Where the knob stands. With `null` there is none yet, and the first press or key brings it. */
  readonly value: number | null;
  /**
   * Gets the chosen number: when somebody lets go of the knob, presses the line somewhere else, or presses a key. `null` says that
   * nobody can choose now.
   */
  readonly onChoose: ((value: number) => void) | null;
  /**
   * Where the knob is while somebody pulls it, such as for words that say it. None of these numbers is chosen yet. Once somebody has chosen
   * one, `onChoose` gets that. And when nothing comes of it, this gets `null`, such as after Escape.
   */
  readonly onMove?: ((value: number | null) => void) | undefined;
  /** The number at the left end. Without it, that's 0. */
  readonly least?: number | undefined;
  /** And the one at the right end. Without it, that's 100. */
  readonly most?: number | undefined;
  /** How far it is from one number to the next, counted from `least`. Without it, that's 1. */
  readonly step?: number | undefined;
  /** What it's for. Nobody sees it, so somebody only hears that. */
  readonly says?: string;
}
interface Shows {
  /**
   * Its address. While it has none or it's on its way, and when it can't be loaded, one sees a letter in its place. A
   * server on another address has to allow that a page draws it: `Access-Control-Allow-Origin`.
   */
  readonly src: string | null | undefined;
  /** With `"whole"`, one sees all of it. Without that it fills its box, and what sticks out is cut off. */
  readonly fit?: "whole";
}
interface Said extends Shows {
  /** What it shows, for whoever can't see it. With `""` it's only decoration, and nobody hears of it. */
  readonly says: string;
  /** Whose first letter one sees. Without this, that's the one of `says`. With `""` there's none. */
  readonly letter?: string;
}
interface Lettered extends Shows {
  readonly says?: string;
  /** Whose first letter one sees. Nobody hears it, so that's for a face beside its name. */
  readonly letter: string;
}
/** What a picture of the drawing shows, such as somebody's face. Without this, it stays the cross that somebody drew. */
export type Picture = Lettered | Said;
/** Or something that code draws there by itself. */
type PictureOrSketch = Picture | Sketch;
/** An item is known by its `id`. A text or a number is its own. */
export type Item = string | number | { readonly id: string | number };
/** What `each` gives: a row for each item. The engine makes it again when its item or `shared` is another one. */
export interface Each<V> {
  readonly items: readonly Item[] | undefined;
  readonly row: (item: never, shared: never) => V;
  readonly shared: unknown;
  /** What the list is called for whoever can't see it: `{ ...each(dishes, DishRow), says: "Dishes" }`. Else it's called like its box. */
  readonly says?: string | undefined;
}

type Text<T> = T extends string ? T : never;
type Nothing = Readonly<Record<never, never>>;
type Has<F, Fact extends string> = [Extract<F, Fact>] extends [never] ? false : true;
type Inside<B> = B extends Drawn<unknown, unknown, infer In> ? In : never;
/** Several objects as one, so that a message shows what is in it. */
type Flat<T> = T extends infer U ? { -readonly [N in keyof U]: U[N] } : never;

/** What somebody can use. It's always called something, because not everybody can see it. */
interface Used {
  button: Button;
  link: Link;
  field: Field;
  choice: Choice;
  toggle: Toggle;
  tick: Toggle;
  slider: Slider;
}
type UsedOf<K extends keyof Used, F> = K extends "choice"
  ? Has<F, "several"> extends true
    ? ChoiceSeveral
    : Choice
  : K extends "field"
    ? Has<F, "takes files" | "takes picture"> extends true
      ? Files
      : Field
    : Used[K];
/**
 * The words, when the drawing leaves them to the code. In what one only reads, some of them can stand out. That stands there as
 * `string | Words` and has no name of its own, because the compiler would say that one instead of what somebody can give.
 */
type Says<F, W = string> = Has<F, "says"> extends true ? Nothing : { says: W };
/** In the drawing nobody can use it, so code may leave this out. What it gives all the same counts. */
type Off<F, V> = Has<F, "disabled"> extends true ? Partial<V> : V;
/** An arrow starts from it. */
type Pressed<F> = Has<F, `to ${string}`> extends true ? { onPress: Press } : Nothing;
/** What a box needs itself, as an object: a state or other boxes can stand beside it. */
type Own<K, F> = K extends keyof Used
  ? Off<F, Exclude<UsedOf<K, F>, string | Press>> & Says<F>
  : Pressed<F> & (K extends "title" | "text" ? Says<F, string | Words> : Nothing);
/** The same when nothing stands beside it. Then a single value needs no object. */
type Alone<K, F> = K extends keyof Used
  ? Has<F, "disabled"> extends true
    ? Flat<Own<K, F>> | (Has<F, "says"> extends true ? UsedOf<K, F> : string)
    : Has<F, "says"> extends true
      ? UsedOf<K, F>
      : Flat<Own<K, F>>
  : keyof Own<K, F> extends infer N
    ? [N] extends [never]
      ? never
      : [N] extends ["says"]
        ? string | Words
        : [N] extends ["onPress"]
          ? Press
          : Flat<Own<K, F>>
    : never;
/** What a picture can show, beside all that it needs. */
type Shown<K, F, More = Nothing> = K extends "picture"
  ? keyof (Pressed<F> & More) extends never
    ? PictureOrSketch
    : Flat<Pressed<F> & PictureOrSketch & More>
  : never;

/** The states that the boxes inside know. It's a property, or a message would show the helper's name. */
interface States<D, In> {
  readonly of: {
    [N in keyof In]: Seen<D, In[N]> extends [unknown, infer F, unknown]
      ? Exclude<
          F extends `only in ${infer S}` ? S : never,
          IsMistake<F> extends true ? "wrong" : never
        >
      : never;
  }[keyof In];
}
/** It says what is wrong with the field that it's for. That one knows whether something is, and code gives it the words. */
type IsMistake<F> = Has<F, `for ${string}`> extends true ? Has<F, "only in wrong"> : false;
/** The names of all fields, choices, sliders and switches that have a text, such as their label. That says what they are for. */
type Labelled<In> = {
  [N in keyof In]: In[N] extends Drawn<unknown, infer F, infer Boxes>
    ?
        | (IsMistake<F> extends true ? never : F extends `for ${infer A}` ? Last<A> : never)
        | Labelled<Boxes>
    : never;
}[keyof In];
type PlainWord =
  | "box"
  | "row"
  | "column"
  | "table"
  | "screen"
  | "button"
  | "link"
  | "text"
  | "title"
  | "picture"
  | "image"
  | "icon"
  | "field"
  | "choice"
  | "toggle"
  | "switch"
  | "tick"
  | "slider"
  | "model";
type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
type Digits<S extends string> = S extends `${Digit}${infer R}`
  ? R extends ""
    ? true
    : Digits<R>
  : false;
type IsPlainTail<S extends string> = S extends ""
  ? true
  : S extends ` ${infer R}`
    ? Digits<R>
    : Digits<S>;
type AfterPlain<S extends string, W extends string = PlainWord> = W extends unknown
  ? S extends `${W}${infer R}`
    ? R
    : never
  : never;
type IsPlainName<N extends string> = N extends ""
  ? true
  : true extends IsPlainTail<AfterPlain<Lowercase<N>>>
    ? true
    : false;
/** An open choice and a slider show no words that say what they are for. */
type IsCalledByName<K, F> = K extends "choice"
  ? Has<F, "row" | "column" | "several">
  : K extends "slider"
    ? true
    : false;
/** Who needs no words from code: a mistake, whatever has a label, and an open choice or a slider whose name says what it is. */
type Spoken<D, K, F, N> = K extends "text"
  ? IsMistake<F> extends true
    ? "says"
    : never
  : K extends "field" | "choice" | "toggle" | "tick" | "slider"
    ? N extends Labelled<D>
      ? "says"
      : IsCalledByName<K, F> extends true
        ? IsPlainName<Text<N>> extends true
          ? never
          : "says"
        : never
    : never;

/** The box at exactly this address. */
type At<In, A> = A extends keyof In
  ? In[A]
  : A extends `${infer N}.${infer Rest}`
    ? N extends keyof In
      ? At<Inside<In[N]>, Rest>
      : never
    : never;
/** The box a short address means. Where the name fits, nothing inside that box is looked at. */
type Search<In, A> = {
  [N in keyof In]: A extends N
    ? In[N]
    : A extends `${Text<N>}.${infer Rest}`
      ? Search<Inside<In[N]>, Rest> extends infer B
        ? [B] extends [never]
          ? Search<Inside<In[N]>, A>
          : B
        : never
      : Search<Inside<In[N]>, A>;
}[keyof In];
/** The box an address means: the exact one first, as the tree finds it too. */
type Find<In, A> = At<In, A> extends infer B ? ([B] extends [never] ? Search<In, A> : B) : never;

/** A box as `[kind, facts, inside]`. A part used again is what it repeats. */
type Seen<D, B> =
  B extends Drawn<infer K, infer F, infer In>
    ? Has<F, `same as ${string}`> extends true
      ? Seen<D, Find<D, Repeated<F>>> extends [infer OfPart, infer FactsOfPart, infer InPart]
        ? [OfPart, F | Lent<F, FactsOfPart>, InPart]
        : never
      : [Sort<K, In>, F, In]
    : never;
/** A picture that holds others only puts them in order, as a plain box does. */
type Sort<K, In> = K extends "picture" ? (keyof In extends never ? K : "box") : K;
type Repeated<F> = F extends `same as ${infer A}` ? A : never;
/** Whatever is said about the part counts here as well. Only its state doesn't, where the box says another one. */
type Lent<F, P> = Has<F, `only in ${string}`> extends true ? Exclude<P, `only in ${string}`> : P;

/**
 * `[address, value]` for each box inside. A third word says that code can leave it out, and it's another one for pictures:
 * those take no name away from the others. M is `undefined` when only a state shows them.
 */
type Needs<D, In, Before extends string, M> = {
  [N in keyof In]: Seen<D, In[N]> extends [infer K, infer F, infer Boxes]
    ? Need<D, K, F | Spoken<D, K, F, N>, Boxes, `${Before}${Text<N>}`, Maybe<F, M>>
    : never;
}[keyof In];
type Maybe<F, M> = Has<F, `only in ${string}`> extends true ? undefined : M;
/** Rows, what lies on top and a part used again get an object of their own. */
type Need<D, K, F, In, P extends string, M> =
  Has<F, "many"> extends true
    ? [P, Each<Row<D, K, F, In>> | M]
    : Has<F, `over ${string}`> extends true
      ? OnTop<Asks<D, K, F, In>, Together<D, K, F, In, Closing>, F, P, M>
      : K extends "picture"
        ? Loose<Has<F, `to ${string}`>, [P, Together<D, K, F, In, Nothing> | M]>
        : Has<F, `same as ${string}`> extends true
          ? Lasting<Loose<Asks<D, K, F, In>, Pair<P, Together<D, K, F, In, Nothing>, M>>, F>
          : Lasting<Among<K, F, States<D, In>["of"], P, M>, F> | Needs<D, In, `${P}.`, M>;
/** Whether code has to give it something, or something in it. For a picture, it never has to. */
type Asks<D, K, F, In> = [Alone<K, F> | Asked<D, In>] extends [never] ? false : true;
type Asked<D, In> = States<D, In>["of"] | WithoutPictures<Needs<D, In, "", never>>;
type WithoutPictures<E> = Exclude<E, [unknown, unknown, "picture"]>;
/** There are only pictures in it, or it's one. */
type Loose<IsAsked, E> = IsAsked extends true
  ? E
  : E extends [infer P, infer V]
    ? [P, V, "picture"]
    : E;
/** Code may leave out what the drawing says nobody can use. But its words are needed, when it has none. */
type Lasting<E, F> =
  Has<F, "disabled"> extends true
    ? Has<F, "says"> extends true
      ? E extends [infer P, infer V]
        ? [P, V, "optional"]
        : E
      : E
    : E;
type Pair<P, V, M> = [V] extends [never] ? never : [P, V | M];
/** A box among others. The unions are written out, so that a message shows them. */
type Among<K, F, S, P, M> = [S] extends [never]
  ? Pair<P, Alone<K, F>, M>
  : [Alone<K, F>] extends [never]
    ? [P, S | readonly S[] | null | M]
    : [P, Flat<Own<K, F> & { is: S | readonly S[] | null }> | M];
/** `null` when it's gone. When it needs nothing: whether it's there, unless a state says so. */
type OnTop<IsAsked, V, F, P, M> = IsAsked extends true
  ? [P, V | null | M]
  : Has<F, `only in ${string}`> extends true
    ? [P, { onClose: Press } | V | M, "optional"]
    : [P, boolean | { onClose: Press } | V | M];
/**
 * What a box needs together with everything inside it. More is what it can have besides. While only pictures are in it,
 * its single value can still stand alone.
 */
type Together<D, K, F, In, More> =
  Values<D, In> extends infer V
    ?
        | Shown<K, F, More>
        | (keyof V extends never
            ? AloneOr<Alone<K, F>, Own<K, F>, More>
            :
                | Flat<Own<K, F> & V & More>
                | ([Asked<D, In>] extends [never]
                    ? Extract<Alone<K, F>, string | Words | Press>
                    : never))
    : never;
/** A single value can stand alone still, or in an object with more. */
type AloneOr<V, O, More> = [V] extends [never]
  ? never
  : keyof More extends never
    ? V
    : [Extract<V, string | Press>] extends [never]
      ? Flat<O & More>
      : V | Flat<O & More>;
/** A row can always be pressed. And `on` says that it's the one that somebody has chosen, such as the one whose details one sees. */
interface Pressable {
  onPress?: Press;
  on?: boolean;
}
/** What one item needs. */
type Row<D, K, F, In> = RowOf<
  D,
  K,
  F,
  In,
  Has<F, `over ${string}`> extends true ? Closing : Nothing
>;
type RowOf<D, K, F, In, More> = [Alone<K, F>] extends [never]
  ? Flat<Values<D, In> & Pressable & More> | Shown<K, F, { onPress?: Press } & More>
  : Together<D, K, F, In, More>;

type Last<P> = P extends `${string}.${infer R}` ? Last<R> : Text<P>;
type IsUnion<U, V = U> = U extends unknown ? ([V] extends [U] ? false : true) : never;
/** Every name with the addresses it stands for. */
type ByName<E> = {
  [T in E as T extends [infer P, ...unknown[]] ? Last<P> : never]: T extends [infer P, ...unknown[]]
    ? P
    : never;
};
/** The name alone, or the address when two boxes have that name. */
type Key<P, Names> =
  Last<P> extends infer N extends keyof Names ? (true extends IsUnion<Names[N]> ? P : N) : never;
/** What everything inside a box needs, by name. `is` says its state: one, several, or none. */
type Values<D, In> =
  Needs<D, In, "", never> extends infer E
    ? [ByName<WithoutPictures<E>>, ByName<E>, States<D, In>["of"]] extends [
        infer Names,
        infer All,
        infer S,
      ]
      ? WithOptional<
          {
            [T in E | ([S] extends [never] ? never : ["is", S | readonly S[] | null]) as T extends [
              infer P,
              unknown,
            ]
              ? P extends "is"
                ? P
                : Text<Key<P, Names>>
              : never]: T extends [unknown, infer V] ? V : never;
          },
          {
            [T in E as T extends [infer P, unknown, infer Why]
              ? Text<Why extends "picture" ? Exclude<Key<P, All>, keyof Names> : Key<P, Names>>
              : never]?: T extends [unknown, infer V, unknown] ? V : never;
          }
        >
      : never
    : never;
type WithOptional<V, O> = keyof O extends never ? V : Flat<V & O>;

type Whole<T> = T extends Drawing<infer D> ? D : never;
/** What code gives to one box, by its address: `Fill<typeof Chats, "Row">` for a row, a part or a screen. */
export type Fill<T, A extends string> =
  Find<Whole<T>, A> extends infer B
    ? [B] extends [never]
      ? `no box is called ${A}`
      : true extends IsUnion<B>
        ? `two boxes are called ${A}`
        : B extends Drawn<"screen", infer F, infer In>
          ? OrEmpty<
              Values<Whole<T>, In> & (Has<F, `over ${string}`> extends true ? Closing : Nothing)
            >
          : Seen<Whole<T>, B> extends [infer K, infer RawF, infer In]
            ? RawF | Spoken<Whole<T>, K, RawF, Last<A>> extends infer F
              ? Has<F, "many"> extends true
                ? Row<Whole<T>, K, F, In>
                : Has<F, `over ${string}`> extends true
                  ?
                      | Together<Whole<T>, K, F, In, Closing>
                      | (Asks<Whole<T>, K, F, In> extends true ? never : true | { onClose: Press })
                  : OrNothing<Together<Whole<T>, K, F, In, Nothing>, NoValues>
              : never
            : never
    : never;
/** Where nothing is needed, nothing fits. The type `{}` would take any value. */
type NoValues = Readonly<Record<string, never>>;
type OrEmpty<V> = keyof V extends never ? NoValues : Flat<V>;
type OrNothing<V, None> = [V] extends [never] ? None : V;
