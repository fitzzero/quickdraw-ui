// What one can do with what is selected. Keys and the bar do the same things.
import { clear } from "#board/clear";
import type { Point } from "#board/rect";
import { write } from "#board/write";
import type { Change } from "#bones/act";
import { around, entryAt, isIn } from "#bones/address";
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
/** Types into a box: its name, or its words. */
export function writeIn(surface: Surface, path: string, words: string): void {
  const { choice, copy } = surface;
  if (!surface.has(path)) {
    surface.lose(path);
    return;
  }
  const changes = write(copy.shown, path, words);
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
      : { do: "set", box: picked, facts: {}, not: ["over", "at"] },
  ]);
  surface.pick(picked);
}
export function remove(surface: Surface): void {
  const { picked, noted, copy } = surface;
  if (picked !== undefined) {
    const gone: readonly Change[] = [{ do: "remove", box: picked }];
    const { tree } = change(copy.shown, gone);
    // A page takes its place along, and every box what has been said at it. So all of it comes back together, and
    // whatever has got that name meanwhile has nothing to do with it.
    const said = entryAt(tree, picked)
      ? []
      : [...copy.notes.values()].filter(({ on }) => on !== undefined && isIn(on, picked));
    const beside = {
      ...(!picked.includes(".") && { places: { [picked]: null } }),
      ...(said.length > 0 && { notes: said.map(({ id }) => ({ id, says: null })) }),
    };
    // With only one box left in it, a row that nobody drew goes, too.
    const left = clear(tree, around(picked));
    surface.make([...gone, ...left], Object.keys(beside).length > 0 ? beside : undefined);
  } else if (noted !== undefined) {
    takeAway(surface, noted);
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
    const question = surface.copy.notes.has(answers ?? "")
      ? [{ id: answers ?? "", says: null }]
      : [];
    surface.make([], { notes: [...question, { id, says, on }] });
  } else {
    surface.lose(on);
  }
}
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
    surface.make([], { notes: [{ ...before, id, says, at: [x, y] }] });
  }
  surface.note(id);
}
