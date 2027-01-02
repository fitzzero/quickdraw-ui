// Every drawing in this repository, by the name of its file. A test holds this list and the folder
// together.
import EveryInput from "../drawings/every-input";
import Lair from "../drawings/lair";
import NightPost from "../drawings/night-post";
import OneChat from "../drawings/one-chat";
import Settings from "../drawings/settings";
import YourChats from "../drawings/your-chats";
import { APPS } from "./apps";
import { PART_DRAWINGS } from "./parts/drawings";

const { chats, join, members, menus, moorings, scores, talk } = APPS;
export const DRAWINGS = {
  chats,
  "every-input": EveryInput,
  "one-chat": OneChat,
  lair: Lair,
  "night-post": NightPost,
  settings: Settings,
  "your-chats": YourChats,
  talk,
  menus,
  members,
  join,
  moorings,
  scores,
  ...PART_DRAWINGS,
};
