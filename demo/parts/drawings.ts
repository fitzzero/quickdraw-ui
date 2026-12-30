// The drawings of all parts, for the lab. There are others called "settings" and "menus", so the name of each says that it's a part.
import Dialog from "./dialog/drawing";
import Frame from "./frame/drawing";
import Head from "./head/drawing";
import List from "./list/drawing";
import Menu from "./menu/drawing";
import Nothing from "./nothing/drawing";
import Question from "./question/drawing";
import Settings from "./settings/drawing";
import Signs from "./signs/drawing";

export const PART_DRAWINGS = {
  "part-list": List,
  "part-question": Question,
  "part-dialog": Dialog,
  "part-menu": Menu,
  "part-frame": Frame,
  "part-settings": Settings,
  "part-signs": Signs,
  "part-head": Head,
  "part-nothing": Nothing,
};
