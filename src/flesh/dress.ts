// Puts a look on a drawing. What comes out is a skin like any other, and it brings along whoever draws the rest of
// it. The compiler holds the look against the drawing: it can name every box there, and it has no word for what is
// there, in which order, and what's in what.
import { findForLook } from "#bones/address";
import type { Drawing, Misfit } from "#draw/check";
import type { Flesh } from "#engine/flesh";
import { Way } from "#flesh/change";
import { CSS } from "#flesh/css";
import { Tailor } from "#flesh/dresser";
import { flatOf } from "#flesh/numbers";
import { settle } from "#flesh/settle";
import { PROGRAM } from "#flesh/shader";
import type {
  Behind,
  BoxLook,
  Color,
  DarkLook,
  DarkMarks,
  Far,
  Letters,
  LinkMark,
  Look,
  LookPaper,
  Looks,
  Marks,
  More,
  Paper,
  Skin,
  TouchLook,
  WholeLook,
} from "#skin/skin";

export const flesh: Flesh = {
  ...{ settle, program: PROGRAM, css: CSS },
  newDresser: (paper) => new Tailor(paper),
  newChange: (from, wave) => new Way(from, wave),
};

// --- what the compiler refuses

type Text<T> = T extends string | number ? `${T}` : never;
type Missing<S extends string> = { readonly [M in S]: true };
type Alone = readonly unknown[] | string | number | boolean | undefined;
/**
 * Words that a look says somewhere, although no look knows them, or only another kind of look. A variable would bring them in
 * unseen.
 */
type Foreign<L, W, Other> = Strange<Exclude<keyof L, keyof W>, W> &
  Elsewhere<Extract<Said<L>, Other>> & {
    readonly [K in keyof L]: K extends keyof W
      ? L[K] extends Alone
        ? unknown
        : Foreign<L[K], Extract<W[K], object>, Other>
      : unknown;
  };
/** What it says for sure. A look made of another one can have a word that it only may say. */
type Said<L> = { readonly [K in keyof L]-?: undefined extends L[K] ? never : K }[keyof L];
type Elsewhere<K> = [K] extends [never]
  ? unknown
  : Missing<`${Text<K>}: a flat look has no such word. Take dress from @fitzzero/quickdraw-ui/solid`>;
/** What a skin has as well, but a look calls something else. */
interface Renamed {
  readonly pressed: "in a look, that is press: { fill: … }, or on: { fill: … } for a switch that is on";
  readonly ground: "in a look, that is behind: { fill: … }, beside paper";
}
/** What can be another one for a link in the dark, or while the mouse is on it. */
type MarkColors =
  | keyof NonNullable<DarkMarks["link"]>
  | keyof NonNullable<NonNullable<Marks["link"]>["hover"]>;
type Strange<K, W> = [K] extends [never]
  ? unknown
  : Missing<
      K extends keyof Renamed
        ? `${K}: ${Renamed[K]}`
        : [K, "rises"] extends ["leans", keyof W]
          ? "leans: nothing leans while nobody can use it"
          : K extends keyof BoxLook | keyof TouchLook
            ? `${K}: only colors can be others here, or something would move`
            : [keyof W, K] extends [MarkColors, keyof LinkMark]
              ? `${Text<K>}: only colors can be others here, or something would move`
              : K extends keyof Letters
                ? `${K}: it's about letters, so it belongs into words`
                : K extends "turned"
                  ? "turned: a look says that about a single box, in boxes"
                  : `${Text<K>}: a look has no such word, because it can't touch the bones`
    >;
/** Addresses that fit no box of the drawing, or two of them. */
type Lost<L, D> = L extends { readonly boxes: infer B }
  ? {
      readonly boxes: {
        readonly [A in keyof B]: [Misfit<D, Text<A>>] extends [never]
          ? unknown
          : Missing<Misfit<D, Text<A>>>;
      };
    }
  : unknown;
/**
 * Everything that is wrong with a look for a drawing. `Other` are words for another kind of look. Where the compiler finds a
 * word by itself that nobody knows, it falls back to `WholeLook`, and says so.
 */
