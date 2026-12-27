// All that one can do with what is selected. The last line of the editor has the first five of them, and the menu at the hand
// has all.
import { canLiftSome } from "#board/lift-all";
import { FINGER } from "#web/board/aim";
import {
  duplicate,
  elsewhere,
  lineUp,
  onTop,
  othersOf,
  remove,
  turnAround,
} from "#web/board/changes";
import type { Clipboard } from "#web/board/clipboard";
import type { Field } from "#web/board/field";
import { look } from "#web/board/look";
import { makeParts } from "#web/board/parts";
import type { Option } from "#web/board/popup";
import { isSoFor } from "#web/board/state-items";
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
const cutOf = ({ clipboard }: Doing): Act => ({
  ...{ icon: "cut", says: "Cut", letter: "Ctrl X" },
  onChoose: () => clipboard.cut(),
});
const againOf = ({ surface }: Doing): Act => ({
  ...{ icon: "again", says: "One more", letter: "Ctrl D" },
  onChoose: () => duplicate(surface),
});
/** A finger has no Shift. So there is a button for that, and one that ends it. */
export function addingOf(surface: Surface): readonly Act[] {
  const { isAdding, dot } = surface;
  if (isAdding) {
    return [{ icon: "done", says: "Done", onChoose: () => surface.adds(false) }];
  }
  return dot === FINGER.dot
    ? [{ icon: "several", says: "Several", onChoose: () => surface.adds(true) }]
    : [];
}
/** In a row can only stand what lies on the board, and a sentence alone is no row. */
function rowOf({ surface }: Doing): readonly Act[] {
  const hasPages = surface.several.some((name) => surface.sheetNamed(name));
  return hasPages ? [{ icon: "row", says: "In a row", onChoose: () => lineUp(surface) }] : [];
}
/** In the last line of the editor, those that one needs the most. */
export function mainOf(doing: Doing): readonly Act[] {
  const { surface, clipboard } = doing;
  const { picked, led, several } = surface;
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
  const adding = addingOf(surface);
  if (several.length > 0) {
    return [copy, againOf(doing), ...rowOf(doing), ...adding, goneOf(doing)];
  }
  if (picked === undefined) {
    return [copy, ...adding, goneOf(doing)];
  }
  return [
    copy,
    { icon: "paste", says: "Paste", letter: "Ctrl V", onChoose: () => void clipboard.paste() },
    againOf(doing),
    { icon: "say", says: "Say something", letter: "C", onChoose: () => saySomething(doing) },
    ...adding,
    goneOf(doing),
  ];
}
/** The same, and whatever else there is. */
export function allOf(doing: Doing): readonly Act[] {
  const { surface, clipboard } = doing;
  const { picked, several } = surface;
  const main = mainOf(doing);
  const [first, ...others] = main;
  if (several.length > 0) {
    return [
      ...[...(first ? [first] : []), cutOf(doing), ...others.slice(0, -1)],
      ...[...partsFrom(surface), goneOf(doing)],
    ];
  }
  if (picked === undefined) {
    return main;
  }
  const { isOn: isOnTop, isOff: isFixed } = isSoFor(surface, "over");
  const more: readonly Act[] = [
    {
      ...{ icon: "next", says: "Somewhere else", isApart: true, isOff: !othersOf(surface) },
      onChoose: () => elsewhere(surface),
    },
    {
      ...{ icon: "top", says: isOnTop ? "Back into the page" : "On top of the page" },
      ...{ isOff: isFixed, onChoose: () => onTop(surface) },
    },
    ...partsFrom(surface),
    {
      ...{ icon: "copy", says: "Copy its address" },
      onChoose: () => clipboard.copyWords(picked),
    },
  ];
  return [...(first ? [first] : []), cutOf(doing), ...others.slice(0, -1), ...more, goneOf(doing)];
}
/** From then on it stands on the board itself, and its page shows it from there. A page and a part do that already. */
export const partsFrom = (surface: Surface): readonly Act[] =>
  canLiftSome(surface.copy.shown, surface.names)
    ? [
        {
          ...{ icon: "lift", says: surface.several.length > 0 ? "Make parts" : "Make a part" },
          onChoose: () => makeParts(surface),
        },
      ]
    : [];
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
