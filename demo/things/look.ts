// The garden's "Quickdraw" for this page. A repair takes what that says about a chat.
import { asLook } from "@fitzzero/quickdraw-ui/flesh";
import { bones, type Look, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { dress } from "@fitzzero/quickdraw-ui/solid";
import quickdraw from "../../garden/quickdraw";
import Repairs from "./drawing";

const { boxes = {}, kinds } = quickdraw;
const boxOf = (name: string): Look => {
  const [, look = {}] = Object.entries(boxes).find(([path]) => path.endsWith(`.${name}`)) ?? [];
  return look;
};
/** The garden has no switch, so this page says itself what one looks like. */
const { kinds: own } = dress(Repairs, {
  ...asLook(bones),
  kinds: {
    toggle: {
      ...{ pad: [12, 6], high: 44, line: 1, words: { weight: 500 } },
      ...{ fill: 0x0c0d17ff, edge: 0x7aa2f7ff, on: { fill: 0x4b36a8ff, edge: 0xd5c9ffff } },
      ...{ thick: 3, hover: { rises: 1 }, press: { fill: 0x1e2547ff, rises: -2 } },
    },
  },
});
const HEAD = { pad: [4, 6] as const, gap: 12 };
export const look: Skin = {
  ...quickdraw,
  kinds: {
    ...kinds,
    screen: { pad: [18, 12], gap: 12 },
    ...own,
  },
  boxes: {
    "Repairs.Head": HEAD,
    "Repairs.Head.Heading": boxOf("Heading"),
    "Repairs.Head.New": boxOf("New Chat"),
    "Repairs.New one.Buttons.Add": boxOf("New Chat"),
    "Repairs.List": { pad: [10, 12], gap: 14 },
    "Repairs.List.Repair": { ...boxOf("Chat"), pad: [10, 16], gap: 14 },
    "Repairs.List.Repair.What": { gap: 0 },
    "Repairs.List.Repair.What.Name": boxOf("Chat title"),
    "Repairs.List.Repair.What.About": boxOf("About"),
  },
};
