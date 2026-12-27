// Who is in a chat. One changes its title, or somebody's name, right where it stands. Nothing in here says where the focus
// goes: whoever presses "Rename" can type, and after "Save" the keyboard is back at "Rename".
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

export type { Setter } from "@fitzzero/quickdraw-ui/engine";
export interface Person {
  readonly id: number;
  readonly name: string;
  /** What somebody types in place of the name right now. */
  readonly draft?: string;
}
export interface State {
  readonly title: string;
  /** What somebody types in place of the title, or null while it only stands there. */
  readonly draft: string | null;
  readonly people: readonly Person[];
  readonly note: string;
}
const NAMES = "Ada Ben Cleo Dan Ella Finn Gia Hugo Iris Jon Kira Leo".split(" ");

/** The same person with another name, or with none that somebody types. Without a word, the name stays. */
const named = ({ id, name }: Person, words = name): Person => ({ id, name: words.trim() || name });
const change = (id: number, to: (person: Person) => Person) => {
  return ({ people }: State): Partial<State> => ({
    people: people.map((person) => (person.id === id ? to(person) : person)),
  });
};

/** What all rows share: how one changes the state, and how one asks the server for that first. */
interface Shared {
  readonly set: Setter<State>;
  readonly ask: Setter<State>;
}
const PersonRow = (person: Person, { set, ask }: Shared): Fill<typeof Drawing, "Person"> => {
  const { id, name, draft } = person;
  const save = (): void => ask(change(id, (now) => named(now, now.draft)));
  return {
    is: draft === undefined ? "shown" : "changing",
    Who: name,
    Rename: {
      says: "Rename",
      onPress: () => ask(change(id, (now) => ({ ...now, draft: now.name }))),
    },
    Remove: () => ask(({ people }) => ({ people: people.filter((one) => one.id !== id) })),
    Name: {
      value: draft ?? "",
      onType: (words) => set(change(id, (now) => ({ ...now, draft: words }))),
      onEnter: save,
      onEscape: () => set(change(id, (now) => named(now))),
    },
    Save: save,
    Cancel: () => ask(change(id, (now) => named(now))),
  };
};

/** The page. Its server takes so many milliseconds for every answer. With 0, it's there at once. */
export const membersWith = (after = 0): Screen<State> => {
  const shared = new WeakMap<Setter<State>, Shared>();
  const sharedFor = (set: Setter<State>): Shared => {
    const ask: Setter<State> = (then) => {
      if (after > 0) {
        setTimeout(() => set(then), after);
      } else {
        set(then);
      }
    };
    const own = shared.get(set) ?? { set, ask };
    shared.set(set, own);
    return own;
  };
  return {
    start: () => ({
      ...{ title: "Night walk", draft: null, note: "" },
      people: NAMES.map((name, id) => ({ id, name })),
    }),
    show: ({ title, draft, people, note }, set) => {
      const { ask } = sharedFor(set);
      const save = (): void =>
        ask((now) => ({ title: now.draft?.trim() || now.title, draft: null }));
      return fill(Drawing, "Members", {
        Head: draft === null ? "shown" : "changing",
        Title: title,
        Edit: () => ask((now) => ({ draft: now.title })),
        "New title": {
          value: draft ?? "",
          onType: (words) => set(() => ({ draft: words })),
          onEnter: save,
          onEscape: () => set(() => ({ draft: null })),
          // Whoever goes on somewhere else has said enough.
          onLeave: save,
        },
        People: people.length === 0 ? "empty" : null,
        Person: each(people, PersonRow, sharedFor(set)),
        Note: { value: note, onType: (words) => set(() => ({ note: words })) },
      });
    },
  };
};
