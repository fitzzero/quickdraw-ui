// The drawings of tabs, folds, notes and copy, kept beside drawings.ts so neither file imports more than ten modules.
import Copy from "./copy/drawing";
import Fold from "./fold/drawing";
import Note from "./note/drawing";
import Questions from "./questions/drawing";
import Tabs from "./tabs/drawing";

export const FOLD_DRAWINGS = {
  "part-tabs": Tabs,
  "part-fold": Fold,
  "part-questions": Questions,
  "part-note": Note,
  "part-copy": Copy,
};
