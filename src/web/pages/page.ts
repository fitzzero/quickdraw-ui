// What an app says about its pages, and what each of them gets. All of it is types.
import type { Filled } from "#draw/fill";
import type { Setter } from "#engine/screen";
import type { Skin } from "#skin/skin";
import type { Playing, PlayOptions } from "#web/playing";

export type { Skin } from "#skin/skin";

// --- an address, such as "/dish/[id]?week&view"

type PathOf<Address extends string> = Address extends `${infer Path}?${string}` ? Path : Address;
/** `[id]` is a name when it's a whole part of the path. */
type NameOf<Part extends string> = Part extends `[${infer Name}]` ? Name : never;
type InPath<Path extends string> = Path extends `${infer Part}/${infer Rest}`
  ? NameOf<Part> | InPath<Rest>
  : NameOf<Path>;
type Split<Names extends string> = Names extends `${infer Name}&${infer Rest}`
  ? Name | Split<Rest>
  : Names;
type Behind<Address extends string> = Address extends `${string}?${infer Names}`
  ? Split<Names>
  : never;
/** What can stand behind the `?`. */
type Asked<Address extends string> = {
  readonly [Name in Behind<Address>]?: string | undefined;
};
type Words<Address extends string> = {
  readonly [Name in InPath<PathOf<Address>>]: string;
} & Asked<Address>;
/** The same for whoever leads there. A number is as good as a word. */
type Given<Address extends string> = {
  readonly [Name in InPath<PathOf<Address>>]: string | number;
} & {
  readonly [Name in Behind<Address>]?: string | number | undefined;
};
/** Where nothing is needed, nothing has to be said. One for each address, so a wrong one is red by itself, and not for its words. */
type Leads<Address extends string> = Address extends unknown
  ? [InPath<PathOf<Address>>] extends [never]
    ? [words?: Given<Address>]
    : [words: Given<Address>]
  : never;
/** The words of the address with this path. */
type LeadsTo<Address extends string, Path extends string> = Leads<
  Address extends unknown ? (PathOf<Address> extends Path ? Address : never) : never
>;

// --- what a page is about

/** What stands behind a name of schema.org: a word, a number, another thing, or several of these. */
type Said = string | number | boolean | null | undefined | Thing | readonly Said[];
interface Thing {
  readonly [name: string]: Said;
}
/** Something in the words of schema.org: `{ "@type": "Recipe", name: "Soup" }`. */
export interface Fact extends Thing {
  readonly "@type": string | readonly string[];
}
/** What a search engine reads, and whoever shows a link to a page. On the page itself, nobody sees any of it. */
export interface About {
  /** One sentence or two. */
  readonly says?: string | undefined;
  /** The picture beside a link: "/soup.png" out of `public`, or a whole address. */
  readonly picture?: string | undefined;
  /** What one finds on the page. A search can show more of that than its words. */
  readonly is?: Fact | readonly Fact[] | undefined;
  /** No search shows this page. That's all it does: who may see what is on it, your server says. */
  readonly isPrivate?: boolean | undefined;
}

// --- a page

type Nothing = Readonly<Record<never, never>>;
/** What is true for every page: all that they share, and in `here`, where somebody is. */
export type Now<App extends object = Nothing> = App & {
  readonly here: {
    /** The path of the address, as `to` writes it: "/dish/2". */
    readonly path: string;
    /** The address of the page in this app that they have come from. Without one, they have come from elsewhere. */
    readonly from: string | undefined;
    /** The largest of the app's `widths` that the window has, or 0. */
    readonly wide: number;
    /** Whether the device asks for dark pages. */
    readonly isDark: boolean;
    /** The address that they are going to, when that takes longer than a second: its code is on its way, or no server answers. */
    readonly goingTo: string | undefined;
  };
};
/** Several objects as one, so that a message shows what is in it. */
type Flat<T> = T extends infer U ? { readonly [Name in keyof U]: U[Name] } : never;
/** All that is true on one page. */
type All<App extends object, Address extends string, State = Nothing> = Flat<
  Now<App> & Words<Address> & State
>;
/** No name can mean two things. */
type Free<App extends object, Address extends string> = object & {
  readonly [Name in keyof Now<App> | keyof Words<Address>]?: never;
};
/** A function of a page. Only the page knows which state it has, so the compiler takes one with any state. */
type Own<In extends readonly unknown[], Out> = { does(...all: In): Out }["does"];
declare const needs: unique symbol;

type KeptValue = string | number | boolean;
/** What the device keeps of what all pages share, each with the values that may stand there. */
type Keeps<App extends object> = {
  readonly [Name in keyof App]?: [Extract<App[Name], KeptValue>] extends [never]
    ? never
    : readonly Extract<App[Name], KeptValue>[] | undefined;
};
/** A look, or how its code comes: `() => import("./evening")`. */
type SkinEntry<Look = Skin> = Look | (() => Promise<{ readonly default: Look } | Look>);
type AppSkin<App extends object, Look> =
  | Exclude<Look, (...args: readonly never[]) => unknown>
  | (() => Promise<{ readonly default: Look } | Look>)
  | ((now: Now<App>) => SkinEntry<Look>);
type PageSkin<App extends object, Look> = [Look] extends [Skin]
  ? {
      /** A look of its own. Without it, the page has the one of the app. */
      readonly skin?:
        | SkinEntry<Skin>
        | ((now: Now<App>, look: Look) => SkinEntry<Skin>)
        | undefined;
    }
  : {
      /** How this page puts on the look of the app. */
      readonly skin: (now: Now<App>, look: Look) => SkinEntry<Skin>;
    };

