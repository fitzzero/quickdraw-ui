// The app for scene.spec.ts, scene-picture.spec.ts and flights.spec.ts: a scene behind a page, the same one closer up, a chart
// that one flies to, and a scene in a box of its own.
import { chart, type Lane } from "@fitzzero/quickdraw-ui/chart";
import {
  box,
  button,
  column,
  drawing,
  each,
  fill,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { type Plot, scene, type SceneStand, type Tower } from "@fitzzero/quickdraw-ui/scene";
import { bones, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import night from "../garden/night";

const Page = drawing({
  Home: screen({
    Head: row.high(44)({ Name: title("Harbour").rest, More: button("More") }),
    Body: row.rest({
      Stage: column.rest({
        Words: row({ Thing: button.many.placed, Plot: text.many.placed }),
        Air: box.rest,
      }),
      Side: column.wide(200)({ What: row.many({ Says: text.rest }) }),
    }),
  }),
  Wall: screen({
    "Wall head": row.high(44)({ "Wall name": title("On the wall").rest }),
    "Wall stage": column.rest({
      "Wall words": row({ "Wall thing": button.many.placed, "Wall plot": text.many.placed }),
      "Wall air": box.rest,
    }),
  }),
  Box: screen.scrolls({
    "Box head": row.high(44)({ "Box name": title("In a box").rest, Next: button("Next") }),
    Map: picture.high(420),
    "Box words": row.high(24)({ "Box thing": button.many.placed, "Box plot": text.many.placed }),
    Below: text("Something else").high(600),
  }),
  Power: screen({
    "Power head": row.high(44)({ "Power name": title("Power").rest, Back: button("Back") }),
    "Power stage": column.rest({
      "Power words": row({ Lane: button.many.placed, Mark: text.many.placed }),
      "Power air": box.rest,
    }),
  }),
});
export interface State {
  readonly page: "Home" | "Wall" | "Box" | "Power";
  readonly plots: readonly Plot[];
  readonly things: readonly Tower[];
  readonly chosen: string | undefined;
  readonly stand: SceneStand | undefined;
  readonly hasNames: boolean;
}
export interface App {
  readonly playing: Playing;
  readonly set: Setter<State>;
  readonly now: () => State;
  /** Goes to another page or another place, as an app does it. */
  readonly go: (to: Partial<State>, at?: unknown) => void;
  /** What somebody has pressed, and what they are at. */
  readonly pressed: string[];
  readonly pointed: (string | undefined)[];
}
const plots: readonly Plot[] = [
  { id: "pier", name: "Pier", size: 40 },
  { id: "hall", name: "Hall", size: 14 },
  { id: "gate", name: "Gate", size: 6 },
];
const KINDS = ["words", "photos", "calls", "rest"] as const;
const towerOf = (id: string, on: string, kind: number, high: number, floor: number): Tower => ({
  ...{ id, name: id, on, high, floor, says: `${id}, ${high} kilowatts` },
  kind: KINDS[kind] ?? "rest",
});
export const things: readonly Tower[] = [
  towerOf("Crane 4", "pier", 0, 5.4, 3.4),
  towerOf("Ferry", "pier", 1, 3.1, 4.2),
  towerOf("Night boat", "pier", 1, 0.9, 6.1),
  towerOf("Crane 1", "pier", 0, 0.05, 2.3),
  towerOf("Pumps", "pier", 3, 1.2, 2),
  towerOf("Fish market", "hall", 2, 1.4, 1.6),
  towerOf("Lights", "hall", 3, 0.4, 1.5),
  towerOf("The gate", "gate", 3, 0.8, 1.1),
];
const lanes: readonly Lane[] = ["Cranes", "Boats", "Rest"].map((name, n) => ({
  ...{ id: name, name, kind: KINDS[n] ?? "rest" },
  of: Array.from({ length: 145 }, (_, k) => 2 + n + 2 * Math.sin(k / (9 + n * 3)) ** 2),
}));

let state: State = {
  ...{ page: "Home", plots, things, chosen: undefined, stand: undefined, hasNames: true },
};
let set: App["set"] = () => undefined;
const [pressed, pointed]: [string[], (string | undefined)[]] = [[], []];
const root = document.getElementById("app") as HTMLElement;
const looks: Record<string, Skin> = { bones: withoutNames(bones), night };
const home = {
  start: () => state,
  show: (now: State, change: Setter<State>) => {
    [state, set] = [now, change];
    if (now.page === "Power") {
      const history = chart({
        ...{ says: "Power of a day", most: 16, unit: "kW", from: 0, step: 600, lanes },
        within: "Power stage",
      });
      return fill(
        Page,
        "Power",
        { Back: () => pressed.push("Back"), Lane: history.names, Mark: history.marks },
        { behind: history },
      );
    }
    const words = {
      Home: { thing: "Thing", plot: "Plot" },
      Wall: { thing: "Wall thing", plot: "Wall plot" },
      Box: { thing: "Box thing", plot: "Box plot" },
    }[now.page];
    const city = scene({
      // Its small things are high enough to be seen, and to be told apart by their colors.
      ...{ says: "Floor is weight, height is power", most: 8, grows: "root", canTurn: true },
      ...{ plots: now.plots, things: now.things, chosen: now.chosen, stand: now.stand },
      within: { Home: "Stage", Wall: "Wall stage", Box: undefined }[now.page],
      words,
      onPoint: (id) => pointed.push(id === undefined ? undefined : String(id)),
      onPress: (id) => pressed.push(String(id)),
    });
    const [names, signs] = now.hasNames
      ? [city.names, city.marks]
      : [
          { ...city.names, items: [] },
          { ...city.marks, items: [] },
        ];
    if (now.page === "Wall") {
      return fill(Page, "Wall", { "Wall thing": names, "Wall plot": signs }, { behind: city });
    }
    if (now.page === "Box") {
      const next = (): unknown => pressed.push("Next");
      return fill(Page, "Box", { Map: city, "Box thing": names, "Box plot": signs, Next: next });
    }
    return fill(
      Page,
      "Home",
      {
        ...{ More: () => pressed.push("More"), Thing: names, Plot: signs },
        What: each(now.things, ({ name }) => ({ Says: name })),
      },
      { behind: city },
    );
  },
};
const playing = play(root, home, {
  skin: looks[root.dataset["look"] ?? "night"] ?? bones,
  isPlain: root.dataset["plain"] !== undefined,
});
const app: App = {
  ...{ playing, pressed, pointed, now: () => state, set: (change) => set(change) },
  go: (to, at = "start") => {
    // An app keeps where somebody is, and by that the page shows all that has come in until now.
    playing.place();
    state = { ...state, ...to };
    playing.show(home, { at: at as "start" });
  },
};
Object.assign(window, { app, wear: (look: string) => playing.wear(looks[look] ?? bones) });
