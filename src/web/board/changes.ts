// What one can do with what is selected. Keys and the bar do the same things.
import { become, type Could, couldBe, type State, statesOf, turn } from "#board/become";
import { inRow } from "#board/in-row";
import { type Point, spanOf } from "#board/rect";
import { copyAll, goneAll, isWords, movedAlong } from "#board/several";
import { freePlaceFor } from "#board/view";
import { call, write } from "#board/write";
import { arrowAt, arrowName, entryAt } from "#bones/address";
import { type Choice, nextOf } from "#web/board/choice";
import { freeSpot, lyingNow, lyingOn, showAll, takenWithLooks } from "#web/board/lying";
import type { Surface } from "#web/board/surface";

/** The other places for the box that somebody has just drawn, while that one is selected. */
export function othersOf({ choice, picked }: Surface): Choice | undefined {
  return choice && choice.box === picked && choice.landings.length > 1 ? choice : undefined;
}
/** Takes the next best one of them. */
export function elsewhere(surface: Surface): void {
  const choice = othersOf(surface);
  const next = choice && nextOf(choice);
  if (!next) {
    return;
  }
  const { copy } = surface;
  copy.undo();
  if (choice.name !== undefined) {
    copy.undo();
  }
  surface.make(next.changes);
  const box = copy.whereIs(next.box);
  surface.choice = { ...next.choice, box };
  surface.pick(box);
}
/** Types into a box: what it says, or only its name. */
export function writeIn(surface: Surface, path: string, words: string, isName = false): void {
  const { choice, copy } = surface;
  if (!surface.has(path)) {
    surface.lose(path);
    return;
  }
  const changes = (isName ? call : write)(copy.shown, path, words);
  const [first] = changes;
  if (!first || !surface.make(changes)) {
    return;
  }
  if (choice?.box === path && surface.picked && first.do === "rename" && !choice.name) {
    // Whoever names a box right away can still want it somewhere else.
    surface.choice = { ...choice, name: first.name, box: surface.picked };
    surface.ears.refresh();
  }
}
/** One thing that a box could be, as the bar shows it. */
interface Shown extends Omit<Could, "kind"> {
  readonly icon: NonNullable<Could["kind"]> | "box" | State;
  readonly onPress: () => void;
}
/**
 * What the selected box could be. A press on one of them makes it that. Behind those stands how it is, when somebody
 * can use it: on, or disabled.
 */
export function whatItCouldBe(surface: Surface): readonly Shown[] {
  const { picked = "", copy } = surface;
  const box = entryAt(copy.shown, picked)?.box;
  const states = (box ? statesOf(box) : []).map(
    ({ state, ...one }): Shown => ({
      ...{ ...one, icon: state, isOff: false },
      onPress: () => box && surface.make([turn(box, picked, state)]),
    }),
  );
  const kinds = couldBe(copy.shown, picked).map(
    ({ kind, ...one }): Shown => ({
      ...{ ...one, icon: kind ?? "box" },
      onPress: () => {
        const changes = become(copy.shown, picked, kind);
        if (changes.length > 0) {
          surface.make(changes);
        }
      },
    }),
  );
  return [...kinds, ...states];
}
/**
 * What is selected once more. A box stands right behind the first one, and pages lie beside theirs, as they lie to each other.
 * A sentence alone needs no copy.
 */
