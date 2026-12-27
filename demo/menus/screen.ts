// Three menus, each at its button: one in a bar, one below a list, and one for every row of that list. The page has only
// one of the third kind, and fills it for the row that somebody has pressed.
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

export interface Plan {
  readonly id: number;
  readonly name: string;
}
const WAYS = ["Newest first", "Oldest first", "By name"] as const;
type Way = (typeof WAYS)[number];
export interface State {
  readonly plans: readonly Plan[];
  readonly way: Way;
  /** The menu that is open. For the one of a plan, that's the number of the plan. */
  readonly open: "Order" | "New plan" | number | null;
  readonly topic: string;
}

const NAMES = "Picnic,Bakery,Book club,Night walk,Garden,Lost and found,Rain songs,Harbour".split(
  ",",
);
const plansOf = (count: number): readonly Plan[] =>
  Array.from({ length: count }, (_, at) => {
    const name = NAMES[at % NAMES.length] ?? "";
    return { id: count - at, name: at < NAMES.length ? name : `${name} ${at}` };
  });

const INTO: Readonly<Record<Way, (one: Plan, other: Plan) => number>> = {
  "Newest first": (one, other) => other.id - one.id,
  "Oldest first": (one, other) => one.id - other.id,
  "By name": (one, other) => one.name.localeCompare(other.name),
};
/** The list with one more, unless somebody only typed spaces. */
function withNew(plans: readonly Plan[], words: string): readonly Plan[] {
  const name = words.trim();
  const id = 1 + Math.max(0, ...plans.map((plan) => plan.id));
  return name === "" ? plans : [{ id, name }, ...plans];
}
function toTop(plans: readonly Plan[], id: number): readonly Plan[] {
  const isIt = (plan: Plan): boolean => plan.id === id;
  return [...plans.filter(isIt), ...plans.filter((plan) => !isIt(plan))];
}

/** The same button opens a menu and closes it. */
const turn = (set: Setter<State>, menu: State["open"]) => (): void =>
  set(({ open }) => ({ open: open === menu ? null : menu }));

const PlanRow = ({ id, name }: Plan, set: Setter<State>): Fill<typeof Drawing, "Plan"> => ({
  Name: name,
  More: turn(set, id),
});
const WayRow = (way: Way, set: Setter<State>): Fill<typeof Drawing, "Way"> => ({
  Says: way,
  onPress: () => set(({ plans }) => ({ way, plans: [...plans].sort(INTO[way]), open: null })),
});

/** The page with so many plans. A menu can be open from the beginning. */
export const plansWith = (count: number, isOpen = false): Screen<State> => ({
  start: () => ({
    ...{ plans: plansOf(count), way: "Newest first", topic: "" },
    open: isOpen ? "Order" : null,
  }),
  show: ({ plans, open, topic }, set) => {
    const onClose = (): void => set(() => ({ open: null }));
    const create = (): void =>
      set((now) => ({ plans: withNew(now.plans, now.topic), topic: "", open: null }));
    return fill(Drawing, "Plans", {
      Sort: turn(set, "Order"),
      Plan: each(plans, PlanRow, set),
      Add: turn(set, "New plan"),
      Order: open === "Order" ? { Way: each(WAYS, WayRow, set), onClose } : null,
      "Plan menu":
        typeof open === "number"
          ? {
              "To the top": () => set((now) => ({ plans: toTop(now.plans, open), open: null })),
              Share: null,
              Help: "#help",
              "Its name": {
                value: plans.find(({ id }) => id === open)?.name ?? "",
                onType: (name) =>
                  set((now) => ({
                    plans: now.plans.map((plan) => (plan.id === open ? { ...plan, name } : plan)),
                  })),
              },
              Remove: () =>
                set((now) => ({ plans: now.plans.filter(({ id }) => id !== open), open: null })),
              onClose,
            }
          : null,
      "New plan":
        open === "New plan"
          ? {
              Topic: {
                value: topic,
                onType: (words) => set(() => ({ topic: words })),
                onEnter: create,
              },
              Create: create,
              onClose,
            }
          : null,
    });
  },
});
