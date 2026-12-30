// The app for marks*.spec.ts: texts in which some words stand out, in every kind of box that can have them.
import {
  bold,
  button,
  code,
  column,
  drawing,
  each,
  type Fill,
  fill,
  type Filled,
  link,
  row,
  screen,
  text,
  title,
  type Words,
  words,
} from "@fitzzero/quickdraw-ui/draw";
import { bones, inDark, inLight, larger, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import { watch } from "@fitzzero/quickdraw-ui/checks";
import { marked } from "@fitzzero/quickdraw-ui/marks";
import { numbers } from "../demo/same/random";
import { cut } from "#marks/fixture";
import { looksOf } from "./marks-looks";

const [Intro, List] = [text, column.rest.scrolls({ Message: column.many({ Says: text }) })];
const ABOVE = {
  Middle: text.at("top middle").wide(260),
  Halves: row({ Left: text.rest, Right: text.rest }),
  Bar: row({ Name: text.rest, Hash: text, Open: button("Open") }),
  Press: text.to("Page"),
};
const Drawing = drawing({ Page: screen({ Heading: title, Intro, ...ABOVE, List }) });
/** Somebody has drawn it otherwise meanwhile. */
const Redrawn = drawing({
  Page: screen({ Heading: title, New: text("This is new"), ...ABOVE, Intro, List }),
});

export type Says = string | Words;
export interface State {
  readonly heading: Says;
  readonly intro: Says;
  readonly messages: readonly { readonly id: number; readonly says: Says }[];
  /** Nothing stands out anywhere. */
  readonly isBare: boolean;
  readonly presses: number;
}
const LONG = "https://harbour-picnic.example/plans/2027/spring?draft=2&view=map";
const start: State = {
  heading: words("Plan 7 is ", bold("ready"), " for ", code("dev")),
  intro: words(
    ...["Run ", code("bun dev"), " first. ", bold("Then tell everybody"), ", or nobody comes."],
  ),
  messages: [
    code("bun test"),
    words("The address is ", bold(LONG), ", and nobody types that."),
    words("Whoever wants all of it runs ", code("bun run check --bail=1 && bun run size")),
    words("صباح الخير، ", bold("سأحضر القهوة"), "، ثم ", code("bun dev"), " أخيرا."),
    // Not bold: where a font has no such letters, a browser makes them up, and each time a bit otherwise.
    words("雨がやんだら、", code("屋根の上"), "の「猫」が戻る。"),
    words("Two\nlines, ", bold("and\n\none"), " more."),
    bold(words("All of it, and ", code("this"), " as well")),
    "Nothing stands out here, as in most messages that somebody writes.",
    words(
      ...["You find it in ", link("the plan for all of the spring and the summer", "/plans/7")],
      ...[", or ", link(words("just run ", code("bun test"), bold(" twice")), "/plans/8"), "."],
    ),
    words("صباح الخير، ", link(words("سأحضر ", bold("القهوة"), " bun 7"), "/plans/9"), " أخيرا."),
  ].map((says, id) => ({ id: id + 1, says })),
  ...{ isBare: false, presses: 0 },
};

/** What the window has of it. */
export interface App {
  /** What a build does, long before any code comes. */
  readonly write: () => void;
  readonly play: (how?: How) => void;
  readonly set: (change: Partial<State>) => void;
  readonly state: () => State;
  readonly setPlain: (isPlain: boolean) => void;
  readonly wear: (look: string, by?: number) => void;
  readonly redraw: () => void;
  /** What an app writes such words with. `cut` lets others stand out for each seed. */
  readonly make: {
    readonly words: typeof words;
    readonly bold: typeof bold;
    readonly code: typeof code;
    readonly link: typeof link;
    readonly marked: typeof marked;
    readonly cut: (says: string, seed: number) => Words;
  };
  /** The HTML of the page as it is now, made anew. */
  readonly html: () => string;
  /** How many pixels of letters the graphics card has got since somebody asked. */
  readonly drawnAnew: () => number;
  /** Who has drawn the page since it's there, and what `watch` says. */
  readonly drawn: string[];
  readonly said: string[];
}
interface How {
  readonly look?: string;
  /** For letters so many times as large. */
  readonly by?: number;
  readonly isPlain?: boolean;
}

const MessageRow = ({ says }: State["messages"][number]): Fill<typeof Drawing, "Message"> => ({
  Says: says,
});
let [state, drawn] = [start, Drawing];
/** Whatever stands out alone, at the beginning or at the end of a box. */
const FIXED = {
  Middle: words(
    ...["In the middle, ", bold("both lines"), " have ", code("their middle"), " "],
    link("there", "/middle"),
  ),
  ...{ Left: words("Half of ", bold("the room")), Right: words(code("half"), " of it as well") },
  ...{ Name: words("Beside ", bold("a button")), Hash: code("4faeec6") },
};
const BARE = { Middle: "In the middle", Left: "Half", Right: "Half", Name: "Beside", Hash: "4" };
const pageNow = (): Filled =>
  fill(drawn, "Page", {
    ...{ Heading: state.heading, Intro: state.intro, Open: () => undefined },
    ...(state.isBare ? BARE : FIXED),
    Press: {
      says: state.isBare ? "Press it" : words("Press ", bold("this one")),
      onPress: () => app.set({ presses: state.presses + 1 }),
    },
    Message: each(state.messages, MessageRow),
  });
const LOOKS: Readonly<Record<string, Skin>> = {
  ...{ day: inLight(bones), night: inDark(bones) },
  ...looksOf(Drawing),
};
const skinOf = (look: string, by = 1): Skin => larger(LOOKS[look] ?? bones, by);

const { prototype } = WebGL2RenderingContext;
const { texSubImage2D } = prototype;
let pixels = 0;
prototype.texSubImage2D = function take(this: WebGL2RenderingContext, ...all: unknown[]): void {
  const [, , , , wide, high, , type] = all as readonly number[];
  // The table of places has other numbers in it.
  if (type === WebGL2RenderingContext.UNSIGNED_BYTE) {
    pixels += (wide ?? 0) * (high ?? 0);
  }
  Reflect.apply(texSubImage2D, this, all);
} as typeof prototype.texSubImage2D;

const root = document.getElementById("app") as HTMLElement;
let playing: Playing | undefined;
const app: App = {
  write: () => {
    const { head, body } = write(pageNow(), bones);
    document.head.insertAdjacentHTML("beforeend", head);
    root.className = "qd";
    root.innerHTML = body;
  },
  play: ({ look = "bones", by, isPlain = false } = {}) => {
    playing = play(root, pageNow(), {
      ...{ skin: skinOf(look, by), isPlain, checks: watch((what) => app.said.push(what)) },
      onDrawn: (isDrawn) => app.drawn.push(isDrawn ? "engine" : "browser"),
    });
  },
  set: (change) => {
    state = { ...state, ...change };
    playing?.show(pageNow());
  },
  state: () => state,
  setPlain: (isPlain) => playing?.setPlain(isPlain),
  wear: (look, by) => playing?.wear(skinOf(look, by)),
  redraw: () => {
    drawn = drawn === Drawing ? Redrawn : Drawing;
    playing?.show(pageNow());
  },
  make: { words, bold, code, link, marked, cut: (says, seed) => cut(says, numbers(seed)) },
  html: () => write(pageNow(), bones).body,
  drawnAnew: () => {
    const all = pixels;
    pixels = 0;
    return all;
  },
  ...{ drawn: [], said: [] },
};
Object.assign(window, { app });
