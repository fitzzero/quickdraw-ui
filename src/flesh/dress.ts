// Puts a look on a drawing. What comes out is a skin like any other, and it brings along whoever draws the rest of
// it. The compiler holds the look against the drawing: it can name every box there, and it has no word for what is
// there, in which order, and what's in what.
import { findForLook } from "#bones/address";
import type { Drawing, Misfit } from "#draw/check";
import type { Flesh } from "#engine/flesh";
import { flesh } from "#flesh/flesh";
import { flatOf } from "#flesh/numbers";
import { hasPairs, paired, type Side, sided } from "#flesh/palette";
import { faded } from "#skin/mix";
import { inDark, inLight } from "#skin/skin";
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
  Tone,
  TouchLook,
  WholeLook,
} from "#skin/skin";

// --- what the compiler refuses

type Text<T> = T extends string | number ? `${T}` : never;
type Missing<S extends string> = { readonly [M in S]: true };
type Alone = readonly unknown[] | string | number | boolean | undefined | Tone;
/**
 * Words that a look says somewhere, although no look knows them, or only another kind of look. A variable would bring them in
 * unseen.
 */
type Foreign<L, W, Other> = Strange<Exclude<keyof L, keyof W>, W> &
  Elsewhere<Extract<Said<L>, Other>> & {
    readonly [K in keyof L]: K extends keyof W
      ? L[K] extends Alone
        ? unknown
        : Foreign<L[K], Exclude<Extract<W[K], object>, Tone>, Other>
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
  const { name, words, fonts, names, marks, paper, behind, dark, ...looks } = sided(look, "day");
  const skin: Skin = {
    ...{ name, words, flesh: by, paper: paperOf(paper, behind) },
    ...known<Pick<Skin, "fonts" | "names" | "marks">>({ fonts, names, marks }),
    ...each({ ...looks, boxes: byPath(drawing, looks.boxes) }, split),
  };
  const hasNight = dark !== undefined || hasPairs(look);
  return hasNight ? { ...skin, dark: darkOf(drawing, sided(look, "night")) } : skin;
}
type Dark = NonNullable<Skin["dark"]>;
/** The same look with the colors that it has at night, and on top of them what its `dark` says. */
function darkOf(drawing: Drawing, { dark = {}, ...night }: WholeLook<Color>): Dark {
  const { paper, behind = {}, marks, ...others } = dark;
  const { fill, dots, far } = night.behind;
  const ground = known<Behind<Color>>({
    fill: behind.fill ?? fill,
    dots: dots && { ...dots, ink: behind.dots ?? dots.ink },
    far: behind.far ?? far,
  });
  const all = both(
    { ...night, boxes: byPath(drawing, night.boxes) },
    { ...others, boxes: byPath(drawing, others.boxes) },
  );
  return {
    paper: paperOf({ ...night.paper, ...paper }, ground),
    ...((night.marks ?? marks) && { marks: marksIn(night.marks, marks) }),
    ...each(all, split),
  };
}

/**
 * The same look with another light far behind the page, by day and at night, such as one for the time of day. With `page.wear`,
 * an open page glides there.
 */
export function withFar(look: Skin, far: Far): Skin {
  const lit = (paper: Paper, side: Side): Paper => ({
    ...paper,
    behind: { ...(paper.behind ?? { fill: paper.ground }), far: sided(far, side) },
  });
  // A look with one side only has two as soon as this light is another one at night.
  const { paper, dark = hasPairs(far) ? { paper, kinds: {} } : undefined } = look;
  return {
    ...{ ...look, paper: lit(paper, "day") },
    ...(dark && { dark: { ...dark, paper: lit(dark.paper, "night") } }),
  };
}

/**
 * A skin with nothing but flat colors as a look, for whoever wants to begin with one. When it has a night, each color comes as a pair, so
 * whoever says another one says it for both sides.
 */
export const asLook = (skin: Skin): Begun =>
  skin.dark ? paired(oneSide(inLight(skin)), oneSide(inDark(skin))) : oneSide(skin);
