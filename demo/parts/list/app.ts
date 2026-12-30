import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { type Person, server } from "../server";
import Drawing from "./drawing";

interface State {
  /** Nobody knows them as long as they are on their way. */
  readonly people: readonly Person[] | undefined;
  /** Why they couldn't come. */
  readonly wrong: string | null;
}

async function load(set: Setter<State>): Promise<void> {
  set(() => ({ people: undefined, wrong: null }));
  try {
    const people = await server.people();
    set(() => ({ people }));
  } catch (error) {
    set(() => ({ wrong: error instanceof Error ? error.message : "It didn't say why." }));
  }
}
function stateOf({ people, wrong }: State): "filled" | "loading" | "empty" | "failed" {
  if (people) {
    return people.length > 0 ? "filled" : "empty";
  }
  return wrong === null ? "loading" : "failed";
}

const PersonRow = (
  { id, name, wrote }: Person,
  set: Setter<State>,
): Fill<typeof Drawing, "People.List.Person"> => ({
  Face: { src: null, letter: name },
  Who: { to: `#${id}`, says: `${name}, ${wrote}` },
  Name: name,
  About: wrote,
  Remove: {
    // Your server has to hear of it as well.
    onPress: () => set(({ people }) => ({ people: people?.filter((one) => one.id !== id) })),
    called: `Remove ${name}`,
  },
});
const listOf = (now: State, set: Setter<State>): Fill<typeof Drawing, "People"> => ({
  List: stateOf(now),
  Person: { ...each(now.people, PersonRow, set), says: "People" },
  Invite: () => load(set),
  Why: now.wrong ?? "",
  Again: () => load(set),
});

export const app: Screen<State> = {
  start: () => ({ people: undefined, wrong: null }),
  follow: (set) => {
    void load(set);
    return () => undefined;
  },
  show: (now, set) => fill(Drawing, "People", listOf(now, set)),
};