export function duplicate(surface: Surface): void {
  const { names, noted, copy, view, pane } = surface;
  if (names.length === 0 || noted !== undefined) {
    return;
  }
  const own = lyingNow(surface);
  const { wide } = spanOf(own);
  const right = own.map((one) => ({ ...one, x: one.x + wide }));
  const spots = movedAlong(own, freePlaceFor(right, takenWithLooks(surface), view, pane));
  let count = 0;
  const newId = (): string => `${newNote(surface)}.${(count += 1)}`;
  const made = copyAll(copy, names, spots, newId);
  if (surface.make(made.changes, made.beside)) {
    surface.take(made.names.map((name) => (isWords(name) ? name : copy.whereIs(name))));
    showAll(surface, spots);
  }
}
/** Puts the selected pages side by side, as an agent does with `line up`. */
export function lineUp(surface: Surface): void {
  const { names, copy, ears } = surface;
  const beside = inRow(copy, lyingOn(surface), names);
  if (!beside) {
    ears.say("They stand in a row already.");
  } else if (surface.make([], beside)) {
    showAll(surface, lyingNow(surface));
  }
}
/** Lays what is selected on top of its page, as a dialog lies there, or puts it back where it's written. */
export function onTop(surface: Surface): void {
  const { picked, copy } = surface;
  const box = picked === undefined ? undefined : entryAt(copy.shown, picked)?.box;
  if (!picked || !box || !picked.includes(".")) {
    return;
  }
  const page = picked.split(".")[0] ?? "";
  const wide = Math.round(Math.min(480, (entryAt(copy.shown, page)?.box.wide ?? 390) * 0.84));
  const facts = { over: page, at: "middle", wide: box.wide ?? wide } as const;
  surface.make([
    box.over === undefined
      ? { do: "set", box: picked, facts, ...(box.rest && { not: ["rest"] }) }
      : { do: "set", box: picked, facts: {}, not: ["over", "at", "near"] },
  ]);
  surface.pick(picked);
}
/** Lets an arrow do something else. A new one and its words are one step for whoever takes that back. */
export function tell(surface: Surface, name: string, words: string, isNew: boolean): void {
  const { copy } = surface;
  const [arrow, does] = [arrowAt(copy.shown, name), words.replaceAll(/\s+/g, " ").trim()];
  if (!arrow) {
    surface.ears.say("This arrow was deleted by someone else.");
  } else if (does !== arrow.does) {
    if (isNew) {
      copy.undo();
    }
    surface.make([{ do: "connect", arrow: { ...arrow, does } }]);
  }
}
/** Lets the selected arrow go the other way. One that goes there already comes back in its place. */
export function turnAround(surface: Surface): void {
  const { led, copy } = surface;
  const arrow = arrowAt(copy.shown, led);
  if (arrow) {
    const back = { ...arrow, from: arrow.to, to: arrow.from };
    const old = arrowAt(copy.shown, arrowName(back));
    surface.make([
      old ? { do: "connect", arrow: { ...arrow, does: old.does } } : { do: "disconnect", arrow },
      { do: "connect", arrow: back },
    ]);
    surface.note(arrowName(back));
  }
}
export function remove(surface: Surface): void {
  const { names, led, copy } = surface;
  const arrow = arrowAt(copy.shown, led);
  if (names.length > 0) {
    const { changes, beside, whole, says } = goneAll(copy, names);
    if (surface.make(changes, beside, whole) && says !== undefined) {
      surface.ears.say(says);
    }
  } else if (arrow) {
    surface.make([{ do: "disconnect", arrow }]);
  }
}
/** Takes away a sentence, a remark, or a question that nobody has answered. */
export function takeAway(surface: Surface, id: string): void {
  surface.make([], { notes: [{ id, says: null }] });
}
/** What somebody is about to say at a box, under which number, and which question that answers. */
export interface Saying {
  readonly id: string;
  /** The address of the box. */
  readonly on: string;
  readonly answers?: string;
}
/**
 * Says something at a box. An answer takes its question away in the same stroke, and does nothing else. That's how
 * whoever has asked tells it from a question that somebody only took away.
 */
export function sayAt(surface: Surface, { id, on, answers }: Saying, words: string): boolean {
  const says = words.trim();
  if (says === "") {
    return true;
  }
  if (surface.has(on)) {
    // Somebody else can have answered it meanwhile. Then these words still count.
    const isThere = answers !== undefined && surface.copy.notes.has(answers);
    const question = isThere ? [{ id: answers, says: null }] : [];
    return surface.make([], { notes: [...question, { id, says, on }] });
  }
  surface.lose(on);
  return true;
}
/** No other page gives anything the same number. */
export const newNote = ({ copy }: Surface): string => `${copy.page}:${Date.now().toString(36)}`;
/** Writes a sentence on the board, or lets it say or stand something else. Without words, it goes away. */
export function say(surface: Surface, id: string, words: string, at: Point): boolean {
  const { sentences, copy } = surface;
  const before = copy.notes.get(id);
  const says = words.trim();
  if (says === "") {
    if (before) {
      takeAway(surface, id);
    }
    return true;
  }
  // Somebody else can have moved it meanwhile.
  const [x, y] = freeSpot(surface, sentences.of(id, says, before?.at ?? at).rect);
  if (says !== before?.says || x !== before.at?.[0] || y !== before.at[1]) {
    const on = before?.on;
    const note = { id, says, at: [x, y], ...(on !== undefined && { on }) } as const;
    if (!surface.make([], { notes: [note] })) {
      return false;
    }
  }
  surface.note(id);
  return true;
}
