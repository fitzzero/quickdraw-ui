// A board without a server. What somebody draws stays in this browser. In the address, `?new` begins with an empty
// board, and `?demo` with a drawing that has arrows, lists, states and parts used again. Both leave alone what is kept.
// With `?walk`, there is something to walk through, and `&step=3` opens it at that step. With `?ask`, an agent asks
// something about the first box after five seconds, and with `?mute` it's an app that has no threads and keeps no ink.
// With `?name=`, the board has a name, and that stands in its upper corner.
import { readText, writeText } from "@fitzzero/quickdraw-ui/bones";
import { type Alone, alone, NewerBoard, type Start, type Who } from "@fitzzero/quickdraw-ui/board";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { type Corners, openBoard } from "@fitzzero/quickdraw-ui/web/board";
import OneChat from "../../drawings/one-chat";
import { keepInk, keptInk } from "../inks";
import { WALK } from "./walk";

const KEPT = "quickdraw-board";
const asked = new URLSearchParams(location.search);
const [isDemo, isAsked, isWalk] = [asked.has("demo"), asked.has("ask"), asked.has("walk")];
const isKept = !isDemo && !isWalk && !asked.has("new");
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
/** The browser can still have an older page than the one that has stored the board. That one leaves it alone. */
function open(start: string | Start): Alone {
  try {
    return alone(start, Date.now);
  } catch (error) {
    if (error instanceof NewerBoard) {
      const says = "A newer version has drawn this board. Load this page again.";
      document.getElementById("board")?.append(says);
    }
    throw error;
  }
}
const AGENT: Who = { id: "agent", name: "An agent", isAgent: true };
const wire = open(isWalk ? WALK : isDemo ? writeText(OneChat) : kept());
/** Where somebody is stands in the address, so a link leads to the same step. */
function keepStep(step: number | undefined): void {
  const address = new URL(location.href);
  if (step === undefined) {
    address.searchParams.delete("step");
  } else {
    address.searchParams.set("step", String(step));
  }
  history.replaceState(history.state, "", address);
}
/** Whoever begins to follow hears the whole board first. So that's what is there right now. */
function now(): Start {
  const heard: object[] = [];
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
  const name = asked.get("name");
  const board = openBoard(root, {
    ...{ skin: bones, ink: keptInk() },
    ...{ step: Number(asked.get("step")), onStep: keepStep },
    ...(asked.has("mute") ? { wire: mute } : { wire, onInk: keepInk }),
    ...(name && { corners: cornersOf(name) }),
  });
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
