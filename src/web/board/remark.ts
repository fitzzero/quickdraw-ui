// What the drawing itself says at a box, for whoever builds it, as the editor shows and changes it.
import type { ActiveNote } from "#board/beside";
import { newNote, sayAt, takeAway } from "#web/board/changes";
import type { Surface } from "#web/board/surface";

/** The newest remark at this box, if there is one. A question is none. */
export const remarkOf = ({ copy }: Surface, path: string): ActiveNote | undefined =>
  [...copy.notes.values()].filter(({ on, asks }) => on === path && !asks).at(-1);
/** Lets that one say something else. Without words, it goes away. */
export function remarkAt(surface: Surface, path: string | undefined, words: string): void {
  if (path === undefined) {
    return;
  }
  const [old, says] = [remarkOf(surface, path), words.trim()];
  if (old && says === "") {
    takeAway(surface, old.id);
  } else if (says !== (old?.says ?? "")) {
    sayAt(surface, { id: old?.id ?? newNote(surface), on: path }, words);
  }
}
