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
  }),
});
export interface Line {
  readonly id: number | string;
  readonly name: string;
  readonly says: string;
}
export interface State {
  readonly on: "Chat" | "Log" | "Tides";
  readonly lines: readonly Line[];
  readonly draft: string;
  readonly note: string | null;
  readonly isOffline: boolean;
}
/** What the window has of it. */
export interface App {
  readonly play: (isPlain: boolean) => void;
  readonly set: (change: Partial<State>) => void;
  readonly state: () => State;
  readonly close: () => void;
  /** All that came into the place for it, one after the other. */
  readonly said: string[];
}

let state: State = {
  on: "Chat",
  lines: [
    { id: 1, name: "Ada", says: "Who brings the lemonade?" },
    { id: 2, name: "", says: "I do." },
  ],
  draft: "",
  note: null,
  isOffline: false,
};
const nothing = (): void => undefined;
const send = (): void => app.set({ draft: "" });
function pageNow(): Filled {
  const { on, lines, draft, note, isOffline } = state;
  const is = isOffline ? ("offline" as const) : null;
  switch (on) {
    case "Log":
      return fill(Harbour, "Log", { Ship: each(lines, ({ says }) => ({ Says: says })) });
    case "Tides":
      return fill(Harbour, "Tides", { is, Told: note });
    default:
      return fill(Harbour, "Chat", {
        is,
        Line: each(lines, ({ name, says }) => ({ Name: name, Says: says })),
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
    const place = root.querySelector("[role=log]");
    const watcher = new MutationObserver((changes) => {
      for (const { addedNodes } of changes) {
        app.said.push(...[...addedNodes].map(({ textContent }) => textContent ?? ""));
      }
    });
    if (place) {
      watcher.observe(place, { childList: true });
    }
  },
  set: (change) => {
    state = { ...state, ...change };
    playing?.show(pageNow());
  },
  state: () => state,
  close: () => playing?.close(),
  said: [],
};
Object.assign(window, { app });
