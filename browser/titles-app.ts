// The app for titles.spec.ts: a bar whose title only one of two pages shows, as the name of a chat.
import {
  button,
  column,
  drawing,
  fill,
  type Filled,
  row,
  screen,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { play } from "@fitzzero/quickdraw-ui/web";

const App = drawing({
  App: screen({
    Bar: row.high(56).states({
      list: { New: button("New") },
      chat: { Name: title("Night walk").rest, Back: button("Back") },
    }),
    Main: column.rest({ Heading: title("Your chats"), Open: button("Open") }),
    Ask: column.over("App").at("middle")({ Sure: title("Sure?"), No: button("No") }),
  }),
});
export interface State {
  readonly is: "list" | "chat";
  readonly isAsking: boolean;
}
/** What the window has of it. */
export interface App {
  readonly set: (change: Partial<State>) => void;
}

let state: State = { is: "list", isAsking: false };
const pageNow = (): Filled =>
  fill(App, "App", {
    Bar: state.is,
    New: () => set({ isAsking: true }),
    Back: () => set({ is: "list" }),
    Open: () => set({ is: "chat" }),
    Ask: state.isAsking ? { No: () => set({ isAsking: false }) } : null,
  });
const root = document.getElementById("app") as HTMLElement;
// A build has written it, and the player takes it over.
const { head, body } = write(pageNow(), bones);
document.head.insertAdjacentHTML("beforeend", head);
root.className = "qd";
root.innerHTML = body;
const playing = play(root, pageNow(), { skin: bones, isPlain: root.hasAttribute("data-plain") });
function set(change: Partial<State>): void {
  state = { ...state, ...change };
  playing.show(pageNow());
}
Object.assign(window, { set } satisfies App);
