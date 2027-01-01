import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import YourChats from "../drawings/your-chats";

const look = asLook(bones);
const { paper, kinds } = look;

/**
 * The ink of the board. There one draws with a mouse, and here a finger has to hit everything as well. And one can read
 * what nobody can use right now, as easily as the names of the boxes.
 */
export default dress(YourChats, {
  ...look,
  kinds: {
    ...kinds,
    button: { ...kinds.button, wide: 44, off: { ...kinds.button?.off, ink: paper.names } },
    link: { ...kinds.link, high: 44 },
  },
});
