import { type Fill, fill, type Link } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

const PLACES = ["Pier", "Log", "Map"] as const;
type Place = (typeof PLACES)[number];
const WORDS: Readonly<Record<Place, string>> = {
  Pier: "Ten boats are tied up tonight.",
  Log: "North gate opened at eight.",
  Map: "Two free berths by the sea wall.",
};
interface State {
  readonly at: Place;
}

const linkTo = (place: Place, at: Place): Link => ({ to: `#${place}`, on: place === at });
const barOf = ({ at }: State): Fill<typeof Drawing, "Harbour"> => ({
  Heading: at,
  Words: WORDS[at],
  Pier: linkTo("Pier", at),
  Log: linkTo("Log", at),
  Map: linkTo("Map", at),
});

export const app: Screen<State> = {
  start: () => ({ at: "Pier" }),
  follow: (set) => {
    const tell = (): void => {
      const at = PLACES.find((place) => location.hash === `#${place}`) ?? "Pier";
      set(() => ({ at }));
    };
    tell();
    addEventListener("hashchange", tell);
    return () => removeEventListener("hashchange", tell);
  },
  show: (now) => fill(Drawing, "Harbour", barOf(now)),
};
