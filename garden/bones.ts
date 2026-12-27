import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import YourChats from "../drawings/your-chats";

const look = asLook(bones);
const { button, link } = look.kinds;

/** The ink of the board. There one draws with a mouse, and here a finger has to hit everything as well. */
export default dress(YourChats, {
  ...look,
  kinds: {
    ...look.kinds,
    button: { ...button, wide: 44, off: { ...button?.off, ink: 0x646d86ff } },
    link: { ...link, high: 44 },
  },
});