/** Its night is in its pairs already, and it says all about its paper. */
type Begun = Omit<WholeLook, "dark"> & {
  readonly paper: Required<Pick<LookPaper, "shade" | "names" | "depths">>;
};
function oneSide({ paper, name, words, fonts, names, marks, ...looks }: Omit<Skin, "dark">): Begun {
  const wide = ({ pressed, off, on, wrong, more: _more, ...look }: Look): BoxLook<Color> => ({
    ...look,
    ...(pressed !== undefined && { press: { fill: pressed } }),
    ...{ ...(off && { off }), ...(on && { on }), ...(wrong && { wrong }) },
  });
  // What a skin calls pressed is for a switch what it looks like while it's on. Holding it down changes nothing in the bones.
  const turned = ({ pressed, ...look }: Look): BoxLook<Color> => ({
    ...wide(look),
    ...(pressed !== undefined && !look.on && { on: { fill: pressed } }),
  });
  const { kinds, ...others } = each(looks, wide);
  const { toggle, tick } = looks.kinds;
  // Without the color of the page itself: that's what lies behind it now. And there's no board around it.
  const { ground, board: _board, depths, behind: _behind, ...sheet } = paper;
  return {
    ...{ name, words, behind: { fill: ground } },
    paper: { ...sheet, shadow: 0, depths: depths.slice(1) },
    ...known<Pick<WholeLook, "fonts" | "names" | "marks">>({ fonts, names, marks }),
    ...others,
    kinds: {
      ...kinds,
      ...(toggle && { toggle: turned(toggle) }),
      ...(tick && { tick: turned(tick) }),
    },
  };
}

/** The page itself is see-through, or nobody would see what it lies on. Below a dialog, it lies in the shadow of that. */
const paperOf = (paper: LookPaper<Color>, behind: Behind<Color>): Paper => ({
  ...{ names: paper.hint, shade: faded(paper.shadow, SHADE), ...paper },
  ...{ behind, ground: flatOf(behind.fill), depths: [0, ...(paper.depths ?? [])] },
});
/** So much of a shadow lies over the page then. */
const SHADE = 0.4;
type Named<L> = Readonly<Record<string, L>>;
/** By their whole addresses, as the engine knows them. */
const byPath = <L>(drawing: Drawing, boxes: Named<L> = {}): Named<L> =>
  Object.fromEntries(
    Object.entries(boxes).map(([address, one]) => [findForLook(drawing, address).path, one]),
  );
const LAYERS = ["many", "placed", "low", "inOver", "over", "options"] as const;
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
/** What `dark` says about each box, on top of what the look has for it at night. Only colors come out. */
function both(
  look: Looks<BoxLook<Color>>,
  dark: Partial<Looks<DarkLook<Color>>>,
): Looks<BoxLook<Color>> {
  const pick = (one: BoxLook<Color> = {}, other: DarkLook<Color> = {}): BoxLook<Color> => {
    const { fill, edge, ink, light, shadow, glow, hover, press, off, on, wrong } = one;
    return known<BoxLook<Color>>({
      ...{ fill, edge, ink, light, shadow, glow, ...other },
      marks: (one.marks ?? other.marks) && marksIn(one.marks, other.marks),
      hover: over(hover, other.hover),
      press: over(press, other.press),
      off: over(off, other.off),
      on: over(on, other.on),
      wrong: over(wrong, other.wrong),
    });
  };
  const all = (one: Named<BoxLook<Color>> = {}, other: Named<DarkLook<Color>> = {}) =>
    Object.fromEntries(
      Object.keys({ ...one, ...other }).map((key) => [key, pick(one[key], other[key])]),
    );
  const layers = LAYERS.flatMap((layer) =>
    look[layer] || dark[layer] ? [[layer, pick(look[layer], dark[layer])] as const] : [],
  );
  return {
    kinds: all(look.kinds as Named<BoxLook<Color>>, dark.kinds as Named<DarkLook<Color>>),
    boxes: all(look.boxes, dark.boxes),
    ...Object.fromEntries(layers),
  };
}
/** The same for words that stand out. A skin wants to know all about them there, so what the look says of their letters comes along. */
const marksIn = (look: Marks = {}, dark: DarkMarks<Color> = {}): Marks =>
  Object.fromEntries(
    Object.keys({ ...look, ...dark }).map((name) => {
      const key = name as keyof Marks;
      const one: LinkMark | undefined = look[key];
      const other: LinkMark | undefined = dark[key];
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
function split(look: BoxLook<Color>): Look {
  const { fill, edge, ink, light, shadow, glow, hover, press, off, on, wrong, ...others } = look;
  const more = known<More>({ fill, edge, light, shadow, glow, hover, press, off, on, wrong });
  const flat = (paint: BoxLook<Color>["fill"]): Color | undefined =>
    paint === undefined ? undefined : flatOf(paint);
  return known<Look>({ ...others, fill: flat(fill), edge: flat(edge), ink, more });
}
