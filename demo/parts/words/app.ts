import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

const KINDS = ["Boats", "Sails", "Wood"] as const;
type Kind = (typeof KINDS)[number];
interface Boat {
  readonly id: string;
  readonly name: string;
  readonly tags: readonly Kind[];
}
const BOATS: readonly Boat[] = [
  { id: "nordlys", name: "Nordlys", tags: ["Boats", "Sails", "Wood"] },
  { id: "tern", name: "Tern", tags: ["Boats", "Sails"] },
  { id: "dory", name: "Dory", tags: ["Wood"] },
];

interface Shared {
  readonly chosen: readonly Kind[];
  readonly toggle: (kind: Kind) => void;
}
interface State {
  readonly chosen: readonly Kind[];
}

const TagItem = (tag: Kind): string => tag;
const BoatRow = ({ name, tags }: Boat): Fill<typeof Drawing, "Boats.List.Boat"> => ({
  Name: name,
  Tag: { ...each(tags, TagItem), says: "Tags" },
});
const KindRow = (
  kind: Kind,
  { chosen, toggle }: Shared,
): Fill<typeof Drawing, "Boats.Filters.Kind"> => ({
  says: kind,
  on: chosen.includes(kind),
  onPress: () => toggle(kind),
});
const PickedRow = (
  kind: Kind,
  set: Setter<State>,
): Fill<typeof Drawing, "Boats.Chosen.Picked"> => ({
  says: `${kind} ✕`,
  called: `Take away ${kind} ✕`,
  onPress: () => set(({ chosen }) => ({ chosen: chosen.filter((one) => one !== kind) })),
});

function wordsOf({ chosen }: State, set: Setter<State>): Fill<typeof Drawing, "Boats"> {
  const toggle = (kind: Kind): void =>
    set((now) => ({
      chosen: now.chosen.includes(kind)
        ? now.chosen.filter((one) => one !== kind)
        : [...now.chosen, kind],
    }));
  const shown = BOATS.filter(({ tags }) => chosen.every((kind) => tags.includes(kind)));
  return {
    is: chosen.length > 0 ? "chosen" : null,
    All: { on: chosen.length === 0, onPress: () => set(() => ({ chosen: [] })) },
    Kind: { ...each(KINDS, KindRow, { chosen, toggle }), says: "Kinds" },
    Picked: { ...each(chosen, PickedRow, set), says: "Chosen" },
    Boat: { ...each(shown, BoatRow), says: "Boats" },
  };
}

export const app: Screen<State> = {
  start: () => ({ chosen: ["Boats"] }),
  show: (now, set) => fill(Drawing, "Boats", wordsOf(now, set)),
};