export type Refused<L, D, Other = never> = WholeLook extends L
  ? unknown
  : Foreign<L, WholeLook, Other> &
      Lost<L, D> &
      (L extends { readonly dark: infer N } ? { readonly dark: Lost<N, D> } : unknown);

/**
 * A look for this drawing: `export default dress(YourChats, { ... })`. A box in `boxes` is named as an arrow names it,
 * by as much of its address as it takes.
 */
export const dress = <D, const L extends WholeLook>(
  drawing: Drawing<D>,
  look: L & Refused<L, D, "thick" | "rises" | "leans" | "turned">,
): Skin => dressBy(flesh, drawing, look);
/** The same for whoever draws more than a flat look. */
export function dressBy(by: Flesh, drawing: Drawing, look: WholeLook): Skin {
  const { name, words, fonts, names, marks, paper, behind, dark, ...looks } = look;
  const byDay = { ...looks, boxes: byPath(drawing, looks.boxes) };
  const skin: Skin = {
    ...{ name, words, flesh: by, paper: paperOf(paper, behind) },
    ...known<Pick<Skin, "fonts" | "names" | "marks">>({ fonts, names, marks }),
    ...each(byDay, split),
  };
  if (!dark) {
    return skin;
  }
  const { paper: nightPaper, behind: night, marks: nightMarks, ...others } = dark;
  const byNight: Partial<Looks<DarkLook>> = { ...others, boxes: byPath(drawing, others.boxes) };
  const dots = behind.dots && { ...behind.dots, ink: night.dots ?? 0 };
  return {
    ...skin,
    dark: {
      paper: paperOf(nightPaper, { fill: night.fill, ...(dots && { dots }), ...farIn(night) }),
      ...(nightMarks && { marks: marksIn(marks, nightMarks) }),
      ...each(both(byDay, byNight), split),
    },
  };
}

const farIn = ({ far }: Pick<Behind, "far">): Pick<Behind, "far"> => (far ? { far } : {});
/**
 * The same look with another light far behind the page, by day and at night, such as one for the time of day. With `page.wear`,
 * an open page glides there.
 */
export function withFar(look: Skin, far: Far): Skin {
  const lit = (paper: Paper): Paper => ({
    ...paper,
    behind: { ...(paper.behind ?? { fill: paper.ground }), far },
  });
  const { paper, dark } = look;
  return { ...look, paper: lit(paper), ...(dark && { dark: { ...dark, paper: lit(dark.paper) } }) };
}

/** A skin with nothing but flat colors as a look, for whoever wants to begin with one. */
export function asLook({
  paper,
  dark,
  name,
  words,
  fonts,
  names,
  marks,
  ...looks
}: Skin): WholeLook {
  const wide = ({ pressed, off, on, wrong, more: _more, ...look }: Look): BoxLook => ({
    ...look,
    ...(pressed !== undefined && { press: { fill: pressed } }),
    ...{ ...(off && { off }), ...(on && { on }), ...(wrong && { wrong }) },
  });
  // What a skin calls pressed is for a switch what it looks like while it's on. Holding it down changes nothing in the bones.
  const turned = ({ pressed, ...look }: Look): BoxLook => ({
    ...wide(look),
    ...(pressed !== undefined && !look.on && { on: { fill: pressed } }),
  });
  const all = (own: Partial<Looks<Look>>): Looks<BoxLook> => {
    const { kinds, ...others } = each(own, wide);
    const toggle = own.kinds?.toggle;
    const tick = own.kinds?.tick;
    return {
      ...others,
      kinds: {
        ...kinds,
        ...(toggle && { toggle: turned(toggle) }),
        ...(tick && { tick: turned(tick) }),
      },
    };
  };
  // Without the color of the page itself: that's what lies behind it now. And there's no board around it.
  const sheet = ({ ground: _ground, board: _board, depths, ...others }: Paper): LookPaper => ({
    ...others,
    ...{ shadow: 0, depths: depths.slice(1) },
  });
  const night = dark && {
    ...{ paper: sheet(dark.paper), behind: { fill: dark.paper.ground } },
    ...(dark.marks && { marks: dark.marks }),
    ...(all(dark) as Looks<DarkLook>),
  };
  return {
    ...{ name, words, paper: sheet(paper), behind: { fill: paper.ground } },
    ...known<Pick<WholeLook, "fonts" | "names" | "marks" | "dark">>({
      fonts,
      names,
      marks,
      dark: night,
    }),
    ...all(looks),
  };
}

