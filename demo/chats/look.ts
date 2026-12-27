// The bones, and two boxes of this page that look otherwise: whoever is online has a green dot, and a face is round.
import { bones, type Skin } from "@fitzzero/quickdraw-ui/skin";

const DOT = "Chats.List.Chat.Online";
export const look: Skin = {
  ...bones,
  boxes: {
    [DOT]: { wide: 14, high: 14, round: 7, line: 0, fill: 0x2f8f56ff, crossed: false },
    "Chats.List.Chat.Face": { round: 20, crossed: false },
  },
  ...(bones.dark && { dark: { ...bones.dark, boxes: { [DOT]: { fill: 0x5fcf8cff } } } }),
};
