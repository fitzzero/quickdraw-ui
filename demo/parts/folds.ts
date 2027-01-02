// The drawings of tabs and of what folds, kept beside drawings.ts so neither file imports more than ten modules.
import Fold from "./fold/drawing";
import Questions from "./questions/drawing";
import Tabs from "./tabs/drawing";

export const FOLD_DRAWINGS = {
  "part-tabs": Tabs,
  "part-fold": Fold,
  "part-questions": Questions,
};
