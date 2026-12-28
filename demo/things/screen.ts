// A repair shop. Each row can be pressed, and has a button of its own in it.
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

export interface Repair {
  readonly id: number;
  readonly name: string;
  readonly about: string;
  readonly isUrgent: boolean;
}
export interface State {
  readonly repairs: readonly Repair[];
  readonly isUrgent: boolean;
  /** What somebody writes about a new one, or null while nobody does. */
  readonly draft: string | null;
}

const THINGS =
  "Toaster,Radio,Bike,Kettle,Lamp,Clock,Kite,Camera,Violin,Skates,Fan,Printer,Umbrella,Record player".split(
    ",",
  );
const PEOPLE = "Ada,Ben,Cleo,Dan,Ella,Finn,Gia,Hugo,Iris".split(",");
const DAYS = "Monday,Tuesday,Wednesday,Thursday,Friday".split(",");
const repairsOf = (count: number): readonly Repair[] =>
  Array.from({ length: count }, (_, id) => ({
    id,
    name: THINGS[id % THINGS.length] ?? "",
    about: `${PEOPLE[(id * 4) % PEOPLE.length]} · since ${DAYS[(id * 3) % DAYS.length]}`,
    isUrgent: id % 3 === 0,
  }));

const RepairRow = (
  { id, name, about }: Repair,
  set: Setter<State>,
): Fill<typeof Drawing, "Repair"> => ({
  Face: { src: null, says: name },
  ...{ Name: name, About: about },
  Done: () => set(({ repairs }) => ({ repairs: repairs.filter((one) => one.id !== id) })),
  onPress: () =>
    set(({ repairs }) => ({
      repairs: [
        ...repairs.filter((one) => one.id === id),
        ...repairs.filter((one) => one.id !== id),
      ],
    })),
});

export const repairsWith = (count: number, isOpen = false): Screen<State> => ({
  start: () => ({ repairs: repairsOf(count), isUrgent: false, draft: isOpen ? "A" : null }),
  show: ({ repairs, isUrgent, draft }, set) => {
    const close = (): void => set(() => ({ draft: null }));
    const add = (): void =>
      set((now) => {
        const id = 1 + Math.max(-1, ...now.repairs.map((one) => one.id));
        const fresh = { id, name: (now.draft ?? "").trim(), about: "Just now", isUrgent: true };
        return { repairs: [fresh, ...now.repairs], draft: null };
      });
    const isEmpty = draft?.trim() === "";
    return fill(Drawing, "Repairs", {
      New: () => set(() => ({ draft: "" })),
      Urgent: { on: isUrgent, onToggle: (on) => set(() => ({ isUrgent: on })) },
      Repair: each(
        repairs.filter((one) => one.isUrgent || !isUrgent),
        RepairRow,
        set,
      ),
      "New one":
        draft === null
          ? null
          : {
              Thing: {
                value: draft,
                onType: (words) => set(() => ({ draft: words })),
                onEnter: () => (isEmpty ? undefined : add()),
              },
              ...{ Cancel: close, Add: isEmpty ? null : add, onClose: close },
            },
    });
  },
});
