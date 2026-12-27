// What one can do with what is selected. Keys and the bar do the same things.
import { become, type Could, couldBe, type State, statesOf, turn } from "#board/become";
import { copyOf } from "#board/copy-of";
import { now } from "#board/follow";
import { gone } from "#board/gone";
import type { Point } from "#board/rect";
import { call, write } from "#board/write";
import { arrowAt, arrowName, entryAt } from "#bones/address";
import { change } from "#bones/change";
import { type Choice, nextOf } from "#web/board/choice";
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
/** The same box once more, right behind this one. A page's copy lies beside its page. */
export function duplicate(surface: Surface): void {
  const { picked, copy } = surface;
  const made = picked === undefined ? undefined : copyOf(copy.shown, picked);
  if (picked === undefined || !made) {
    return;
  }
  const place = surface.placeBeside(picked);
  const beside = place && { places: { [made.box]: [place.x, place.y] as const } };
  if (surface.make(made.changes, beside)) {
    surface.pick(copy.whereIs(made.box));
    if (place) {
      surface.reveal(place);
    }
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
  const { picked, noted, led, copy } = surface;
  const arrow = arrowAt(copy.shown, led);
  if (picked !== undefined) {
    const { changes, whole, says } = gone(copy.shown, picked);
    const { tree, moved } = change(copy.shown, changes);
    // A page takes its place along, and every box what has been said at it. So all of it comes back together,
    // whatever has got that name meanwhile.
    const said = [...copy.notes.values()].filter(
      ({ on = "" }) => surface.has(on) && !entryAt(tree, now(on, moved)),
    );
    const beside = {
      ...(!picked.includes(".") && { places: { [picked]: null } }),
      ...(said.length > 0 && { notes: said.map(({ id }) => ({ id, says: null })) }),
    };
    const isMore = Object.keys(beside).length > 0;
    if (surface.make(changes, isMore ? beside : undefined, whole) && says !== undefined) {
      surface.ears.say(says);
    }
  } else if (noted !== undefined) {
    takeAway(surface, noted);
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
export function sayAt(surface: Surface, { id, on, answers }: Saying, words: string): void {
  const says = words.trim();
  if (says === "") {
    return;
  }
  if (surface.has(on)) {
    // Somebody else can have answered it meanwhile. Then these words still count.
    const isThere = answers !== undefined && surface.copy.notes.has(answers);
    const question = isThere ? [{ id: answers, says: null }] : [];
    surface.make([], { notes: [...question, { id, says, on }] });
  } else {
    surface.lose(on);
  }
}
/** No other page gives anything the same number. */
export const newNote = ({ copy }: Surface): string => `${copy.page}:${Date.now().toString(36)}`;
/** Writes a sentence on the board, or lets it say or stand something else. Without words, it goes away. */
export function say(surface: Surface, id: string, words: string, at: Point): void {
  const { sentences, copy } = surface;
  const before = copy.notes.get(id);
  const says = words.trim();
  if (says === "") {
    if (before) {
      takeAway(surface, id);
    }
    return;
  }
  // Somebody else can have moved it meanwhile.
  const [x, y] = surface.freeSpot(sentences.of(id, says, before?.at ?? at).rect);
  if (says !== before?.says || x !== before.at?.[0] || y !== before.at[1]) {
    const on = before?.on;
    surface.make([], { notes: [{ id, says, at: [x, y], ...(on !== undefined && { on }) }] });
  }
  surface.note(id);
}
