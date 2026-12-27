// The small app in the garden's looks. Those are for another page, so a dish takes what they say about a chat.
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "../../demo/dinner/drawing";
import office from "../../garden/office";
import quickdraw from "../../garden/quickdraw";

const CHAT = "Your chats.Page.Main.List.Chat";
const forDinner = (look: Skin): Skin => ({
  ...look,
  boxes: {
    Dinner: { pad: 12, gap: 10 },
    "Dinner.Dish": { ...look.boxes?.[CHAT], pad: [6, 12], gap: 14 },
  },
});
export const looks: readonly Skin[] = [
  dress(Drawing, asLook(withoutNames(bones))),
  forDinner(office),
  forDinner(quickdraw),
];
