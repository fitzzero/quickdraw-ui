// All that one can do with what is selected. The last line of the editor has the first five of them, and the menu at the hand
// has all.
import { entryAt } from "#bones/address";
import { duplicate, elsewhere, onTop, othersOf, remove, turnAround } from "#web/board/changes";
import type { Clipboard } from "#web/board/clipboard";
import type { Field } from "#web/board/field";
import { look } from "#web/board/look";
import type { Option } from "#web/board/popup";
import type { Surface } from "#web/board/surface";

export interface Doing {
  readonly surface: Surface;
  readonly field: Field;
  readonly clipboard: Clipboard;
}
type Act = Option & { readonly icon: NonNullable<Option["icon"]> };

/** Whoever says something at a box begins a thread there. An app without threads still has the drawing for that. */
function saySomething({ surface, field }: Doing): void {
  const { picked, talk } = surface;
  if (talk) {
    talk.begin(picked);
  } else if (picked !== undefined) {
    field.sayAt(picked);
  }
}
const goneOf = ({ surface }: Doing): Act => ({
  ...{ icon: "gone", says: "Delete", letter: "Del", isApart: true },
  onChoose: () => remove(surface),
});
/** In the last line of the editor, those that one needs the most. */
export function mainOf(doing: Doing): readonly Act[] {
  const { surface, clipboard } = doing;
  const { picked, led } = surface;
  if (led !== undefined) {
    return [
      { icon: "turn", says: "Turn around", onChoose: () => turnAround(surface) },
      goneOf(doing),
    ];
  }
  const copy: Act = {
    ...{ icon: "copy", says: "Copy", letter: "Ctrl C" },
    onChoose: () => clipboard.copy(),
  };
  if (picked === undefined) {
    return [copy, goneOf(doing)];
  }
  return [
    copy,
    { icon: "paste", says: "Paste", letter: "Ctrl V", onChoose: () => void clipboard.paste() },
    { icon: "again", says: "One more", letter: "Ctrl D", onChoose: () => duplicate(surface) },
    { icon: "say", says: "Say something", letter: "C", onChoose: () => saySomething(doing) },
    goneOf(doing),
  ];
}
/** The same, and whatever else there is. */
export function allOf(doing: Doing): readonly Act[] {
  const { surface, clipboard } = doing;
  const { picked, copy } = surface;
  const main = mainOf(doing);
  if (picked === undefined) {
    return main;
  }
  const [first, ...others] = main;
  const cut: Act = {
    ...{ icon: "cut", says: "Cut", letter: "Ctrl X" },
    onChoose: () => clipboard.cut(),
  };
  const isOnTop = entryAt(copy.shown, picked)?.box.over !== undefined;
  const more: readonly Act[] = [
    {
      ...{ icon: "next", says: "Somewhere else", isApart: true, isOff: !othersOf(surface) },
      onChoose: () => elsewhere(surface),
    },
    {
      ...{ icon: "top", says: isOnTop ? "Back into the page" : "On top of the page" },
      ...{ isOff: !picked.includes("."), onChoose: () => onTop(surface) },
    },
    {
      ...{ icon: "copy", says: "Copy its address" },
      onChoose: () => clipboard.copyWords(picked),
    },
  ];
  return [...(first ? [first] : []), cut, ...others.slice(0, -1), ...more, goneOf(doing)];
}
/** With nothing below the hand, it's about the whole board. */
export function boardOf({ surface, clipboard }: Doing): readonly Act[] {
  const { sheets, sentences } = surface;
  const isEmpty = sheets.all.length + sentences.all.length === 0;
  return [
    { icon: "paste", says: "Paste", letter: "Ctrl V", onChoose: () => void clipboard.paste() },
    {
      icon: "all",
      says: "Whole board",
      letter: "Home",
      isOff: isEmpty,
      onChoose: () => look(surface, "all"),
    },
    { icon: "agent", says: "Copy for an agent", onChoose: () => clipboard.copyForAgent() },
  ];
}
