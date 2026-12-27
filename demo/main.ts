// The lab: everything that is drawn in this repository, in all its looks. An app writes no more than this for its own. The
// looks here are the bones, once without the names of the boxes, and once in each other ink.
import { bones, type Ink, inked, INKS, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { openLab } from "@fitzzero/quickdraw-ui/web/lab";
import { DRAWINGS } from "./drawings";

const titled = ({ name }: Ink): string => name.charAt(0).toUpperCase() + name.slice(1);
openLab(document.body, {
  drawings: DRAWINGS,
  skins: {
    Bones: bones,
    "Without names": withoutNames(bones),
    ...Object.fromEntries(
      INKS.filter(({ name }) => name !== "bone").map((one) => [titled(one), inked(one)]),
    ),
  },
});
