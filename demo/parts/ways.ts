// The drawings of cards, steps, breadcrumbs, pages, show-more, folders and the lower bar of a phone.
import Bar from "./bar/drawing";
import Cards from "./cards/drawing";
import Folders from "./folders/drawing";
import More from "./more/drawing";
import Pages from "./pages/drawing";
import Steps from "./steps/drawing";
import Where from "./where/drawing";

export const WAY_DRAWINGS = {
  "part-cards": Cards,
  "part-steps": Steps,
  "part-where": Where,
  "part-pages": Pages,
  "part-more": More,
  "part-folders": Folders,
  "part-bar": Bar,
};
