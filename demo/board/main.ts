// A board without a server. What somebody draws stays in this browser. In the address, `?new` begins with
// an empty board, and `?demo` with a drawing that has arrows. Both leave alone what is kept. With `?ask`, an agent
// asks something about the first box after five seconds, and with `?mute` it's an app that has no threads.
import { readText, writeText } from "@fitzzero/quickdraw-ui/bones";
import { alone, type Start, type Stroke, type Who } from "@fitzzero/quickdraw-ui/board";
import { bones, type Ink } from "@fitzzero/quickdraw-ui/skin";
import { openBoard } from "@fitzzero/quickdraw-ui/web/board";
import NightPost from "../../drawings/night-post";
import { dress, inkDots, keepInk, keptInk } from "../inks";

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
const AGENT: Who = { id: "agent", name: "An agent", isAgent: true };
const wire = alone(isDemo ? writeText(NightPost) : kept(), Date.now);
/** Whoever begins to follow hears the whole board first. So that's what is there right now. */
function now(): Start {
  const heard: (Start | Stroke)[] = [];
  wire.follow((item) => heard.push(item))();
  return heard[0] as Start;
}
/** On an empty board, it waits for the first box. */
function ask(): void {
  const [page] = readText(now().text).tree.boxes;
  if (!page) {
    setTimeout(ask, 1000);
    return;
  }
  const [box] = page.inside ?? [];
  const on = [box ? `${page.name}.${box.name}` : page.name];
  const says = "What happens here, and who needs it the most?";
  wire.talks.say(AGENT, { id: "asked", thread: "asked", says, on, asks: true });
}
const root = document.getElementById("board");
if (root) {
  const { talk: _talk, ...mute } = wire;
  const [heard, ink] = [asked.has("mute") ? mute : wire, keptInk()];
  const onInk = (chosen: Ink): void => {
    dress(chosen);
    keepInk(chosen);
  };
  const board = openBoard(root, { wire: heard, skin: bones, ink, onInk });
  dress(ink);
  inkDots(ink, board.setInk);
  // For the tests, and for whoever wants to try it in the console: `board.look("all")`.
  Object.assign(window, { board });
  if (isKept) {
    wire.follow(() => queueMicrotask(() => localStorage.setItem(KEPT, JSON.stringify(now()))));
  }
  if (isAsked) {
    setTimeout(ask, 5000);
  }
}
