// Two people at one board, each in a window of their own, side by side on one page. The server is a `Room` here.
// In the address, `?in=` is the text that the board begins with.
import { Room, type Who } from "@fitzzero/quickdraw-ui/board";
import { Seat } from "./seat";

const people: readonly Who[] = [
  { id: "ada", name: "Ada" },
  { id: "ben", name: "Ben" },
];
const text = new URLSearchParams(location.search).get("in") ?? "";
const room = new Room({ n: 0, text, beside: {} });
const seats: Seat[] = [];
for (const who of people) {
  seats.push(new Seat(room, seats, who));
}
// Each window finds its own seat here.
Object.assign(window, { seats });
for (const { who } of seats) {
  const frame = document.createElement("iframe");
  frame.title = who.name;
  frame.src = `one/index.html?${who.id}`;
  document.body.append(frame);
}
