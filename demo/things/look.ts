// The garden's "Quickdraw" for this page. A repair takes what that says about a chat.
import type { Look, Skin } from "@fitzzero/quickdraw-ui/skin";
import quickdraw from "../../garden/quickdraw";

const { boxes = {}, kinds } = quickdraw;
const boxOf = (name: string): Look => {
  const [, look = {}] = Object.entries(boxes).find(([path]) => path.endsWith(`.${name}`)) ?? [];
  return look;
};
const HEAD = { pad: [4, 6] as const, gap: 12 };
export const look: Skin = {
  ...quickdraw,
  kinds: { ...kinds, screen: { pad: [18, 12], gap: 12 } },
  boxes: {
    "Repairs.Head": HEAD,
    "Repairs.Head.Heading": boxOf("Heading"),
    "Repairs.Head.New": boxOf("New Chat"),
    "Repairs.New one.Buttons.Add": boxOf("New Chat"),
    // It begins where the heading does.
    "Repairs.Urgent": { pad: [12, 6] },
    "Repairs.List": { pad: [10, 12], gap: 14 },
    "Repairs.List.Repair": { ...boxOf("Chat"), pad: [10, 16], gap: 14 },
    "Repairs.List.Repair.What": { gap: 0 },
    "Repairs.List.Repair.What.Name": boxOf("Chat title"),
    "Repairs.List.Repair.What.About": boxOf("About"),
  },
};
