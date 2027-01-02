// The drawings after the first nine, kept beside drawings.ts so no file imports more than ten modules.
import Copy from "./copy/drawing";
import Fold from "./fold/drawing";
import Note from "./note/drawing";
import Questions from "./questions/drawing";
import { SHOW_DRAWINGS } from "./shows";
import Tabs from "./tabs/drawing";
import { WAY_DRAWINGS } from "./ways";

export const FOLD_DRAWINGS = {
  "part-tabs": Tabs,
  "part-fold": Fold,
  "part-questions": Questions,
  "part-note": Note,
  "part-copy": Copy,
  ...WAY_DRAWINGS,
  ...SHOW_DRAWINGS,
};
