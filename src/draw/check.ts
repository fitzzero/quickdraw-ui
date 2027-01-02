// What the compiler refuses in a whole drawing: an address that fits no box, or two, and a name
// that can't be one. The sentence becomes a missing property, so the message starts with it.
import type { HAS_A_MARK, IS_A_NUMBER, IS_SMALL, Small } from "#bones/names";
import type { IS_INSIDE } from "#bones/resolve";
import type { Tree } from "#bones/tree";
import type { KnownAt } from "#draw/needs";
import type { Drawn } from "#draw/words";

/** A name as text. The key `1` of an object is a number. */
type Text<T> = T extends string | number ? `${T}` : never;
/** A box with a mistake is `any`. The compiler has spoken about it, so nothing more is said. */
type Broken<B> = [0] extends [B & 1] ? true : false;

/** The addresses of everything inside a box, from there on. */
type Paths<B> =
  B extends Drawn<unknown, unknown, infer In>
    ? {
        [N in keyof In]:
          | Text<N>
          | (Broken<In[N]> extends true ? never : `${Text<N>}.${Paths<In[N]>}`);
      }[keyof In]
    : never;
/** The implicit `.Option` and `.Options` addresses of choices in a box, for looks. */
type OptionPaths<B> =
  B extends Drawn<unknown, unknown, infer In>
    ? {
        [N in keyof In]: Broken<In[N]> extends true
          ? never
          : In[N] extends Drawn<"choice">
            ? `${Text<N>}.Option` | `${Text<N>}.Options`
            : `${Text<N>}.${OptionPaths<In[N]>}`;
      }[keyof In]
    : never;
/** `box -> address` for everything that points somewhere, and the names and places that can't be. */
type Points<B> =
  B extends Drawn<infer K, infer F, infer In>
    ? {
        [N in keyof In]: Broken<In[N]> extends true
          ? never
          :
              | Wrong<Text<N>>
              | Own<Text<N>, In[N]>
              | BadRest<Text<N>, RestWay<K, F>, In[N]>
              | `${Text<N>}.${Points<In[N]>}`;
      }[keyof In]
    : never;
/** In which direction a box can take the rest of this one. In one that scrolls, there is none. */
type RestWay<K, F> = K extends "whole"
  ? never
  : [Extract<F, "wraps">] extends [never]
    ? [Extract<F, "scrolls">] extends [never]
      ? K extends "row"
        ? "wide"
        : [Extract<F, "row">] extends [never]
          ? "high"
          : "wide"
      : "scrolls"
    : "wraps";
type FreePlace<Way> = Way extends "wide" | "wraps" ? "top" | "bottom" : "left" | "right";
type BadRest<N extends string, Way extends string, B> = [Way] extends [never]
  ? never
  : B extends Drawn<unknown, infer F, unknown>
    ? [Extract<F, "rest">] extends [never]
      ? never
      : Way extends "scrolls"
        ? `${N}: can't take the rest: in a box that scrolls, there is no end to the room`
        : [Extract<F, Way & ("wide" | "high")>] extends [never]
          ? F extends `at ${infer P}`
            ? P extends FreePlace<Way>
              ? never
              : `${N}: can't take the rest and sit at the ${P}: it's as ${Way extends "wraps" ? "wide" : Way} as all the room there is`
            : never
          : `${N}: can't take the rest and have a size: it's as ${Way} as all the room there is`
    : never;
type Wrong<N extends string> =
  | (N extends `${Small}${string}` ? `${N}: ${typeof IS_SMALL}` : never)
  | (N extends `${bigint}` ? `${N}: ${typeof IS_A_NUMBER}` : never)
  | (N extends `${string}${"." | ":" | "," | "/" | "->" | '"'}${string}`
      ? `${N}: ${typeof HAS_A_MARK}`
      : never);
/**
 * A slash before the address says that the box stands beside the other one, and a colon that it's a text for a field. Behind a quote is
 * no address, but the state in which one sees a part.
 */
type Own<N extends string, B> =
  B extends Drawn<unknown, infer F, unknown>
    ? F extends `near ${infer A}`
      ? `${N} -> /${A}`
      : F extends `for ${infer A}`
        ? `${N} -> :${A}`
        : F extends `${"over" | "to" | "same as"} ${infer A}`
          ? `${N} -> ${A}`
          : F extends `as ${infer S}`
            ? `${N} -> "${S}`
            : never
    : never;

/** An address with whatever it leaves out between its names. */
type Loose<A extends string> = A extends `${infer Q}.${infer R}`
  ? `${Q}.${Loose<R>}` | `${Q}.${string}.${Loose<R>}`
  : A;
/** The boxes an address fits. */
type Fits<P, A extends string> = A extends P ? A : Extract<P, Loose<A> | `${string}.${Loose<A>}`>;
/** The one that holds all the others, because then the name alone means it. */
type Outer<M, All = M> = M extends string
  ? [Exclude<All, M | `${M}.${string}`>] extends [never]
    ? M
    : never
  : never;
