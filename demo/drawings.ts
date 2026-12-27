// Every drawing in this repository, by the name of its file. A test holds this list and the folder
// together.
import Lair from "../drawings/lair";
import NightPost from "../drawings/night-post";
import OneChat from "../drawings/one-chat";
import Settings from "../drawings/settings";
import YourChats from "../drawings/your-chats";
import Chats from "./chats/drawing";
import Members from "./members/drawing";
import Menus from "./menus/drawing";
import Scores from "./scores/drawing";
import Talk from "./talk/drawing";

export const DRAWINGS = {
  chats: Chats,
  "one-chat": OneChat,
  lair: Lair,
  "night-post": NightPost,
  settings: Settings,
  "your-chats": YourChats,
  talk: Talk,
  menus: Menus,
  members: Members,
  scores: Scores,
};
