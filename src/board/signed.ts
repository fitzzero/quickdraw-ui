// Who says something. Everybody reads the name above the words, so no page can choose it: a room writes it.
import type { ActiveNote, HistoryEntry } from "#board/beside";
import type { Beside, Note } from "#board/wire";
import { isIn } from "#bones/address";

/** Whether a note says who it's from, or that it's a question. */
const isSigned = ({ by, asks }: Note): boolean => by !== undefined || asks !== undefined;
/** The same words there, with the name above these ones. Without one, they get the name of whoever sends them. */
const signedAs = ({ id, says, on, at, step }: Note, { by, asks }: Partial<Note> = {}): Note => ({
  ...{ id, says },
  ...(on !== undefined && { on }),
  ...(at !== undefined && { at }),
  ...(step && { step }),
  ...(by !== undefined && { by }),
  ...(asks && { asks }),
});

/** What a room knows about a stroke that takes back another one of the same page. */
export interface Undoing {
  /** All strokes that it remembers. */
  readonly timeline: readonly HistoryEntry[];
  /** The one that is taken back. */
  readonly undone: HistoryEntry | undefined;
  /** The room has refused that one. So nobody's words went away with it. */
  readonly isRefused: boolean;
  /** What the room itself would bring back beside the drawing. */
  readonly back: Beside | undefined;
  /** The boxes that this one adds. */
  readonly added: readonly string[];
  /** What everybody says right now, at the boxes as this stroke leaves them. */
  readonly there: ReadonlyMap<string, ActiveNote>;
}

const noteIn = (beside: Beside | undefined, id: string): Note | undefined =>
  beside?.notes?.find((note) => note.id === id);
/**
 * What a person's page may send. Whatever it claims about who has said something counts for nothing, and only an agent
 * asks. Whoever only puts words somewhere else hasn't said them. When a page takes back a stroke of its own, everything
 * comes back as the room remembers it, and not as the page says. The strokes of an agent are made on the server, which
 * can say on purpose for whom it answers.
 */
export function signed(notes: readonly Note[], undoing: Undoing): readonly Note[] {
  const { undone, isRefused, there } = undoing;
  return notes.map((note) => {
    const { id, says } = note;
    const known = there.get(id);
    if (known?.says === says) {
      return isRefused ? known : signedAs(note, known);
    }
    if (!isSigned(note) || !(isRefused || noteIn(undone?.beside, id))) {
      return signedAs(note);
    }
    return remembered(note, undoing) ?? known ?? { id, says: null };
  });
}

/**
 * What an agent may send. It can say on purpose for whom it speaks, with another name than the one that stands there. But
 * whoever changes words has said the new ones, so the old name doesn't stay above them.
 */
export const owned = (
  notes: readonly Note[],
  there: ReadonlyMap<string, ActiveNote>,
): readonly Note[] =>
  notes.map((note) => {
    const known = there.get(note.id);
    const isOther = known?.says !== note.says && known?.by === note.by;
    return isOther ? signedAs(note, note.asks && { asks: note.asks }) : note;
  });

/** What comes back. When somebody has changed the words since then, or has taken them away, that counts. */
function remembered({ id, on = "" }: Note, undoing: Undoing): Note | undefined {
  const { timeline, undone, back, added } = undoing;
  const isLeft = isAsLeft(id, undoing);
  if (!added.some((path) => isIn(on, path))) {
    return isLeft ? noteIn(back, id) : undefined;
  }
  // Its box comes back with this stroke, perhaps under another name. When two people delete the same box, the first
  // one has taken the words along. They come back as well then. What somebody has taken away on its own doesn't.
  const last = timeline.filter((one) => changes(one, id)).at(-1);
  const at = noteIn(last?.besideBack, id)?.on ?? "";
  const hasGoneAlong = last?.did.some(({ done }) => done.do === "remove" && isIn(at, done.box));
  const was = noteIn((isLeft ? undone : hasGoneAlong ? last : undefined)?.besideBack, id);
  return was && { ...was, on };
}
/** Whether the words are as the stroke has left them that is taken back now, or like that again. */
function isAsLeft(id: string, { timeline, undone, there }: Undoing): boolean {
  if (!undone || !changes(undone, id)) {
    return false;
  }
  const isOver = timeline.some(({ undoes, page }) => undoes === undone.id && page === undone.page);
  return !isOver && noteIn(undone.beside, id)?.says === (there.get(id)?.says ?? null);
}
/** Whether a stroke has changed these words, and not only their place. */
const changes = ({ beside, besideBack }: HistoryEntry, id: string): boolean =>
  noteIn(beside, id)?.says !== noteIn(besideBack, id)?.says;
