// "Toy box": a dog of sticks and balls that turns, with its shadow on the floor, and a caterpillar that crawls over one toy and below
// the next one while the page scrolls. In the address: `?plain` leaves the page to the browser, `?still` lets nothing move,
// and `?light=dark` or `?light=light` is only one side of the look, whatever the device says.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { inDark, inLight } from "@fitzzero/quickdraw-ui/skin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import { crawler, seen } from "./crawler";
import { dog } from "./dog";
import ToyBox from "./drawing";
import { look } from "./look";

/** For the browser tests. */
export interface Hatch {
  readonly playing: Playing;
  /** Where the caterpillar is. */
  readonly crawler: () => typeof seen;
}
interface State {
  readonly taken: ReadonlySet<number>;
}
const TOYS = [
  ...([
    ["Dog", 9, 14],
    ["Windmill", 8, 1],
    ["Boat", 7, 2],
  ] as const),
  ...([
    ["Crane", 12, 5],
    ["Snail", 3, 9],
    ["Rocket", 6, 4],
  ] as const),
  ...([
    ["Ladder", 9, 0],
    ["Giraffe", 11, 16],
    ["Train", 10, 12],
  ] as const),
];
/** So often the two of them move. */
const EVERY = 33;
const asked = new URLSearchParams(location.search);
const [walker, below, above] = [dog(), crawler(true), crawler(false)];

const toyBox: Screen<State> = {
  start: () => ({ taken: new Set() }),
  show: ({ taken }, set) =>
    fill(
      ToyBox,
      "Toy box",
      {
        Taken: `${taken.size} taken`,
        Dog: walker,
        Toy: each(
          TOYS.map((toy, id) => ({ toy, id })),
          ({ id, toy: [name, sticks, balls] }) => ({
            Name: name,
            Parts: `${sticks} sticks, ${balls} ${balls === 1 ? "ball" : "balls"}`,
            Take: {
              says: taken.has(id) ? "Taken" : "Take one",
              isOn: taken.has(id),
              onPress: () =>
                set((state) => {
                  const next = new Set(state.taken);
                  return { taken: next.delete(id) ? next : next.add(id) };
                }),
            },
          }),
        ),
        // It crawls over some of the toys, and every press goes through it.
        Crawler: above,
      },
      { behind: below },
    ),
};

const root = document.getElementById("app");
if (root) {
  const light = asked.get("light");
  const playing = play(root, toyBox, {
    skin: light === null ? look : light === "dark" ? inDark(look) : inLight(look),
    isPlain: asked.has("plain"),
    checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
  });
  const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!isCalm && !asked.has("still")) {
    setInterval(() => playing.redraw(), EVERY);
  }
  const hatch: Hatch = { playing, crawler: () => seen };
  Object.assign(window, { hatch });
}
