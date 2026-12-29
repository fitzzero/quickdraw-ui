// Two people at one board, each in a window of their own, side by side on one page, and Ada's agent, who has none.
// The server is a `Room` here. In the address, `?in=` is the text that the board begins with, and with `&walk`
// the agent draws one row of pages after another, asks something, and answers in the threads.
import { Room, TalkRoom, type Who } from "@fitzzero/quickdraw-ui/board";
import { Seat } from "./seat";
import { walk } from "./walk";

const people: readonly Who[] = [
  { id: "ada", name: "Ada" },
  { id: "ben", name: "Ben" },
];
const query = new URLSearchParams(location.search);
const text = query.get("in") ?? "";
const room = new Room({ n: 0, text, beside: {} }, Date.now);
const table = { room, talks: new TalkRoom(room, Date.now) };
const seats: Seat[] = [];
for (const who of people) {
  seats.push(new Seat(table, seats, who));
}
const agent = new Seat(table, seats, { id: "ada", name: "Ada's agent", isAgent: true });
// Each window finds its own seat here, and the tests the one of the agent.
Object.assign(window, { seats, agent });
for (const { who } of seats) {
  const frame = document.createElement("iframe");
  frame.title = who.name;
  frame.src = `one/index.html?${who.id}`;
  document.body.append(frame);
}
if (query.has("walk")) {
  void walk(agent, table.talks);
}
