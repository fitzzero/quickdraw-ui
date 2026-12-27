// What the bar shows: what is selected, and what one can do with it. And the two things that are about the
// whole board.
import { pageFrom, reveal } from "#board/view";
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
import { look } from "#web/board/look";
import { pagesOf } from "#web/board/pages";
import type { Surface } from "#web/board/surface";

export { bringIntoSight, look, lookFirst, where } from "#web/board/look";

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

/**
 * What is always there, then what is about the selection, and at the end what comes and goes. What there is no
 * room for goes behind "More", the last one first. So the most important ones stand in front.
 */
export function itemsOf(surface: Surface, field: Field, clipboard: Clipboard): Groups {
  const { copy } = surface;
  if (!surface.canDraw) {
    return [[], [wholeBoard(surface), ...pagesOf(surface)], []];
  }
  const back: readonly Item[] = [
    { icon: "undo", says: "Undo", isOff: !copy.canUndo(), onPress: () => surface.undo() },
    { icon: "redo", says: "Redo", isOff: !copy.canUndo(true), onPress: () => surface.undo(true) },
  ];
  const others: Item = {
    ...{ icon: "next", says: "Somewhere else", isAway: !othersOf(surface) },
    onPress: () => elsewhere(surface),
  };
  const about = aboutArrow(surface, field) ?? aboutPicked(surface, field, clipboard);
  if (!about) {
    // That comes with the fourth page. At the end of the bar, nothing moves for it, and it's never behind "More".
    return [back, aboutAll(surface, field, clipboard), pagesOf(surface)];
  }
  const { picked } = surface;
  // The first one only comes for a box, and the second one for a page. Nothing else has to leave them any room.
  const all: Item = { ...backToAll(surface), isAway: !surface.sheetNamed(picked) };
  return [back, about, picked === undefined ? [] : [others, all]];
}
const aboutAll = (surface: Surface, field: Field, clipboard: Clipboard): Groups[1] => [
  { icon: "page", says: "New page", isName: true, onPress: () => newPage(surface) },
  // On a phone with many pages, there is only room for one of these. The way to all of them comes first.
  wholeBoard(surface),
  saySomething(surface, field),
  paste(clipboard),
  { icon: "agent", says: "Copy for an agent", onPress: () => clipboard.copyForAgent() },
];
/** The key does the same. A phone has none. */
const paste = (clipboard: Clipboard): Item => ({
  ...{ icon: "paste", says: "Paste" },
  onPress: () => void clipboard.paste(),
});
/** At the selected box, it begins a thread. Without a box, it's a sentence on the board. */
const saySomething = (surface: Surface, field: Field): Item => ({
  ...{ icon: "say", says: "Say something" },
  onPress: () => {
    const { picked, talk } = surface;
    if (picked === undefined) {
      writeInTheMiddle(surface, field);
    } else if (talk) {
      talk.begin(picked);
    } else {
      // An app without threads still has the drawing, and that can say something at its boxes.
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
/** Whoever has gone to a page can go back from there, and then nothing is selected, as before. */
const backToAll = (surface: Surface): Item => ({
  ...{ ...wholeBoard(surface), id: "back" },
  onPress: () => {
    surface.pick(undefined);
    look(surface, "all");
  },
});
const wholeBoard = (surface: Surface): Item => ({
  ...{ icon: "all", says: "Whole board" },
  isOff: surface.sheets.all.length + surface.sentences.all.length === 0,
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
