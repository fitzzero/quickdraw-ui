import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Note {
  readonly id: number;
  readonly says: string;
  readonly undo?: (() => void) | undefined;
}
interface State {
  readonly lists: readonly string[];
  readonly notes: readonly Note[];
  readonly next: number;
}

const dropNote = (set: Setter<State>, id: number): void =>
  set(({ notes }) => ({ notes: notes.filter((one) => one.id !== id) }));

const addNote = (set: Setter<State>, says: string, undo?: () => void): void =>
  set(({ notes, next }) => ({ notes: [...notes, { id: next, says, undo }], next: next + 1 }));

const NoteRow = (
  { id, says, undo }: Note,
  set: Setter<State>,
): Fill<typeof Drawing, "Lists.Note"> => ({
  is: undo ? "undo" : null,
  Says: says,
  Undo: undo
    ? () => {
        undo();
        dropNote(set, id);
      }
    : undefined,
  onRead: () => dropNote(set, id),
});

const notesOf = (
  { notes }: State,
  set: Setter<State>,
): Pick<Fill<typeof Drawing, "Lists">, "Note"> => ({
  Note: { ...each(notes, NoteRow, set), says: "Notes" },
});

const ListRow = (list: string, set: Setter<State>): Fill<typeof Drawing, "List"> => ({
  Name: list,
  Remove: {
    called: `Remove ${list}`,
    onPress: () =>
      set(({ lists, notes, next }) => {
        const at = lists.indexOf(list);
        if (at < 0) {
          return {};
        }
        const undo = (): void =>
          set(({ lists: now }) =>
            now.includes(list) ? {} : { lists: [...now.slice(0, at), list, ...now.slice(at)] },
          );
        return {
          lists: lists.filter((one) => one !== list),
          notes: [...notes, { id: next, says: `“${list}” removed`, undo }],
          next: next + 1,
        };
      }),
  },
});

export const app: Screen<State> = {
  start: () => ({ lists: ["Groceries", "Books"], notes: [], next: 1 }),
  show: (now, set) =>
    fill(Drawing, "Lists", {
      Save: () => addNote(set, "Saved"),
      List: { ...each(now.lists, ListRow, set), says: "My lists" },
      ...notesOf(now, set),
    }),
};
