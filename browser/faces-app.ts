// The app for faces.spec.ts and faces-picture.spec.ts: a page with pictures of every kind, which a test gives it. It runs
// in a window of its own, and says there what a test can do with it.
import {
  button,
  column,
  drawing,
  each,
  type Fill,
  fill,
  type Filled,
  type Picture,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { watch } from "@fitzzero/quickdraw-ui/checks";
import { dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { play } from "@fitzzero/quickdraw-ui/web";

export interface Person {
  readonly id: number;
  readonly name: string;
  readonly face: Picture | undefined;
}
/** What the pages show. A picture that isn't in there is one that code says nothing about. */
export interface State {
  readonly page: "Home" | "Many" | "Wall" | "Open" | "Guests" | "Other";
  readonly pictures: Readonly<Record<string, Picture>>;
  readonly people: readonly Person[];
}
/** What the window has of it. */
export interface App {
  readonly set: (more: Partial<State>) => void;
  readonly setPlain: (isPlain: boolean) => void;
  readonly wear: (look: Look) => void;
  readonly close: () => void;
  /** What was said to somebody who develops this app. */
  readonly said: string[];
  /** What somebody has pressed. */
  readonly pressed: string[];
}
/** `lines` has names and crosses, `round` is dressed, and `other` as well, with other corners and colors. */
export type Look = "lines" | "round" | "other";

const Shop = drawing({
  Home: screen({
    Head: row.high(64)({
      Logo: picture.wide(32).high(32),
      Title: title("Everybody").rest,
      Me: picture.wide(36).high(36).to("Home"),
    }),
    Shelf: row.high(140)({
      Wide: picture.wide(150).high(101),
      Tall: picture.wide(61).high(120),
      Whole: picture.wide(100).high(100),
    }),
    People: column.rest.scrolls({
      Person: row.many.high(56)({
        Face: picture.wide(40).high(40),
        Name: text("Ada").example.rest,
        Go: button("Go"),
      }),
    }),
  }),
  // A hundred of them at once.
  Many: screen({
    Line: row.many.high(36)({ Face: picture.many.wide(30).high(30) }),
  }),
  // Large ones, and nothing else.
  Wall: screen({
    Beam: row.many.high(180)({ Photo: picture.many.wide(176).high(180) }),
  }),
  // Here, no drawing says how large they are. And one of them is too large.
  Open: screen({
    Pair: row.high(80)({ One: picture.rest, Two: picture.rest }),
    Banner: picture.high(120),
    Large: picture.wide(300).high(90),
    Rest: picture.rest,
  }),
  // Each is as high as its row, and only the browser says how high that is.
  Guests: screen({
    All: column.rest.scrolls({
      Guest: row.many.high(56)({ Photo: picture.wide(40), Who: text.rest }),
    }),
  }),
  Other: screen({ Title: title("Elsewhere"), Logo: picture.wide(32).high(32) }),
});

const paper = {
  ...{ shade: 0x20242c80, shadow: 0x20242cff, ink: 0x20242cff, hint: 0x5c6470ff },
  ...{ ring: 0x2155c4ff, mark: 0x2155c440, names: 0x5c6470ff, depths: [0] },
};
const words = { font: "sans-serif", size: 15, weight: 400, line: 20 };
const shadow = { far: 2, soft: 6, strong: 0.2 };
const LOOKS: Readonly<Record<Look, Skin>> = {
  lines: bones,
  round: dress(Shop, {
    ...{ name: "Round", paper, words, behind: { fill: 0xf4f1eaff } },
    kinds: {
      ...{ screen: { pad: 12, gap: 10 }, row: { gap: 12 }, column: { gap: 6 } },
      picture: {
        ...{ round: 14, line: 2, fill: 0x2f6f6aff, edge: 0xffffffff, ink: 0xffffffff, shadow },
        hover: { edge: 0xe0572aff, glow: { far: 2, soft: 8, strong: 0.6 } },
      },
      button: { pad: [6, 10], line: 1, edge: 0x20242cff, round: 6 },
    },
    many: { pad: [8, 4] },
    boxes: {
      "Home.People.Person.Face": { round: 20 },
      // It begins at half a pixel, and there Firefox draws a line of its own thickness.
      "Home.Shelf.Wide": { line: 0 },
      "Many.Line.Face": { round: 15, line: 0 },
      "Wall.Beam": { pad: 0, gap: 6 },
    },
  }),
  other: dress(Shop, {
    ...{ name: "Other", paper, words, behind: { fill: 0xdfe8f0ff } },
    kinds: {
      ...{ screen: { pad: 20, gap: 14 }, row: { gap: 18 }, column: { gap: 6 } },
      picture: { round: 4, fill: 0x7a3b69ff, ink: 0xffffffff },
    },
  }),
};

const nothing = (): void => undefined;
const pressed: string[] = [];
const PersonRow = ({ name, face }: Person): Fill<typeof Shop, "Person"> => ({
  ...{ Name: name, Go: nothing, onPress: () => pressed.push(name) },
  ...(face && { Face: face }),
});
const FaceRow = ({ face }: Person): Fill<typeof Shop, "Line.Face"> => face ?? {};
const GuestRow = ({ name, face }: Person): Fill<typeof Shop, "Guest"> => ({
  ...{ Who: name, ...(face && { Photo: face }) },
});
interface Line {
  readonly id: number;
  readonly people: readonly Person[];
}
/** So many in each line. */
const linesOf = (people: readonly Person[], many: number): readonly Line[] =>
  Array.from({ length: Math.ceil(people.length / many) }, (_, id) => ({
    ...{ id, people: people.slice(id * many, id * many + many) },
  }));
const LineRow = (all: Line): Fill<typeof Shop, "Line"> => ({ Face: each(all.people, FaceRow) });
const BeamRow = (all: Line): Fill<typeof Shop, "Beam"> => ({ Photo: each(all.people, FaceRow) });

function pageOf({ page, pictures, people }: State): Filled {
  switch (page) {
    case "Home": {
      const { Me, ...others } = pictures;
      return fill(Shop, page, {
        ...others,
        Me: Me ? { ...Me, onPress: () => pressed.push("Me") } : nothing,
        Person: each(people, PersonRow),
      });
    }
    case "Many":
      return fill(Shop, page, { Line: each(linesOf(people, 10), LineRow) });
    case "Wall":
      return fill(Shop, page, { Beam: each(linesOf(people, 2), BeamRow) });
    case "Guests":
      return fill(Shop, page, { Guest: each(people, GuestRow) });
    case "Open":
      return fill(Shop, page, pictures);
    case "Other":
      return fill(Shop, page, pictures);
  }
}

const asked = new URLSearchParams(location.search);
const root = document.getElementById("app") as HTMLElement;
const said: string[] = [];
let state: State = {
  page: "Home",
  pictures: {},
  people: [],
  ...JSON.parse(asked.get("state") ?? "{}"),
};
const skin = LOOKS[(asked.get("look") ?? "round") as Look];
if (asked.has("written")) {
  // A build wrote the page, and all of it has come before this code did.
  const { head, body } = write(pageOf(state), skin);
  document.head.insertAdjacentHTML("beforeend", head);
  root.className = "qd";
  root.innerHTML = body;
  const images = [...root.querySelectorAll("img")];
  while (images.some(({ complete }) => !complete)) {
    await new Promise((then) => {
      setTimeout(then, 20);
    });
  }
}
const playing = play(root, pageOf(state), {
  skin,
  isPlain: asked.has("plain"),
  checks: asked.has("shipped") ? undefined : watch((what) => said.push(what)),
});
const app: App = {
  ...{ said, pressed },
  set: (more) => {
    state = { ...state, ...more };
    playing.show(pageOf(state));
  },
  setPlain: (isPlain) => playing.setPlain(isPlain),
  wear: (look) => playing.wear(LOOKS[look]),
  close: () => playing.close(),
};
Object.assign(window, app);
document.body.dataset["isOpen"] = "";
