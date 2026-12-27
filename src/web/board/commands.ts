// What the bar shows: what is selected, and what one can do with it. And the two things that are about the
// whole board.
import { type Rect, spanOf } from "#board/rect";
import { lookAt, onPane, pageFrom } from "#board/view";
import { arrowAt, entryAt } from "#bones/address";
import { seenRect } from "#web/board/aim";
import type { Item } from "#web/board/bar";
import { elsewhere, onTop, othersOf, remove, turnAround } from "#web/board/changes";
import { addPage } from "#web/board/draw-page";
import type { Field } from "#web/board/field";
import { rectOn } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** Another page: as large as the last one, or as fits the window, and where there is room for it. */
function newPage(surface: Surface): void {
  const { pane, view, sheets } = surface;
  const last = sheets.all.at(-1);
  const isTall = pane.wide < 700;
  const { wide, high } = last ? sizeOf(last.box) : pageFrom([0, 0], isTall ? [1, 2] : [2, 1]);
  const rect = { x: view.x - wide / 2, y: view.y - high / 2, wide, high };
  addPage(surface, surface.freePlace(rect));
}
const sizeOf = ({ wide = 390, high = 844 }: { wide?: number; high?: number }) => ({ wide, high });

/** All that lies on the board. */
function wholeOf({ sheets, sentences }: Surface): Rect | undefined {
  const pages = sheets.all.map((sheet) => {
    const { x, y, wide, high } = rectOn(sheet);
    return { x, y: y - 30, wide, high: high + 30 };
  });
  const all = [...pages, ...sentences.all.map(({ rect }) => rect)];
  return all.length > 0 ? spanOf(all) : undefined;
}
/** Everything in sight, or one page or box of it. */
export function look(surface: Surface, at: string, isAtOnce = false): void {
  const sheet = surface.sheetNamed(at.split(".")[0]);
  const rect = at === "all" ? wholeOf(surface) : sheet && rectOn(sheet);
  if (!rect) {
    return;
  }
  const view = lookAt(surface.pane, rect);
  if (isAtOnce) {
    surface.view = view;
    surface.ears.wake();
  } else {
    surface.goTo(view);
  }
}

export function where(surface: Surface, at: string): Rect | undefined {
  const rect = seenRect(surface, at);
  const { view, pane } = surface;
  const [x, y] = rect ? onPane(view, pane, [rect.x, rect.y]) : [0, 0];
  return rect && { x, y, wide: rect.wide * view.zoom, high: rect.high * view.zoom };
}
/**
 * Brings into sight what is on the board at first. That can come a bit later than the board itself. Says
 * whether it has come.
 */
export function lookFirst(surface: Surface): boolean {
  if (surface.pane.wide < 2 || !wholeOf(surface)) {
    return false;
  }
  // Not when somebody has just drawn it. They see it already.
  if (!surface.copy.canUndo()) {
    look(surface, "all", true);
  }
  return true;
}

/** What is always there, then what is about the selection, and at the end what comes and goes. */
export function itemsOf(surface: Surface, field: Field): readonly (readonly Item[])[] {
  const { copy } = surface;
  if (!surface.canDraw) {
    return [[wholeBoard(surface)]];
  }
  const back: readonly Item[] = [
    { icon: "undo", says: "Undo", isOff: !copy.canUndo(), onPress: () => surface.undo() },
    { icon: "redo", says: "Redo", isOff: !copy.canUndo(true), onPress: () => surface.undo(true) },
  ];
  const others: Item = {
    icon: "next",
    says: "Somewhere else",
    onPress: () => elsewhere(surface),
  };
  return [
    back,
    aboutPicked(surface, field) ?? aboutAll(surface),
    othersOf(surface) ? [others] : [],
  ];
}
const aboutAll = (surface: Surface): readonly Item[] => [
  { icon: "page", says: "New page", isName: true, onPress: () => newPage(surface) },
  wholeBoard(surface),
];
const wholeBoard = (surface: Surface): Item => ({
  ...{ icon: "all", says: "Whole board", isOff: wholeOf(surface) === undefined },
  onPress: () => look(surface, "all"),
});
/** Nothing comes back when nothing is selected. */
function aboutPicked(surface: Surface, field: Field): readonly Item[] | undefined {
  const { picked, noted, led, copy, sentences } = surface;
  const box = picked === undefined ? undefined : entryAt(copy.shown, picked)?.box;
  const words = sentences.named(noted);
  const arrow = arrowAt(copy.shown, led);
  if (!box && !words && !arrow) {
    return undefined;
  }
  const change = (): void =>
    picked === undefined ? field.change(surface.selected ?? "") : field.write(picked);
  const top: Item = {
    ...{ icon: "top", says: "On top", isOn: box?.over !== undefined },
    // Only a box can lie on top of its page.
    isOff: !picked?.includes("."),
    onPress: () => onTop(surface),
  };
  const says = box?.name ?? words?.says ?? (arrow?.does || "What does it do?");
  return [
    { icon: "name", says, isName: true, onPress: change },
    arrow ? { icon: "turn", says: "Turn around", onPress: () => turnAround(surface) } : top,
    { icon: "gone", says: "Delete", onPress: () => remove(surface) },
  ];
}
