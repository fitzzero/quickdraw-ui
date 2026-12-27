// A board without a server. What somebody draws stays in this browser. In the address, `?new` begins with an empty
// board, and `?demo` with a drawing that has arrows, lists, states and parts used again. Both leave alone what is kept.
// With `?ask`, an agent asks something about the first box after five seconds, and with `?mute` it's an app that has no
// threads. With `?name=`, the board has a name, and that stands in its upper corner.
import { readText, writeText } from "@fitzzero/quickdraw-ui/bones";
import { alone, type Start, type Stroke, type Who } from "@fitzzero/quickdraw-ui/board";
import { bones, type Ink } from "@fitzzero/quickdraw-ui/skin";
import { type Corners, openBoard } from "@fitzzero/quickdraw-ui/web/board";
import OneChat from "../../drawings/one-chat";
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
const wire = alone(isDemo ? writeText(OneChat) : kept(), Date.now);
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
/** The app's own things: the way back with the board's name, and a button. They look like the rest of the board. */
function cornersOf(name: string): Corners {
  const [start, end] = [document.createElement("a"), document.createElement("button")];
  const says = document.createElement("span");
  says.textContent = name;
  start.href = "../index.html";
  start.append(says);
  end.textContent = "Copy the address";
  end.addEventListener("click", () => void navigator.clipboard.writeText(location.href));
  return { start, end };
}
const root = document.getElementById("board");
if (root) {
  const { talk: _talk, ...mute } = wire;
  const [name, ink] = [asked.get("name"), keptInk()];
  const onInk = (chosen: Ink): void => {
    dress(chosen);
    keepInk(chosen);
  };
  const board = openBoard(root, {
    ...{ wire: asked.has("mute") ? mute : wire, skin: bones, ink, onInk },
    ...(name && { corners: cornersOf(name) }),
  });
  dress(ink);
  if (!name) {
    // With a name, there is another button in that corner, and no room beside it.
    inkDots(ink, board.setInk);
  }
  // For the tests, and for whoever wants to try it in the console: `board.look("all")`. By `wire.seat(who)`, somebody
  // else can draw.
  Object.assign(window, { board, wire });
  if (isKept) {
    wire.follow(() => queueMicrotask(() => localStorage.setItem(KEPT, JSON.stringify(now()))));
  }
  if (isAsked) {
    setTimeout(ask, 5000);
  }
}
