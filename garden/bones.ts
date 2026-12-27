import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import YourChats from "../drawings/your-chats";

const look = asLook(bones);

export default dress(YourChats, {
  ...look,
  kinds: { ...look.kinds, link: { ...look.kinds.link, high: 44 } },
});
