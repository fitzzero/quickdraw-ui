// A board without a server. What somebody draws stays in this browser. In the address, `?new` begins with
// an empty board, and leaves alone what is kept.
import { alone, type Start } from "@fitzzero/quickdraw-ui/board";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { openBoard } from "@fitzzero/quickdraw-ui/web/board";

const KEPT = "quickdraw-board";
const isNew = new URLSearchParams(location.search).has("new");

/** What was on the board the last time, or an empty one. */
function kept(): string | Start {
  try {
    const text = isNew ? null : localStorage.getItem(KEPT);
    return text === null ? "" : (JSON.parse(text) as Start);
  } catch {
    return "";
  }
}
const wire = alone(kept());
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
  // For the tests, and for whoever wants to try it in the console: `board.look("all")`.
  Object.assign(window, { board });
  if (!isNew) {
    wire.follow(() => queueMicrotask(keep));
  }
}
