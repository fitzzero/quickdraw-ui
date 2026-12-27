// Only the tests in `browser` open this page. It has what the chat page doesn't: lists in a list, a button
// in a row that can be pressed itself, a menu, a toggle, and a field that takes nothing but digits.
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import Drawing from "./drawing";

interface Person {
  readonly id: string;
  readonly group: string;
  /** More about them, which can take several lines. */
  readonly about?: string;
}
interface Group {
  readonly id: string;
  readonly people: readonly Person[];
}
interface State {
  readonly groups: readonly Group[];
  readonly code: string;
  readonly isQuiet: boolean;
  readonly isMenu: boolean;
  /** How many dialogs are open. The second one comes from a button in the first. */
  readonly dialogs: number;
  readonly isToast: boolean;
  /** What happened last. */
  readonly said: string;
}
const groupOf = (id: string, names: string): Group => ({
  id,
  people: names.split(" ").map((name) => ({ id: name, group: id })),
});
const without = (groups: readonly Group[], { id, group }: Person): readonly Group[] =>
  groups.map((one) =>
    one.id === group ? { ...one, people: one.people.filter((other) => other.id !== id) } : one,
  );

const team: Screen<State> = {
  start: () => ({
    groups: [groupOf("Kitchen", "Ada Ben Cleo"), groupOf("Garden", "Dan Ella")],
    ...{ code: "", isQuiet: false, isMenu: false, dialogs: 0, isToast: false },
    said: "Nothing yet",
  }),
  // The tests change the state by hand.
  follow: (set) => {
    Object.assign(window, { set });
    return () => undefined;
  },
  show: ({ groups, code, isQuiet, isMenu, dialogs, isToast, said }, set) => {
    // Both of these know the code as it is right now. The rows don't run again when it changes.
    const MemberRow = (person: Person): Fill<typeof Drawing, "Member"> => {
      if (person.id === "Nobody") {
        throw new Error("Nobody can't be shown");
      }
      const say = (word: string): void => set(() => ({ said: `${word} ${person.id} ${code}` }));
      return {
        Who: person.id + (person.about ?? ""),
        Remove: () => {
          say("Without");
          set((now) => ({ groups: without(now.groups, person) }));
        },
        onPress: () => say("Hello"),
      };
    };
    const GroupRow = ({ id, people }: Group): Fill<typeof Drawing, "Group"> => ({
      Name: id,
      Member: each(people, MemberRow),
    });
    const close = (): void => set(() => ({ isMenu: false }));
    const show = (count: number) => (): void => set(() => ({ dialogs: count }));
    return fill(Drawing, "Team", {
      Menu: () => set((now) => ({ isMenu: !now.isMenu })),
      Code: { value: code, onType: (text) => set(() => ({ code: text.replaceAll(/\D/g, "") })) },
      Quiet: { on: isQuiet, onToggle: (on) => set(() => ({ isQuiet: on })) },
      Group: each(groups, GroupRow),
      Said: said,
      Help: "#help",
      Actions: isMenu ? { Rename: close, Leave: () => undefined, onClose: close } : null,
      Rules: show(1),
      Paper: dialogs > 0 ? { More: show(2), onClose: show(0) } : null,
      "Fine print": dialogs > 1 ? { Agree: show(0), onClose: show(1) } : null,
      Toast: isToast ? { Undo: () => set(() => ({ isToast: false, said: "Undone" })) } : null,
    });
  },
};

const root = document.getElementById("app");
if (root) {
  const isPlain = new URLSearchParams(location.search).has("plain");
  Object.assign(window, { playing: play(root, team, { skin: bones, isPlain }) });
}
export type { Setter, State };
