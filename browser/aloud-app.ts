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
  Notes: screen({
    Heading: title("Notes"),
    Copy: button("Copy the link"),
    SecondCopy: button("Copy address"),
    Note: row.many.over("Notes").at("bottom right")({
      Says: text,
      Undo: button("Undo").onlyIn("undo"),
    }),
    Ask: column.wide(260).over("Notes").at("middle")({
      Title: title("Confirm"),
      Done: button("Close"),
    }),
    OverDialog: text("Over dialog").over("Notes").at("top"),
    Lost: text("Reconnecting…").over("Notes").at("top right").onlyIn("offline"),
  }),
});
export interface ReadNote {
  readonly id: number;
  readonly says: string;
  readonly hasUndo?: boolean;
  readonly keep?: boolean;
}
export interface Line {
  readonly id: number | string;
  readonly name: string;
  readonly says: string;
  /** What stands in there as **a mark** is one. */
  readonly hasMarks?: boolean;
}
export interface State {
  readonly on: "Chat" | "Log" | "Tides" | "Notes";
  readonly lines: readonly Line[];
  readonly draft: string;
  readonly note: string | null;
  readonly notes: readonly ReadNote[];
  readonly copied: boolean;
  readonly secondCopied: boolean;
  readonly hasDialog: boolean;
  readonly hasOverDialog: boolean;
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
  readonly reads: () => readonly string[];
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
  notes: [],
  ...{ copied: false, secondCopied: false, hasDialog: false, hasOverDialog: false },
  ...{ isOffline: false, isSlow: false, moon: "42" },
};
const reads: string[] = [];
const nothing = (): void => undefined;
const send = (): void => app.set(state.isSlow ? {} : { draft: "" });
function notesPage(): Filled {
  const { notes, copied, secondCopied, hasDialog, hasOverDialog, isOffline } = state;
  const is = isOffline ? ("offline" as const) : null;
  return fill(Harbour, "Notes", {
    is,
    Copy: {
      says: copied ? "Copied" : "Copy the link",
      onPress: () => app.set({ copied: true }),
      ...(copied && {
        onRead: () => {
          reads.push("copy");
          app.set({ copied: false });
        },
      }),
    },
    SecondCopy: {
      says: secondCopied ? "Copied" : "Copy address",
      onPress: () => app.set({ secondCopied: true }),
      ...(secondCopied && {
        onRead: () => {
          reads.push("second");
          app.set({ secondCopied: false });
        },
      }),
    },
    Note: each(notes, ({ id, says, hasUndo, keep }) => ({
      is: hasUndo ? ("undo" as const) : null,
      Says: says,
      Undo: hasUndo ? nothing : undefined,
      onRead: () => {
        reads.push(`note:${id}`);
        if (!keep) {
          app.set({ notes: state.notes.filter((one) => one.id !== id) });
        }
      },
    })),
    Ask: hasDialog
      ? { Done: () => app.set({ hasDialog: false }), onClose: () => app.set({ hasDialog: false }) }
      : null,
    OverDialog: hasOverDialog
      ? {
          onRead: () => {
            reads.push("over");
            app.set({ hasOverDialog: false });
          },
        }
      : false,
  });
}
function pageNow(): Filled {
  const { on, lines, draft, note, isOffline, moon } = state;
  const is = isOffline ? ("offline" as const) : null;
  switch (on) {
    case "Log":
      return fill(Harbour, "Log", { Ship: each(lines, ({ says }) => ({ Says: says })) });
    case "Tides":
      return fill(Harbour, "Tides", { is, Told: note, Full: moon });
    case "Notes":
      return notesPage();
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
  reads: () => [...reads],
  close: () => playing?.close(),
};
Object.assign(window, { app });
