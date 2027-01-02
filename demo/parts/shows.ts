// The drawings of the timeline, code, photos, small words, faces, a number with its change, and find.
import Change from "./change/drawing";
import Code from "./code/drawing";
import Faces from "./faces/drawing";
import Find from "./find/drawing";
import Photos from "./photos/drawing";
import Timeline from "./timeline/drawing";
import Words from "./words/drawing";

export const SHOW_DRAWINGS = {
  "part-timeline": Timeline,
  "part-code": Code,
  "part-photos": Photos,
  "part-words": Words,
  "part-faces": Faces,
  "part-change": Change,
  "part-find": Find,
};
