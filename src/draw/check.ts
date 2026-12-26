// What the compiler refuses in a whole drawing: an address that fits no box, or two, and a name
// that can't be one. The sentence becomes a missing property, so the message starts with it.
import type { Tree } from "#bones/tree";
import type { Drawn } from "#draw/words";

type Text<T> = T extends string ? T : never;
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
/** `box -> address` for everything that points somewhere, and the names that can't be one. */
type Points<B> =
  B extends Drawn<unknown, unknown, infer In>
    ? {
        [N in keyof In]: Broken<In[N]> extends true
          ? never
          : Own<Text<N>, In[N]> | `${Text<N>}.${Points<In[N]>}`;
      }[keyof In]
    : never;
type Own<N extends string, B> =
  | (N extends `${string}${"." | ":" | "," | "/" | "->" | '"'}${string}`
      ? `${N}: a name can't hold . : , / quotes or ->`
      : never)
  | (B extends Drawn<unknown, infer F, unknown>
      ? F extends `${"over" | "near" | "to" | "same as"} ${infer A}`
        ? `${N} -> ${A}`
        : never
      : never);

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
type Lost<P, Q> = Q extends `${infer From} -> ${infer A}`
  ? [Fits<P, A>] extends [never]
    ? `${From} -> ${A}: there is no such box`
    : [Outer<Fits<P, A>>] extends [never]
      ? `${From} -> ${A}: two boxes are called that`
      : never
  : Q;

/** One of many, because a message starts with the sentence only when there is one. */
type One<U> = (U extends unknown ? (x: () => U) => void : never) extends (x: infer I) => void
  ? I extends () => infer L
    ? L
    : never
  : never;
/** What is wrong inside one box at the top. */
type Mine<L, N extends string> = Extract<L, `${N}${"." | " -> " | ": "}${string}`>;
type Missing<L extends string> = { readonly [M in L]: true };

type Whole<D> = Drawn<"box", never, D>;
/** The boxes as they are, or the sentence that says what is wrong with them. */
export type Right<D, L = Lost<Paths<Whole<D>>, Points<Whole<D>>>> = {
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
/** Every whole address in a drawing, for whatever names a box: `Address<typeof Shop>`. */
export type Address<T> = T extends Drawing<infer D> ? Paths<Whole<D>> : never;
