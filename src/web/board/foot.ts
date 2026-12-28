// What stands at the lower left: how near one is, the whole board, all pages, taking back, and what else is about the
// board as a whole.
import { clearIn, pinned } from "#board/view";
import { stepsOf } from "#board/walk";
import type { Groups, Item } from "#web/board/bar";
import type { Clipboard } from "#web/board/clipboard";
import { isForPages } from "#bones/tree";
import { remember } from "#web/board/remember";
import { look } from "#web/board/look";
import { pagesOf } from "#web/board/pages";
import { WIDE } from "#web/board/style";
import type { Surface } from "#web/board/surface";

/** One press makes everything so many times as large. */
const STEP = 1.25;

/** How near one is. */
export const inPercent = (zoom: number): string => `${Math.round(zoom * 100)}%`;
/** The middle of what one sees stays where it is. */
export function zoomTo(surface: Surface, zoom: number): void {
  const { pane } = surface;
  const { x, y, wide, high } = clearIn(pane);
  const middle = [x + wide / 2, y + high / 2] as const;
  surface.goTo(pinned(pane, zoom, surface.pointAt(middle), surface.flat(middle)));
}
export const zoomBy = (surface: Surface, isNearer: boolean): void => {
  const { goal, view } = surface;
  zoomTo(surface, (goal ?? view).zoom * (isNearer ? STEP : 1 / STEP));
};

const slim = (icon: Item["icon"], says: string, onPress: () => void, isOff = false): Item => ({
  ...{ icon, says, isOff, onPress, isSlim: true },
});
const backOf = (surface: Surface): readonly Item[] => [
  slim("undo", "Undo", () => surface.undo(), !surface.copy.canUndo()),
  slim("redo", "Redo", () => surface.undo(true), !surface.copy.canUndo(true)),
];
/** With steps on the board, one can walk through it. After that, it goes on where one was. */
function walkOf({ ears, copy, pane }: Surface): readonly Item[] {
  const { length } = stepsOf(copy.notes.values());
  const also = [`${length} ${length === 1 ? "step" : "steps"}`];
  const onPress = (): void => ears.turnStep?.(0);
  // Where there is room for it, one reads what it does. Whoever only comes to look begins with that. It's another button
  // then, because a button stays as wide as it was made.
  const isSlim = pane.wide < WIDE;
  const id = isSlim ? "steps" : "walk";
  return length === 0
    ? []
    : [{ icon: "steps", id, says: "Walk through it", also, isSlim, onPress }];
}
/** Where one can go: to all of the board, and to its pages. */
function waysOf(surface: Surface): readonly [Item, ...Item[]] {
  const { sheets, sentences } = surface;
  const isEmpty = sheets.all.length + sentences.all.length === 0;
  // Whoever has gone to a page goes back like that. Then nothing is selected, as before.
  const back = (): void => {
    surface.pick(undefined);
    look(surface, "all");
  };
  return [slim("all", "Whole board", back, isEmpty), ...pagesOf(surface)];
}
/** Shows the looks of all parts beside them, or none of them. This browser keeps that. */
function looksOf(surface: Surface): readonly Item[] {
  const { sheets, showsLooks } = surface;
  const onPress = (): void => {
    surface.showsLooks = !showsLooks;
    remember("looks", showsLooks ? "off" : "on");
    surface.ears.refresh();
    surface.ears.wake();
  };
  return sheets.all.some(({ box }) => isForPages(box))
    ? [{ icon: "states", says: "Looks of the parts", isOn: showsLooks, onPress }]
    : [];
}
const copiesOf = ({ canDraw }: Surface, clipboard: Clipboard): readonly Item[] => [
  { icon: "agent", says: "Copy for an agent", onPress: () => clipboard.copyForAgent() },
  ...(canDraw
    ? [{ icon: "paste", says: "Paste", onPress: () => void clipboard.paste() } as const]
    : []),
];
/** What stands at the lower end of the menu: the inks that one can choose, if there are any. */
export type Below = Pick<Item, "below" | "onClose">;
interface MenuWith {
  readonly isNarrow: boolean;
  readonly onKeys: () => void;
  readonly inks: Below;
}
/** On a phone, two fingers zoom. There it's only what those can't do. */
export function footOf(
  surface: Surface,
  clipboard: Clipboard,
  { isNarrow, onKeys, inks }: MenuWith,
): Groups {
  const { canDraw, view } = surface;
  const zoom: readonly Item[] = [
    slim("further", "Further away", () => zoomBy(surface, false)),
    {
      ...{ icon: "zoom", says: inPercent(view.zoom), isBare: true },
      onPress: () => zoomTo(surface, 1),
    },
    slim("nearer", "Nearer", () => zoomBy(surface, true)),
  ];
  const others: readonly Item[] = [
    ...copiesOf(surface, clipboard),
    ...looksOf(surface),
    ...(isNarrow
      ? []
      : [{ icon: "keys", says: "All keys", letter: "?", onPress: onKeys } as const]),
  ];
  const more: Item = {
    ...{ icon: "more", id: "others", says: "Menu", isSlim: true, opens: others },
    ...inks,
  };
  const [all, ...pages] = waysOf(surface).map((one) => ({ ...one, isSlim: true }));
  const walk = walkOf(surface);
  const back = canDraw ? backOf(surface) : [];
  // Pages come and go, and in a narrow window the bar of the selection comes in the place of this one. Whoever takes
  // back twice still presses the same button twice.
  return {
    always: isNarrow
      ? [back, [...(all ? [all] : []), ...pages, ...walk, more]]
      : [zoom, all ? [all] : [], back, [...pages, more], walk],
  };
}
/** All of that and what is about the selection, for a narrow window. What there is no room for goes behind "More". */
export function inOne(
  { about, comes = [] }: Groups,
  surface: Surface,
  clipboard: Clipboard,
): Groups {
  const [all, ...pages] = waysOf(surface);
  // Whoever takes several needs the room for those, so nothing else comes and goes meanwhile.
  const isSeveral = surface.isAdding || surface.several.length > 0;
  // Whoever has gone to a page gets back with one press, unless something else has come in that place.
  const isPage = !isSeveral && surface.sheetNamed(surface.picked) !== undefined;
  const isBack = isPage && comes.every(({ isAway }) => isAway);
  const others = [
    ...(isBack ? [] : [all]),
    ...pages,
    ...walkOf(surface),
    ...copiesOf(surface, clipboard),
  ];
  return {
    always: [backOf(surface)],
    ...(!isSeveral && { comes: [...comes, { ...all, isAway: !isBack }] }),
    ...(about && { about: [about[0], ...about.slice(1), ...others] }),
  };
}
