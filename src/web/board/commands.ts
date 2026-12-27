// What the bar shows: what is selected, and what one can do with it. And the two things that are about the
// whole board.
import { type Rect, spanOf } from "#board/rect";
import { lookAt, pageFrom, rectOnPane, reveal } from "#board/view";
import { arrowAt, entryAt } from "#bones/address";
import type { Groups, Item } from "#web/board/bar";
import {
  duplicate,
  elsewhere,
  onTop,
  othersOf,
  remove,
  turnAround,
  whatItCouldBe,
} from "#web/board/changes";
import type { Clipboard } from "#web/board/clipboard";
import { addPage } from "#web/board/draw-page";
import type { Field } from "#web/board/field";
import { rectOn, seenRect } from "#web/board/sheets";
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

/**
 * Selects a box and shows it, also one that lies on top of its page and is hidden otherwise. Something can cover the
 * window from `low` down.
 */
export function bringIntoSight(surface: Surface, at: string, low: number): void {
  surface.pick(at);
  const { view, pane } = surface;
  const rect = seenRect(surface, at);
  if (rect) {
    const bottom = Math.max(pane.bottom, pane.high - low);
    surface.goTo(reveal(view, { ...pane, bottom }, rect));
  }
}
export function where(surface: Surface, at: string): Rect | undefined {
  const rect = seenRect(surface, at);
  return rect && rectOnPane(surface.view, surface.pane, rect);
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

/**
 * What is always there, then what is about the selection, and at the end what comes and goes. What there is no
 * room for goes behind "More", the last one first. So the most important ones stand in front.
 */
export function itemsOf(surface: Surface, field: Field, clipboard: Clipboard): Groups {
  const { copy } = surface;
  if (!surface.canDraw) {
    return [[], [wholeBoard(surface)], []];
  }
  const back: readonly Item[] = [
    { icon: "undo", says: "Undo", isOff: !copy.canUndo(), onPress: () => surface.undo() },
    { icon: "redo", says: "Redo", isOff: !copy.canUndo(true), onPress: () => surface.undo(true) },
  ];
  const others: Item = {
    ...{ icon: "next", says: "Somewhere else", isAway: !othersOf(surface) },
    onPress: () => elsewhere(surface),
  };
  const about =
    aboutArrow(surface, field) ??
    aboutPicked(surface, field, clipboard) ??
    aboutAll(surface, field, clipboard);
  // Only a box can have one, so without that nobody has to leave it any room.
  return [back, about, surface.picked === undefined ? [] : [others]];
}
const aboutAll = (surface: Surface, field: Field, clipboard: Clipboard): Groups[1] => [
  { icon: "page", says: "New page", isName: true, onPress: () => newPage(surface) },
  saySomething(surface, field),
  wholeBoard(surface),
  paste(clipboard),
  { icon: "agent", says: "Copy for an agent", onPress: () => clipboard.copyForAgent() },
];
/** The key does the same. A phone has none. */
const paste = (clipboard: Clipboard): Item => ({
  ...{ icon: "paste", says: "Paste" },
  onPress: () => void clipboard.paste(),
});
/** At the selected box. Without one, it's a sentence on the board. */
const saySomething = (surface: Surface, field: Field): Item => ({
  ...{ icon: "say", says: "Say something" },
  onPress: () => {
    const { picked } = surface;
    if (picked === undefined) {
      writeInTheMiddle(surface, field);
    } else {
      field.sayAt(picked);
    }
  },
});
/** With a page there, it's the nearest place beside that. */
function writeInTheMiddle(surface: Surface, field: Field): void {
  const { view, pane } = surface;
  const [wide, high] = [200, surface.sentences.letters.line];
  const [x, y] = surface.freeSpot({ x: view.x - wide / 2, y: view.y - high / 2, wide, high });
  surface.goTo(reveal(view, pane, { x, y, wide, high }, 0));
  field.writeOn([x, y]);
}
const wholeBoard = (surface: Surface): Item => ({
  ...{ icon: "all", says: "Whole board", isOff: wholeOf(surface) === undefined },
  onPress: () => look(surface, "all"),
});
const gone = (surface: Surface): Item => ({
  ...{ icon: "gone", says: "Delete" },
  onPress: () => remove(surface),
});
/** Nothing comes back when no arrow is selected. */
function aboutArrow(surface: Surface, field: Field): Groups[1] | undefined {
  const { led = "", copy } = surface;
  const arrow = arrowAt(copy.shown, led);
  const says = arrow?.does || "What does it do?";
  return (
    arrow && [
      { icon: "name", says, isName: true, onPress: () => field.change(led) },
      { icon: "turn", says: "Turn around", onPress: () => turnAround(surface) },
      gone(surface),
    ]
  );
}
/** The same for a box and for a sentence. */
function aboutPicked(surface: Surface, field: Field, clipboard: Clipboard): Groups[1] | undefined {
  const { picked, noted, copy, sentences } = surface;
  const box = picked === undefined ? undefined : entryAt(copy.shown, picked)?.box;
  const words = sentences.named(noted);
  if (!box && !words) {
    return undefined;
  }
  const change = (): void =>
    picked === undefined ? field.change(noted ?? "") : field.write(picked, "", true);
  const what: Item = {
    // Its sign is another one after each press in there, but the button stays.
    ...{ id: "what", icon: box ? (box.kind ?? "box") : "text", says: "What it is" },
    // A sentence is always one.
    ...{ isOff: !box, opens: whatItCouldBe(surface) },
  };
  const top: Item = {
    ...{ icon: "top", says: "On top", isOn: box?.over !== undefined },
    // Only a box can lie on top of its page.
    isOff: !picked?.includes("."),
    onPress: () => onTop(surface),
  };
  return [
    { icon: "name", says: box?.name ?? words?.says ?? "", isName: true, onPress: change },
    what,
    saySomething(surface, field),
    gone(surface),
    { icon: "again", says: "One more", isOff: !box, onPress: () => duplicate(surface) },
    top,
    { icon: "copy", says: "Copy", isMore: true, onPress: () => clipboard.copy() },
    { ...paste(clipboard), isMore: true },
  ];
}