/** The page itself is see-through, or nobody would see what it lies on. */
const paperOf = (paper: LookPaper, behind: Behind): Paper => ({
  ...{ ...paper, behind, ground: flatOf(behind.fill) },
  depths: [0, ...paper.depths],
});
type Named<L> = Readonly<Record<string, L>>;
/** By their whole addresses, as the engine knows them. */
const byPath = <L>(drawing: Drawing, boxes: Named<L> = {}): Named<L> =>
  Object.fromEntries(
    Object.entries(boxes).map(([address, one]) => [findForLook(drawing, address).path, one]),
  );
const LAYERS = ["many", "placed", "low", "inOver", "over"] as const;
/** Does the same with every look for a box. */
function each<A, B>(looks: Partial<Looks<A>>, change: (look: A) => B): Looks<B> {
  const all = (named: Named<A> = {}): Named<B> =>
    Object.fromEntries(Object.entries(named).map(([key, one]) => [key, change(one)]));
  const layers = LAYERS.flatMap((layer) => {
    const one = looks[layer];
    return one === undefined ? [] : [[layer, change(one)] as const];
  });
  return {
    kinds: all(looks.kinds as Named<A>),
    boxes: all(looks.boxes),
    ...Object.fromEntries(layers),
  };
}
/** What the dark side says, on top of what the same box says in the light. Only colors come out. */
function both(day: Looks<BoxLook>, night: Partial<Looks<DarkLook>>): Partial<Looks<BoxLook>> {
  const pick = (one: BoxLook = {}, other: DarkLook = {}): BoxLook => {
    const { fill, edge, ink, light, shadow, glow, hover, press, off, on, wrong } = one;
    return known<BoxLook>({
      ...{ fill, edge, ink, light, shadow, glow, ...other },
      marks: other.marks && marksIn(one.marks, other.marks),
      hover: over(hover, other.hover),
      press: over(press, other.press),
      off: over(off, other.off),
      on: over(on, other.on),
      wrong: over(wrong, other.wrong),
    });
  };
  const all = (one: Named<BoxLook> = {}, other: Named<DarkLook> = {}): Named<BoxLook> =>
    Object.fromEntries(Object.keys(other).map((key) => [key, pick(one[key], other[key])]));
  const layers = LAYERS.flatMap((layer) =>
    night[layer] ? [[layer, pick(day[layer], night[layer])] as const] : [],
  );
  return {
    kinds: all(day.kinds as Named<BoxLook>, night.kinds as Named<DarkLook>),
    boxes: all(day.boxes, night.boxes),
    ...Object.fromEntries(layers),
  };
}
/** Words that stand out, in the dark. A skin wants to know all about them there, so what the light says of their letters comes along. */
const marksIn = (day: Marks = {}, night: DarkMarks): Marks =>
  Object.fromEntries(
    Object.keys({ ...day, ...night }).map((name) => {
      const key = name as keyof Marks;
      const one: LinkMark | undefined = day[key];
      const other: LinkMark | undefined = night[key];
      const hover = over(one?.hover, other?.hover);
      return [key, { ...one, ...other, ...(hover && { hover }) }];
    }),
  );
const over = <T extends object>(one: T | undefined, other: T | undefined): T | undefined =>
  one || other ? ({ ...one, ...other } as T) : undefined;
/** Without what says nothing. */
const known = <T extends object>(all: { readonly [K in keyof T]: T[K] | undefined }): T =>
  Object.fromEntries(Object.entries(all).filter(([, value]) => value !== undefined)) as T;

/** A look as the engine reads it: flat colors for everybody, and beside them all that goes further. */
function split(look: BoxLook): Look {
  const { fill, edge, ink, light, shadow, glow, hover, press, off, on, wrong, ...others } = look;
  const more = known<More>({ fill, edge, light, shadow, glow, hover, press, off, on, wrong });
  const flat = (paint: BoxLook["fill"]): Color | undefined =>
    paint === undefined ? undefined : flatOf(paint);
  return known<Look>({ ...others, fill: flat(fill), edge: flat(edge), ink, more });
}
