// Every drawing in this repository, by the name of its file. A test holds this list and the folder
// together.
import type { Drawing } from "@fitzzero/quickdraw-ui/draw";
import Lair from "../../drawings/lair";
import NightPost from "../../drawings/night-post";
import OneChat from "../../drawings/one-chat";
import Settings from "../../drawings/settings";
import YourChats from "../../drawings/your-chats";
import Chats from "../chats/drawing";
import Menus from "../menus/drawing";
import Scores from "../scores/drawing";
import Talk from "../talk/drawing";

export const DRAWINGS: Readonly<Record<string, Drawing>> = {
  chats: Chats,
  "one-chat": OneChat,
  lair: Lair,
  "night-post": NightPost,
  settings: Settings,
  "your-chats": YourChats,
  talk: Talk,
  menus: Menus,
  scores: Scores,
};
