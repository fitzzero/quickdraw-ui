// The window of one of the two. The page around it has the server, and this one has a line to it that somebody
// can cut.
import type { Wire } from "@fitzzero/quickdraw-ui/board";
import { bones, type Ink } from "@fitzzero/quickdraw-ui/skin";
import { openBoard } from "@fitzzero/quickdraw-ui/web/board";
import { inkDots, keepInk, keptInk } from "../../inks";
import { copyOf, type Seat } from "../seat";

/** Whatever comes from the other window is copied, as if it had come over a real line. */
const wireOf = (seat: Seat): Wire => ({
  page: seat.page,
  follow: (heard) => seat.follow((item) => heard(copyOf(item))),
  send: async (sent) => copyOf(await seat.send(sent)),
  hand: (hand) => seat.hand(hand),
  hands: (heard) => seat.hands((hand) => heard(copyOf(hand))),
  line: (heard) => seat.line(heard),
});
const { seats = [] } = parent as unknown as { readonly seats?: readonly Seat[] };
const seat = seats.find(({ who }) => location.search === `?${who.id}`);
const [root, head] = [document.getElementById("board"), document.querySelector("header")];
const inks = document.getElementById("inks");
if (seat && root && head && inks) {
  const [name] = head.getElementsByTagName("h1");
  const [line, level] = head.getElementsByTagName("input");
  name?.append(seat.who.name);
  line?.addEventListener("change", () => seat.turn(line.checked));
  level?.addEventListener("change", () => seat.let(level.checked));
  const cover = { top: head.offsetHeight };
  // Each of the two has an ink of their own. That's nobody else's business.
  const { id } = seat.who;
  const [ink, onInk] = [keptInk(id), (now: Ink) => keepInk(now, id)];
  const board = openBoard(root, { wire: wireOf(seat), skin: bones, cover, ink, onInk });
  inkDots(inks, ink, board.setInk);
  // For the tests, and for whoever wants to try it in the console.
  Object.assign(window, { board });
}
