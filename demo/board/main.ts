// A board without a server. What somebody draws stays in this browser. In the address, `?new` begins with
// an empty board, and leaves alone what is kept. With `?ask`, a question comes to the first box after five
// seconds, as if there were an agent.
import { readText } from "@fitzzero/quickdraw-ui/bones";
import { alone, type Note, type Start, type Stroke } from "@fitzzero/quickdraw-ui/board";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { openBoard } from "@fitzzero/quickdraw-ui/web/board";

const KEPT = "quickdraw-board";
const said = new URLSearchParams(location.search);
const [isNew, asks] = [said.has("new"), said.has("ask")];
/** Without a box, there is nothing to ask about. */
const LESSON = `Lesson: screen, 390 x 844
  Day: field "Which day?"
  Save: button "Save"
`;

/** What was on the board the last time, or an empty one. */
function kept(): string | Start {
  const first = asks && !isNew ? LESSON : "";
  try {
    const text = isNew ? null : localStorage.getItem(KEPT);
    return text === null ? first : (JSON.parse(text) as Start);
  } catch {
    return first;
  }
}
const wire = alone(kept());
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
const root = document.getElementById("board");
if (root) {
  const board = openBoard(root, { wire, skin: bones });
  // For the tests, and for whoever wants to try it in the console: `board.look("all")`.
  Object.assign(window, { board });
  if (!isNew) {
    wire.follow(() => queueMicrotask(() => localStorage.setItem(KEPT, JSON.stringify(now()))));
  }
  if (asks) {
    setTimeout(ask, 5000);
  }
}
