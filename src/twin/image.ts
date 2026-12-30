// What the element of a picture says: the one that code gives, the letter in its place, or in words what code draws there.
import { faceOf, letterIn } from "#engine/face";
import type { Part } from "#engine/given";
import { heardName } from "#engine/heard";
import { type Cell, nameAt, nameOf } from "#engine/page";
import { sketchOf } from "#engine/sketch";
import { type Attributes, written } from "#twin/says";

/**
 * What a style sheet writes into a box: its name, if the skin shows those, or the letter that stands there until its
 * picture has come.
 */
export function namesOf(part: Part, cell: Cell): Attributes {
  const face = faceOf(part, cell);
  const nameIf = (place: Cell["named"]): string | undefined =>
    nameAt(cell) === place && !face ? nameOf(cell.box) : undefined;
  return {
    ...{ "data-edge": nameIf("edge"), "data-top": nameIf("top"), "data-middle": nameIf("middle") },
    "data-letter": (face && letterIn(face.letter)) || undefined,
  };
}
/** What code draws there, as a table. Nobody sees it, and a screen reader goes through it cell by cell. */
export const tableHtml = (table: string | undefined): string =>
  table === undefined ? "" : `<div${written(TOLD)}>${table}</div>`;
export const toldIn = (part: Part, cell: Cell): string =>
  tableHtml(sketchOf(part, cell)?.table?.());
export const TOLD: Attributes = {
  class: "qd-told",
  style:
    "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap",
};
export function imageHtml(part: Part, cell: Cell): string {
  const image = imageOf(part, cell);
  return image ? `<img${written(image)}>` : "";
}
/**
 * The picture that code gives to a box, if it has an address. Only this way a screen reader says that it's one, and whoever
 * presses it for long or with the other button gets what they always get. It isn't a lazy one: Safari would load those once
 * more while the engine waits for the same picture. And a long list only has the rows around what one sees.
 */
export function imageOf(part: Part, cell: Cell): Attributes | undefined {
  const { src, says = "", isWhole = false } = faceOf(part, cell) ?? {};
  return src === undefined
    ? undefined
    : {
        alt: says === "" ? says : heardName(part, cell),
        // The engine can only draw what its server lets it read. And with this, both ask for the same.
        crossorigin: "anonymous",
        "data-fit": isWhole ? "whole" : undefined,
        src,
      };
}
