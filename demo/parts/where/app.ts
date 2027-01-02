import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Place {
  readonly id: string;
  readonly name: string;
  readonly parent: string | null;
  readonly about: string;
}
const PLACES: readonly Place[] = [
  { id: "harbour", name: "Harbour", parent: null, about: "Two piers and ten boats." },
  { id: "north", name: "North pier", parent: "harbour", about: "Six berths by the sea wall." },
  { id: "south", name: "South pier", parent: "harbour", about: "Four berths by the fuel dock." },
  { id: "nordlys", name: "Nordlys", parent: "north", about: "Wooden sloop at berth 4." },
  { id: "cabin", name: "Cabin", parent: "nordlys", about: "Four bunks and a map table." },
  { id: "sails", name: "Sails", parent: "nordlys", about: "Two white sails, folded dry." },
];

interface Crumb {
  readonly place: Place;
  readonly ways: readonly Place[];
  readonly inside: readonly Place[];
}
function waysTo(place: Place): readonly Place[] {
  const above = PLACES.find(({ id }) => id === place.parent);
  return above ? [...waysTo(above), above] : [];
}
const CRUMBS: readonly Crumb[] = PLACES.map((place) => ({
  place,
  ways: waysTo(place),
  inside: PLACES.filter(({ parent }) => parent === place.id),
}));
const START = CRUMBS.find(({ place }) => place.id === "nordlys") as Crumb;

interface State {
  readonly at: Crumb;
}

const WayRow = ({ id, name }: Place): Fill<typeof Drawing, "Deck.Nav.Way"> => ({
  Crumb: { to: `#${id}`, says: name },
});
const PlaceRow = ({ id, name }: Place): Fill<typeof Drawing, "Deck.Inside.Place"> => ({
  to: `#${id}`,
  says: name,
});
const whereOf = ({ at: { place, ways, inside } }: State): Fill<typeof Drawing, "Deck"> => ({
  is: inside.length > 0 ? "more" : null,
  Way: { ...each(ways, WayRow), says: "Where you are" },
  Here: place.name,
  Heading: place.name,
  About: place.about,
  Place: { ...each(inside, PlaceRow), says: "Inside" },
});

export const app: Screen<State> = {
  start: () => ({ at: START }),
  follow: (set) => {
    const tell = (): void => {
      const at = CRUMBS.find(({ place }) => location.hash === `#${place.id}`) ?? START;
      set(() => ({ at }));
    };
    tell();
    addEventListener("hashchange", tell);
    return () => removeEventListener("hashchange", tell);
  },
  show: (now) => fill(Drawing, "Deck", whereOf(now)),
};
