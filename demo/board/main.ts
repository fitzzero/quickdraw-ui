// A board without a server. What somebody draws stays in this browser. In the address, `?new` begins with
// an empty board, and `?demo` with a drawing that has arrows. Both leave alone what is kept.
import { alone, type Start } from "@fitzzero/quickdraw-ui/board";
import { writeText } from "@fitzzero/quickdraw-ui/bones";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { openBoard } from "@fitzzero/quickdraw-ui/web/board";
import NightPost from "../../drawings/night-post";

const KEPT = "quickdraw-board";
const asked = new URLSearchParams(location.search);
const isDemo = asked.has("demo");
const isKept = !isDemo && !asked.has("new");

/** What was on the board the last time, or an empty one. */
function kept(): string | Start {
  try {
    const text = isKept ? localStorage.getItem(KEPT) : null;
    return text === null ? "" : (JSON.parse(text) as Start);
  } catch {
    return "";
  }
}
const wire = alone(isDemo ? writeText(NightPost) : kept());
/** Whoever begins to follow hears the whole board first. So that's what is there right now. */
function keep(): void {
  let now: unknown;
  wire.follow((item) => {
    now ??= item;
  })();
  localStorage.setItem(KEPT, JSON.stringify(now));
}
const root = document.getElementById("board");
if (root) {
  const board = openBoard(root, { wire, me: { id: "me", name: "Me" }, skin: bones });
  // For the tests, and for whoever wants to try it in the console: `board.look("all")`. What goes into the wire
  // comes from somebody else.
  Object.assign(window, { board, wire });
  if (isKept) {
    wire.follow(() => queueMicrotask(keep));
  }
}
