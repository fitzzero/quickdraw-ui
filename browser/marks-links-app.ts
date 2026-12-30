// The app for marks-links.spec.ts and marks-ahead.spec.ts: a talk with links in its words, and a page that they lead to. How it goes
// there and back is what docs/pages.md says.
import {
  bold,
  code,
  column,
  drawing,
  each,
  field,
  type Fill,
  fill,
  type Filled,
  link,
  screen,
  text,
  title,
  type Words,
  words,
} from "@fitzzero/quickdraw-ui/draw";
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { marked } from "@fitzzero/quickdraw-ui/marks";
import { bones, inLight, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { play, type Playing, type ShowOptions } from "@fitzzero/quickdraw-ui/web";
import { watch } from "@fitzzero/quickdraw-ui/checks";

const Drawing = drawing({
  Talk: screen({
    Heading: title,
    Note: text,
    Card: text.to("Plan"),
    Lines: column.rest.scrolls({ Line: column.many({ Says: text }) }),
    Draft: field("Write a message"),
  }),
  Plan: screen({ Name: title("The plan"), Home: link("Home") }),
});

type Says = string | Words;
export interface State {
  readonly heading: Says;
  readonly note: Says;
  readonly card: Says;
  readonly lines: readonly { readonly id: number; readonly says: Says }[];
  /** Somebody can press each line as a whole. */
  readonly canPress: boolean;
}
export interface How {
  readonly look?: "bones" | "still" | "lively" | "bare";
  readonly isPlain?: boolean;
}
/** What the window has of it. */
export interface App {
  /** What a build does, long before any code comes. */
  readonly write: () => void;
  readonly play: (how: How) => void;
  readonly set: (change: Partial<State>) => void;
  readonly state: () => State;
  /** What an app writes such words with. */
  readonly make: {
    readonly words: typeof words;
    readonly bold: typeof bold;
    readonly code: typeof code;
    readonly link: typeof link;
    readonly marked: typeof marked;
  };
  /** A function for a link, or for all else that one can press. */
  readonly tell: (what: string) => () => void;
  /** What somebody has pressed, and the addresses that the app goes to by itself. */
  readonly heard: string[];
  /** What `watch` says. */
  readonly said: string[];
}

const heard: string[] = [];
const tell = (what: string) => (): void => void heard.push(what);
let state: State = {
  heading: words("All about ", link("the picnic", "/plans/7")),
  note: "Nothing new",
  card: "The plan",
  lines: [
    { id: 1, says: "Who brings the lamps?" },
    { id: 2, says: words("See ", link("the plan", "/plans/8"), " first, and then ", bold("ask")) },
    { id: 3, says: words("Ada has ", link("asked", tell("asked")), " already") },
  ],
  canPress: false,
};
const LineRow = (
  { id, says }: State["lines"][number],
  canPress: boolean,
): Fill<typeof Drawing, "Line"> =>
  canPress ? { Says: says, onPress: tell(`line ${id}`) } : { Says: says };
const pageAt = (path: string): Filled => {
  const { heading, note, card, lines, canPress } = state;
  return path.startsWith("/plans/")
    ? fill(Drawing, "Plan", { Home: "/" })
    : fill(Drawing, "Talk", {
        ...{ Heading: heading, Note: note, Card: { says: card, onPress: tell("card") } },
        Line: each(lines, LineRow, canPress),
        Draft: { value: "", onType: () => undefined },
      });
};

const start = asLook(withoutNames(inLight(bones)));
const lookWith = (marks: Parameters<typeof dress>[1]["marks"]): Skin =>
  dress(Drawing, { ...start, ...(marks && { marks }) });
const LOOKS: Readonly<Record<NonNullable<How["look"]>, Skin>> = {
  bones,
  still: lookWith({ link: { ink: 0x2155c4ff } }),
  lively: lookWith({ link: { ink: 0x2155c4ff, hover: { ink: 0xc42121ff, fill: 0xc4212126 } } }),
  bare: lookWith({ link: { ink: 0x2155c4ff, under: false } }),
};

const root = document.getElementById("app") as HTMLElement;
let page: Playing | undefined;
const show = (at: ShowOptions["at"]): void => page?.show(pageAt(location.pathname), { at });
function go(address: string): void {
  heard.push(`go ${new URL(address).pathname}`);
  history.replaceState(page?.place(), "");
  history.pushState(null, "", address);
  show("start");
}
addEventListener("popstate", (event) => show((event.state as ShowOptions["at"]) ?? "start"));
root.addEventListener("click", (event) => {
  const { target, button, ctrlKey, metaKey, shiftKey, altKey } = event;
  const to = target instanceof Element ? target.closest("a") : null;
  const isPlain = button === 0 && !(ctrlKey || metaKey || shiftKey || altKey);
  if (to?.href && isPlain && !to.hasAttribute("download") && to.origin === location.origin) {
    event.preventDefault();
    go(to.href);
  }
});

const app: App = {
  write: () => {
    const { head, body } = write(pageAt(location.pathname), bones);
    document.head.insertAdjacentHTML("beforeend", head);
    root.className = "qd";
    root.innerHTML = body;
  },
  play: ({ look = "bones", isPlain = false }) => {
    page = play(root, pageAt(location.pathname), {
      ...{ skin: LOOKS[look], isPlain, checks: watch((what) => app.said.push(what)) },
    });
  },
  set: (change) => {
    state = { ...state, ...change };
    page?.show(pageAt(location.pathname));
  },
  state: () => state,
  make: { words, bold, code, link, marked },
  ...{ tell, heard, said: [] },
};
Object.assign(window, { app });
