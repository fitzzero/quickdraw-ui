// The app for aloud.spec.ts: a chat with notes on top of it. What somebody sends only goes to a server, and a test brings it
// back from there.
import {
  button,
  column,
  drawing,
  each,
  field,
  fill,
  type Filled,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { marked } from "@fitzzero/quickdraw-ui/marks";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";

const Harbour = drawing({
  Chat: screen({
    Heading: title("Harbour"),
    Lines: column.rest.scrollsFromTheEnd({ Line: column.many({ Name: text, Says: text }) }),
    Write: row({ Draft: field("Write a message").rest, Send: button("Send") }),
    Toast: row.over("Chat").at("top")({ Happened: text, Undo: button("Undo"), Close: button("✕") }),
    Lost: text("Reconnecting…").over("Chat").at("top right").onlyIn("offline"),
  }),
  // Of so many rows that are equally high, only those are on the page that one sees.
  Log: screen({
    "All ships": title("All ships"),
    Ships: column.rest.scrollsFromTheEnd({ Ship: row.many.high(40)({ Says: text }) }),
  }),
  Tides: screen({
    Times: title("Tides"),
    Low: text("13:20"),
    Told: text.over("Tides").at("top"),
    Away: text("Reconnecting…").over("Tides").at("top right").onlyIn("offline"),
    Moon: row({ Full: text, Percent: text("%") }),
  }),
});
export interface Line {
  readonly id: number | string;
  readonly name: string;
  readonly says: string;
  /** What stands in there as **a mark** is one. */
  readonly hasMarks?: boolean;
}
export interface State {
  readonly on: "Chat" | "Log" | "Tides";
  readonly lines: readonly Line[];
  readonly draft: string;
  readonly note: string | null;
  readonly isOffline: boolean;
  /** The field only gets empty once the server has the message. A test does that. */
  readonly isSlow: boolean;
  readonly moon: string;
}
/** What the window has of it. */
export interface App {
  readonly play: (isPlain: boolean) => void;
  readonly set: (change: Partial<State>) => void;
  readonly state: () => State;
  readonly close: () => void;
}

let state: State = {
  on: "Chat",
  lines: [
    { id: 1, name: "Ada", says: "Who brings the lemonade?" },
    { id: 2, name: "", says: "I do." },
  ],
  draft: "",
  note: null,
  ...{ isOffline: false, isSlow: false, moon: "42" },
};
const nothing = (): void => undefined;
const send = (): void => app.set(state.isSlow ? {} : { draft: "" });
function pageNow(): Filled {
  const { on, lines, draft, note, isOffline, moon } = state;
  const is = isOffline ? ("offline" as const) : null;
  switch (on) {
    case "Log":
      return fill(Harbour, "Log", { Ship: each(lines, ({ says }) => ({ Says: says })) });
    case "Tides":
      return fill(Harbour, "Tides", { is, Told: note, Full: moon });
    default:
      return fill(Harbour, "Chat", {
        is,
        Line: each(lines, ({ name, says, hasMarks }) => ({
          ...{ Name: name, Says: hasMarks ? marked(says) : says },
        })),
        Draft: { value: draft, onType: (words) => app.set({ draft: words }), onEnter: send },
        Send: send,
        Toast: note === null ? null : { Happened: note, Undo: nothing, Close: nothing },
      });
  }
}
const root = document.getElementById("app") as HTMLElement;
let playing: Playing | undefined;
const app: App = {
  play: (isPlain) => {
    playing = play(root, pageNow(), { skin: bones, isPlain });
  },
  set: (change) => {
    state = { ...state, ...change };
    playing?.show(pageNow());
  },
  state: () => state,
  close: () => playing?.close(),
};
Object.assign(window, { app });
