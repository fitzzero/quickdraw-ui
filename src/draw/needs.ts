// What each box needs from code, as types. bones/needs.ts works out the same for running code,
// and a test holds the two together.
import type { Drawing } from "#draw/check";
import type { Drawn } from "#draw/words";

/** What happens on a press. `null` says that nothing can be pressed now. */
export type Press = (() => void) | null;
/** Whatever lies over something can be closed: by Escape, by the back button, or by a press beside it. */
interface Closing {
  onClose?: Press;
}
// `says` are the thing's words, in place of those in the drawing. Whether the screen shows them
// or an icon is up to the look. Without words in the drawing, code has to give them.
/** `on`: it's the one that somebody has chosen, such as the tab one is on. Without it, the drawing says that. */
interface Chosen {
  readonly says?: string;
  readonly on?: boolean;
}
export type Button = Press | ({ readonly onPress: Press } & Chosen);
/** Where it goes. */
export type Link = string | ({ readonly to: string } & Chosen);
export interface Field {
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
}
export interface Toggle {
  readonly on: boolean;
  readonly onToggle: (on: boolean) => void;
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
/** An item is known by its `id`. A text or a number is its own. */
export type Item = string | number | { readonly id: string | number };
/** A row for each item. The engine makes it again when its item or `shared` is another one. */
export interface Rows<V> {
  readonly items: readonly Item[] | undefined;
  readonly row: (item: never, shared: never) => V;
  readonly shared: unknown;
}

type Text<T> = T extends string ? T : never;
type Nothing = Readonly<Record<never, never>>;
type Has<F, Fact extends string> = [Extract<F, Fact>] extends [never] ? false : true;
type Inside<B> = B extends Drawn<unknown, unknown, infer In> ? In : never;
/** Several objects as one, so that a message shows what is in it. */
type Flat<T> = T extends infer U ? { -readonly [N in keyof U]: U[N] } : never;

/** What somebody can use. It always has words, because not everybody can see it. */
interface Used {
  button: Button;
  link: Link;
  field: Field;
  toggle: Toggle;
}
/** The words, when the drawing leaves them to the code. */
type Says<F> = Has<F, "says"> extends true ? Nothing : { says: string };
/** In the drawing nobody can use it, so code may leave this out. What it gives all the same counts. */
type Off<F, V> = Has<F, "disabled"> extends true ? Partial<V> : V;
/** An arrow starts from it. */
type Pressed<F> = Has<F, `to ${string}`> extends true ? { onPress: Press } : Nothing;
/** What a box needs itself, as an object: a state or other boxes can stand beside it. */
type Own<K, F> = K extends keyof Used
  ? Off<F, Exclude<Used[K], string | Press>> & Says<F>
  : Pressed<F> & (K extends "title" | "text" ? Says<F> : Nothing);
/** The same when nothing stands beside it. Then a single value needs no object. */
type Alone<K, F> = K extends keyof Used
  ? Has<F, "disabled"> extends true
    ? Flat<Own<K, F>> | (Has<F, "says"> extends true ? Used[K] : string)
    : Has<F, "says"> extends true
      ? Used[K]
      : Flat<Own<K, F>>
  : keyof Own<K, F> extends infer N
    ? [N] extends [never]
      ? never
      : [N] extends ["says"]
        ? string
        : [N] extends ["onPress"]
          ? Press
          : Flat<Own<K, F>>
    : never;
/** What a picture can show, beside all that it needs. */
type Shown<K, F, More = Nothing> = K extends "picture"
  ? keyof (Pressed<F> & More) extends never
    ? Picture
    : Flat<Pressed<F> & Picture & More>
  : never;

// `As` is in what state one always sees a part: "signed out" for `same("Sidebar").as("signed out")`. It counts for all that is
// in there, and it's `never` nearly everywhere.
/** The states that the boxes inside know. It's a property, or a message would show the helper's name. */
interface States<D, In> {
  readonly of: {
    [N in keyof In]: Seen<D, In[N]> extends [unknown, infer F, unknown, unknown]
      ? F extends `only in ${infer S}`
        ? S
        : never
      : never;
  }[keyof In];
}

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

/** Those that code has to choose from. Where the drawing says one already, there is nothing to choose. */
type Open<D, In, As> = [As] extends [never]
  ? States<D, In>["of"]
  : [Extract<States<D, In>["of"], As>] extends [never]
    ? States<D, In>["of"]
    : never;
/** A part in there that says itself how one sees it keeps that. */
type Within<Mine, As> = [Mine] extends [never] ? As : Mine;

/** Every state that something in the box at this address knows, however deep. */
export type KnownAt<D, A> = Known<D, At<D, A>>;
type Known<D, B> =
  Seen<D, B> extends [unknown, unknown, infer In, unknown]
    ? States<D, In>["of"] | { [N in keyof In]: Known<D, In[N]> }[keyof In]
    : never;

/** A box as `[kind, facts, inside, as]`. A part used again is what it repeats. */
type Seen<D, B> =
  B extends Drawn<infer K, infer F, infer In>
    ? Has<F, `same as ${string}`> extends true
      ? Seen<D, Find<D, Repeated<F>>> extends [
          infer OfPart,
          infer FactsOfPart,
          infer InPart,
          infer AsOfPart,
        ]
        ? [OfPart, F | Lent<F, FactsOfPart>, InPart, Within<AsOf<F>, AsOfPart>]
        : never
      : [Sort<K, In>, F, In, never]
    : never;
type AsOf<F> = F extends `as ${infer S}` ? S : never;
/** A picture that holds others only puts them in order, as a plain box does. */
type Sort<K, In> = K extends "picture" ? (keyof In extends never ? K : "box") : K;
type Repeated<F> = F extends `same as ${infer A}` ? A : never;
/** Whatever is said about the part counts here as well. Only its state doesn't, where the box says another one. */
type Lent<F, P> = Has<F, `only in ${string}`> extends true ? Exclude<P, `only in ${string}`> : P;

/**
 * `[address, value]` for each box inside. A third word says that code can leave it out, and it's another one for pictures:
 * those take no name away from the others. M is `undefined` when only a state shows them.
 */
type Needs<D, In, Before extends string, M, As> = {
  [N in keyof In]: Seen<D, In[N]> extends [infer K, infer F, infer Boxes, infer Mine]
    ? [As] extends [never]
      ? Need<D, K, F, Boxes, `${Before}${Text<N>}`, Maybe<F, M>, Mine>
      : NeedAs<
          Extract<States<D, In>["of"], As>,
          F,
          M,
          [D, K, Boxes, `${Before}${Text<N>}`, Within<Mine, As>]
        >
    : never;
}[keyof In];
type Maybe<F, M> = Has<F, `only in ${string}`> extends true ? undefined : M;
/** `Now` are the states in which the box around it always is. So this one is always there, or never. */
type NeedAs<Now, F, M, Rest> = Rest extends [
  infer D,
  infer K,
  infer In,
  infer P extends string,
  infer As,
]
  ? [Now] extends [never]
    ? Need<D, K, F, In, P, Maybe<F, M>, As>
    : [Exclude<OnlyIn<F>, Now>] extends [never]
      ? Need<D, K, F, In, P, M, As>
      : never
  : never;
type OnlyIn<F> = F extends `only in ${infer S}` ? S : never;
/** Rows, what lies on top and a part used again get an object of their own. */
type Need<D, K, F, In, P extends string, M, As> =
  Has<F, "many"> extends true
    ? [P, Rows<Row<D, K, F, In, As>> | M]
    : Has<F, `over ${string}`> extends true
      ? OnTop<Asks<D, K, F, In, As>, Together<D, K, F, In, Closing, As>, F, P, M>
      : K extends "picture"
        ? Loose<Has<F, `to ${string}`>, [P, Together<D, K, F, In, Nothing, As> | M]>
        : Has<F, `same as ${string}`> extends true
          ? Lasting<Loose<Asks<D, K, F, In, As>, Pair<P, Together<D, K, F, In, Nothing, As>, M>>, F>
          : Lasting<Among<K, F, Open<D, In, As>, P, M>, F> | Needs<D, In, `${P}.`, M, As>;
/** Whether code has to give it something, or something in it. For a picture, it never has to. */
type Asks<D, K, F, In, As> = [Alone<K, F> | Asked<D, In, As>] extends [never] ? false : true;
type Asked<D, In, As> = Open<D, In, As> | WithoutPictures<Needs<D, In, "", never, As>>;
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
type Together<D, K, F, In, More, As> =
  Values<D, In, As> extends infer V
    ?
        | Shown<K, F, More>
        | (keyof V extends never
            ? AloneOr<Alone<K, F>, Own<K, F>, More>
            :
                | Flat<Own<K, F> & V & More>
                | ([Asked<D, In, As>] extends [never]
                    ? Extract<Alone<K, F>, string | Press>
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
/** What one item needs. A row can always be pressed. */
type Row<D, K, F, In, As> = RowOf<
  D,
  K,
  F,
  In,
  Has<F, `over ${string}`> extends true ? Closing : Nothing,
  As
>;
type RowOf<D, K, F, In, More, As> = [Alone<K, F>] extends [never]
  ? Flat<Values<D, In, As> & { onPress?: Press } & More> | Shown<K, F, { onPress?: Press } & More>
  : Together<D, K, F, In, More, As>;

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
type Values<D, In, As> =
  Needs<D, In, "", never, As> extends infer E
    ? [ByName<WithoutPictures<E>>, ByName<E>, Open<D, In, As>] extends [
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
              Values<Whole<T>, In, never> &
                (Has<F, `over ${string}`> extends true ? Closing : Nothing)
            >
          : Seen<Whole<T>, B> extends [infer K, infer F, infer In, infer As]
            ? Has<F, "many"> extends true
              ? Row<Whole<T>, K, F, In, As>
              : Has<F, `over ${string}`> extends true
                ?
                    | Together<Whole<T>, K, F, In, Closing, As>
                    | (Asks<Whole<T>, K, F, In, As> extends true
                        ? never
                        : true | { onClose: Press })
                : OrNothing<Together<Whole<T>, K, F, In, Nothing, As>, NoValues>
            : never
    : never;
/** Where nothing is needed, nothing fits. The type `{}` would take any value. */
type NoValues = Readonly<Record<string, never>>;
type OrEmpty<V> = keyof V extends never ? NoValues : Flat<V>;
type OrNothing<V, None> = [V] extends [never] ? None : V;
