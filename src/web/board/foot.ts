// What stands at the lower left: how near one is, the whole board, all pages, taking back, and what else is about the
// board as a whole.
import { clearIn, pinned } from "#board/view";
import type { Groups, Item } from "#web/board/bar";
import type { Clipboard } from "#web/board/clipboard";
import { look } from "#web/board/look";
import { pagesOf } from "#web/board/pages";
import type { Surface } from "#web/board/surface";

/** One press makes everything so many times as large. */
const STEP = 1.25;

/** The middle of what one sees stays where it is. */
export function zoomTo(surface: Surface, zoom: number): void {
  const { pane } = surface;
  const { x, y, wide, high } = clearIn(pane);
  const middle = [x + wide / 2, y + high / 2] as const;
  surface.goTo(pinned(pane, zoom, surface.pointAt(middle), middle));
}
export const zoomBy = (surface: Surface, isNearer: boolean): void => {
  const { goal, view } = surface;
  zoomTo(surface, (goal ?? view).zoom * (isNearer ? STEP : 1 / STEP));
};

const slim = (icon: Item["icon"], says: string, onPress: () => void, isOff = false): Item => ({
  ...{ icon, says, isOff, onPress, isSlim: true },
});
export const backOf = (surface: Surface): readonly Item[] => [
  slim("undo", "Undo", () => surface.undo(), !surface.copy.canUndo()),
  slim("redo", "Redo", () => surface.undo(true), !surface.copy.canUndo(true)),
];
/** On a phone, two fingers zoom. There it's only what those can't do. */
export function footOf(
  surface: Surface,
  clipboard: Clipboard,
  isNarrow: boolean,
  onKeys: () => void,
): Groups {
  const { canDraw, view, sheets, sentences } = surface;
  const isEmpty = sheets.all.length + sentences.all.length === 0;
  const zoom: readonly Item[] = [
    slim("further", "Further away", () => zoomBy(surface, false)),
    {
      ...{ icon: "zoom", says: `${Math.round(view.zoom * 100)}%`, isBare: true },
      onPress: () => zoomTo(surface, 1),
    },
    slim("nearer", "Nearer", () => zoomBy(surface, true)),
  ];
  const all = [slim("all", "Whole board", () => look(surface, "all"), isEmpty)];
  const others: readonly Item[] = [
    { icon: "agent", says: "Copy for an agent", onPress: () => clipboard.copyForAgent() },
    ...(canDraw
      ? [{ icon: "paste", says: "Paste", onPress: () => void clipboard.paste() } as const]
      : []),
    ...(isNarrow
      ? []
      : [{ icon: "keys", says: "All keys", letter: "?", onPress: onKeys } as const]),
  ];
  const more: Item = { icon: "more", id: "others", says: "More", isSlim: true, opens: others };
  return {
    always: [
      ...(isNarrow ? [] : [zoom]),
      [...all, ...pagesOf(surface).map((one) => ({ ...one, isSlim: true }))],
      [...(canDraw ? backOf(surface) : []), more],
    ],
  };
}
