// What is selected as a text for the clipboard, and what becomes of a text that comes from there.
import { clipHere, clipNote, clipOf } from "#board/clip";
import { type Clip, clipAll } from "#board/clip-all";
import type { Drawn, Target } from "#board/paste";
import { type Point, spanOf } from "#board/rect";
import type { Lies } from "#board/rows";
import { isWords } from "#board/several";
import { entries } from "#bones/tree";
import { lyingNow, lyingOn } from "#web/board/lying";
import { homeOf } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** Where everything lies, for whoever reads or writes the lines of an agent. */
export function liesOn({ copy, sheets }: Surface): Lies {
  const { shown: tree, places, notes } = copy;
  return { tree, places, notes, sizeOf: (page, other) => sheets.sizeOf(page, other) };
}
/** With `isCut`, the arrows that lead there come along as well. An arrow alone is nothing that one could paste. */
export function clipNow(surface: Surface, isCut = false): Clip | undefined {
  const { picked, noted = "", several, copy } = surface;
  const { shown, notes } = copy;
  if (picked !== undefined) {
    return { plain: clipOf(shown, picked), own: clipHere(shown, picked, isCut) };
  }
  if (several.length > 0) {
    return clipAll(copy, lyingOn(surface), several, liesOn(surface).sizeOf, isCut);
  }
  const says = notes.get(noted)?.says;
  return says === undefined ? undefined : { plain: says, own: clipNote(says) };
}
/** Where something goes that comes from there. With several boxes selected, that's behind the last one of them. */
export function aimAt({ picked, several, states, copy }: Surface, at: Point): Target {
  const isBox = several.some((name) => !isWords(name) && name.includes("."));
  const last = entries(copy.shown)
    .filter(({ path }) => several.includes(path))
    .at(-1);
  return { at, into: picked, states, ...(isBox && last && { behind: last.path }) };
}
/**
 * Selects what has come, and brings it into sight. For something that somebody says at a box, that's the box. When several
 * pages, sentences or boxes have come together, it's all of them.
 */
export function comeIntoSight(surface: Surface, { picks, takes = [] }: Drawn): void {
  const { copy, sentences } = surface;
  const all = takes.map((name) => (isWords(name) ? name : copy.whereIs(name)));
  if (all.length > 1) {
    surface.take(all);
    const own = lyingNow(surface);
    if (own.length > 0) {
      surface.reveal(spanOf(own));
      return;
    }
  }
  if (picks === undefined) {
    return;
  }
  const note = copy.notes.get(picks);
  const path = note ? note.on : copy.whereIs(picks);
  if (path === undefined) {
    surface.note(picks);
  } else if (all.length < 2) {
    surface.pick(path);
  }
  const sheet = surface.sheetNamed(path?.split(".")[0]);
  const rect = path !== undefined && sheet ? homeOf(sheet, path) : sentences.named(picks)?.rect;
  if (rect) {
    surface.reveal(rect);
  }
}