type Told<App extends object, Address extends string, State extends object, Look = Skin> = PageSkin<
  App,
  Look
> & {
  /** What stands in the browser's tab. */
  readonly tab: string | Own<[now: All<App, Address, State>], string>;
  /**
   * What the page is about, as one sentence or with more. `quickdraw-ui build` writes that into its HTML, so it follows from what is true
   * before anybody has opened the page.
   */
  readonly about?:
    | string
    | About
    | Own<[now: All<App, Address, State>], string | About | undefined>
    | undefined;
  /**
   * Live data. It begins when somebody comes, and what it gives back runs when they go. When something that it has taken out
   * of `now` is another one, it ends and begins anew: for somebody else, or for another week.
   */
  readonly follow?:
    | Own<
        [set: Setter<State & Asked<Address>>, now: All<App, Address>],
        (() => void) | null | undefined
      >
    | undefined;
  /**
   * What to show for all that is true. It can also be another page, which stands in the place of this one for as long as that's
   * so. The address stays. That page is made once, beside this one: a new one each time begins anew each time. `set` also changes
   * what stands behind the `?`, and `step` does that in a step that Back takes back.
   */
  readonly show: Own<
    [
      now: All<App, Address, State>,
      set: Setter<State & Asked<Address>>,
      step: Setter<Asked<Address>>,
    ],
    Filled | Page<App, string, Nothing, Look>
  >;
  /** Only for the compiler: what the page takes for granted has to be there. */
  readonly [needs]?: (now: All<App, Address>) => void;
};
/** What is true when somebody comes. `before` is what was true when they went from this address the last time. */
type Start<App extends object, Address extends string, State extends object> = Own<
  [now: All<App, Address>, before: State | undefined],
  State
>;
/**
 * A page at this address. `App` is what all pages share, and `State` what only this one has. All of that is in `now`, with the
 * words of its address.
 */
export type Page<
  App extends object = Nothing,
  Address extends string = string,
  State extends Free<App, Address> = Nothing,
  Look = Skin,
> = Told<App, Address, State, Look> &
  (Nothing extends State
    ? { readonly start?: Start<App, Address, State> | undefined }
    : { readonly start: Start<App, Address, State> });

/** A page, or how its code comes: `() => import("./dish")`. It's the default export there. */
type Entry<App extends object, Address extends string> =
  | Page<App, Address>
  | (() => Promise<{ readonly default: Page<App, Address> }>);
type EntryFor<App extends object, Address extends string, Look> = [Look] extends [Skin]
  ? [Skin] extends [Look]
    ? Entry<App, Address>
    :
        | Page<App, Address, Nothing, Look>
        | (() => Promise<{ readonly default: Page<App, Address, Nothing, Look> }>)
  :
      | Page<App, Address, Nothing, Look>
      | (() => Promise<{ readonly default: Page<App, Address, Nothing, Look> }>);
type Both<App extends object, Address extends string> = Extract<
  keyof Words<Address>,
  keyof Now<App>
>;
export type Table<App extends object, Address extends string, Look = Skin> = {
  readonly [One in Address]: [Both<App, One>] extends [never]
    ? EntryFor<App, One, Look>
    : `"${Both<App, One>}" stands in this address, and in what all pages share`;
};

// --- the app

interface Options<App extends object, Look = Skin> {
  /** What stands at every address that none of the pages has. */
  readonly nowhere: EntryFor<App, string, Look>;
  /** The look of all pages. It can follow from what they share. */
  readonly skin: AppSkin<App, Look>;
  /** What this device keeps of what all pages share, each with the values that may stand there. */
  readonly keeps?: Keeps<App> | undefined;
  /** From so many pixels on, a window gets another page: `[900]`. `here.wide` says which of them it has. */
  readonly widths?: readonly number[] | undefined;
  /** Live data for all pages. */
  readonly follow?: ((set: Setter<App>) => (() => void) | null | undefined) | undefined;
}
/** `start` says what all pages share when the app begins. It lives as long as the app does. */
export type PagesOptions<App extends object, Look = Skin> = Options<App, Look> &
  (Nothing extends App
    ? { readonly start?: (() => App) | undefined }
    : { readonly start: () => App });
/** All pages of an app. */
export interface Pages<App extends object, Address extends string> {
  /**
   * Shows the page of the address in this element, and all others after it. As soon as the first one is there, it gives back
   * what `play` from `/web` does, but for `show` and `place`. When the code of that page never comes, it says why.
   */
  readonly play: (
    root: HTMLElement,
    options?: Omit<PlayOptions, "skin" | "at">,
  ) => Promise<Omit<Playing, "show" | "place">>;
  /** The address of a page, for a link: `to("/dish/[id]", { id })`. */
  readonly to: <One extends PathOf<Address>>(
    address: One,
    ...words: LeadsTo<Address, One>
  ) => string;
  /** Goes there, as a press on that link does. */
  readonly go: <One extends PathOf<Address>>(address: One, ...words: LeadsTo<Address, One>) => void;
  /** Goes there in the place of the page that one is on. So Back doesn't lead here again, but for the steps that one has made. */
  readonly replace: <One extends PathOf<Address>>(
    address: One,
    ...words: LeadsTo<Address, One>
  ) => void;
  /**
   * Out of this page: back to the one that they have come from, and to where they were on it. Steps on this page don't count. Whoever
   * has come from elsewhere stays, or has made more steps than the browser keeps, and it says false: `app.back() || app.replace("/")`.
   */
  readonly back: () => boolean;
  /** Changes what all pages share. */
  readonly set: Setter<App>;
  /** Loads the page that is there for real, as soon as a server answers, and any other one that somebody goes to by then. */
  readonly reload: () => void;
}