type Lost<P, Q, D> = Q extends `${infer From} -> ${infer A}`
  ? A extends `/${infer B}`
    ? Missed<P, From, B> | Beside<Outer<Fits<P, B>>, From, B>
    : A extends `:${infer B}`
      ? NoField<Filled<Whole<D>>, From, B>
      : A extends `"${infer S}`
        ? S extends KnownAt<D, From>
          ? never
          : `${From}: nothing in that part is only in ${S}`
        : Missed<P, From, A>
  : Q;
type Missed<P, From extends string, A extends string> = [Fits<P, A>] extends [never]
  ? `${From} -> ${A}: there is no such box`
  : [Outer<Fits<P, A>>] extends [never]
    ? `${From} -> ${A}: two boxes are called that`
    : never;
/** The addresses of everything that a text can be for. What a part is that is used again, only running code knows. */
type Filled<B> =
  B extends Drawn<unknown, unknown, infer In>
    ? {
        [N in keyof In]: Broken<In[N]> extends true
          ? never
          :
              | (In[N] extends Drawn<"field" | "choice" | "toggle" | "tick" | "slider" | "part">
                  ? Text<N>
                  : never)
              | `${Text<N>}.${Filled<In[N]>}`;
      }[keyof In]
    : never;
/** The address of the box around another one. */
type Around<A, Before extends string = ""> = A extends `${infer N}.${infer R}`
  ? Around<R, Before extends "" ? N : `${Before}.${N}`>
  : Before;
/** The top-level box that an address stands in, or the address itself when it stands at the top. */
type TopOf<A extends string> = A extends `${infer T}.${string}` ? T : A;
/** The fields with that name that are the nearest to a text: in the same box, or in one around it. */
type Nearest<P, Home, A extends string> = Home extends ""
  ? A extends P
    ? A
    : Fits<P, A>
  : [Fits<Extract<P, `${Home & string}.${string}`>, A>] extends [never]
    ? Nearest<P, Around<Home>, A>
    : Fits<Extract<P, `${Home & string}.${string}`>, A>;
type NoField<P, From extends string, A extends string> =
  A extends Extract<P, `${TopOf<From>}.${string}`>
    ? never
    : [Fits<P, A>] extends [never]
      ? `${From} -> ${A}: there is no such field, choice, slider or switch${Known<P>}`
      : [Outer<Nearest<P, Around<From>, A>>] extends [never]
        ? `${From} -> ${A}: two of them are called that`
        : never;
/** Which ones there are. */
type Known<P> = [P] extends [never] ? "" : `, only ${Listed<LastOf<P>>}`;
type LastOf<A> = A extends `${string}.${infer R}` ? LastOf<R> : A;
type Listed<U, So extends string = ""> = [U] extends [never]
  ? So
  : One<U> extends infer L extends string
    ? Listed<Exclude<U, L>, So extends "" ? L : `${L}, ${So}`>
    : So;
type Beside<Other, From extends string, A extends string> = From extends `${Text<Other>}.${string}`
  ? `${From} -> ${A}: ${typeof IS_INSIDE}`
  : never;

/** One of many, because a message starts with the sentence only when there is one. */
type One<U> = (U extends unknown ? (x: () => U) => void : never) extends (x: infer I) => void
  ? I extends () => infer L
    ? L
    : never
  : never;
/** What is wrong inside one box at the top. */
type Mine<L, N extends string> = Extract<L, `${N}${"." | " -> " | ": "}${string}`>;
type Missing<L extends string> = { readonly [M in L]: true };

type Whole<D> = Drawn<"whole", never, D>;
/** The boxes as they are, or the sentence that says what is wrong with them. */
export type Right<D, L = Lost<Paths<Whole<D>>, Points<Whole<D>>, D>> = {
  [N in keyof D]: [Mine<L, Text<N>>] extends [never] ? D[N] : Missing<Text<One<Mine<L, Text<N>>>>>;
};
/** The boxes at the top: screens, or the parts of a back end. */
export interface Tops {
  readonly [name: string]: Drawn;
}

declare const whole: unique symbol;
/** A tree whose boxes the compiler knows. */
export interface Drawing<D = unknown> extends Tree {
  readonly [whole]: D;
}
/** A real box wins over the implicit `.Option` of a choice, so a box called `Option` is never hidden by one. */
type LookFits<D, A extends string> = [Fits<Paths<Whole<D>>, A>] extends [never]
  ? Fits<OptionPaths<Whole<D>>, A>
  : Fits<Paths<Whole<D>>, A>;
/** Why a short address means no single box of a drawing. Nothing, when it does. */
export type Misfit<D, A extends string> = [LookFits<D, A>] extends [never]
  ? `${A}: there is no such box`
  : [Outer<LookFits<D, A>>] extends [never]
    ? `${A}: two boxes are called that`
    : never;
/** Every whole address in a drawing, for whatever names a box: `Address<typeof Shop>`. */
export type Address<T> =
  T extends Drawing<infer D> ? Paths<Whole<D>> | OptionPaths<Whole<D>> : never;
