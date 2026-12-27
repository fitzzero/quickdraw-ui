// A board without a server. What somebody draws stays in this browser. In the address, `?new` begins with
// an empty board, and `?demo` with a drawing that has arrows. Both leave alone what is kept. With `?ask`, a
// question comes to the first box after five seconds, as if there were an agent.
import { readText, writeText } from "@fitzzero/quickdraw-ui/bones";
import { alone, type Note, type Start, type Stroke } from "@fitzzero/quickdraw-ui/board";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { openBoard } from "@fitzzero/quickdraw-ui/web/board";
import NightPost from "../../drawings/night-post";
import { inkDots, keepInk, keptInk } from "../inks";

const KEPT = "quickdraw-board";
const asked = new URLSearchParams(location.search);
const [isDemo, isAsked] = [asked.has("demo"), asked.has("ask")];
const isKept = !isDemo && !asked.has("new");
/** Without a box, there is nothing to ask about. */
const LESSON = `Lesson: screen, 390 x 844
  Day: field "Which day?"
  Save: button "Save"
`;

/** What was on the board the last time, or an empty one. */
function kept(): string | Start {
  const first = isAsked && isKept ? LESSON : "";
  try {
    const text = isKept ? localStorage.getItem(KEPT) : null;
    return text === null ? first : (JSON.parse(text) as Start);
  } catch {
    return first;
  }
}
const wire = alone(isDemo ? writeText(NightPost) : kept());
/** Whoever begins to follow hears the whole board first. So that's what is there right now. */
function now(): Start {
  const heard: (Start | Stroke)[] = [];
  wire.follow((item) => heard.push(item))();
  return heard[0] as Start;
}
/** On an empty board, it waits for the first box. */
function ask(): void {
  const { n, text } = now();
  const [page] = readText(text).tree.boxes;
  if (!page) {
    setTimeout(ask, 1000);
    return;
  }
  const [box] = page.inside ?? [];
  const question: Note = {
    id: "asked",
    says: "What happens here, and who needs it the most?",
    on: box ? `${page.name}.${box.name}` : page.name,
    asks: true,
  };
  const agent = wire.seat({ id: "agent", name: "An agent", isAgent: true });
  const stroke = { id: `asked ${n}`, page: agent.page, at: n, changes: [] };
  void agent.send({ ...stroke, beside: { notes: [question] } });
}
const [root, inks] = [document.getElementById("board"), document.getElementById("inks")];
if (root && inks) {
  const ink = keptInk();
  const board = openBoard(root, { wire, skin: bones, ink, onInk: keepInk });
  inkDots(inks, ink, board.setInk);
  // For the tests, and for whoever wants to try it in the console: `board.look("all")`.
  Object.assign(window, { board });
  if (isKept) {
    wire.follow(() => queueMicrotask(() => localStorage.setItem(KEPT, JSON.stringify(now()))));
  }
  if (isAsked) {
    setTimeout(ask, 5000);
  }
}
