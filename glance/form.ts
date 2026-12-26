// What every form has, and what the forms share that draw only the usual state.
import type { Ask, Question } from "./ask";
import type { Change } from "./change";
import { type Said, said } from "./compare";
import { type Box, type Drawing, find, type Spot, spots, USUAL } from "./tree";
import { readMost } from "./words";

export interface Form {
  readonly write: (drawing: Drawing) => string;
  /** Reads as much of an answer as can be read. Missing where nobody answers in it. */
  readonly read?: (text: string) => Said;
  /** Whether somebody who only sees this form can answer a question. */
  readonly asks: (question: Question, drawing: Drawing) => boolean;
  /** Whether somebody who only sees this form can make a change. */
  readonly makes: (change: Change, drawing: Drawing) => boolean;
}

export const always = (): boolean => true;

/** A form that goes back into the same tree. */
export function wording(own: {
  read: (text: string) => Drawing;
  write: (drawing: Drawing) => string;
}): Form {
  return {
    write: own.write,
    read: (text) => {
      const { drawing, lost } = readMost(own.read, text);
      return said(drawing, lost);
    },
    asks: always,
    makes: always,
  };
}

/** The questions about arrows. */
export const ARROWS: readonly Ask[] = ["ends", "starts", "between"];

/** Whether a box is there in the usual state. What lies over a page always gets drawn. */
export const isUsual = ({ state, over }: Box): boolean =>
  over !== undefined || state === undefined || state === USUAL;

const isDrawn = ({ box, parent }: Spot): boolean =>
  box.over !== undefined || (isUsual(box) && (parent === undefined || isDrawn(parent)));

/** Whether the usual state shows every box that a question needs. */
export function showsAll({ needs }: Question, drawing: Drawing): boolean {
  const all = spots(drawing);
  return needs.every((path) => isDrawn(find(all, path)));
}

/** Whether a drawing has no depth. Only such a one fits into a picture. */
export const isFlat = (drawing: Drawing): boolean =>
  spots(drawing).every(
    ({ box }) =>
      box.thick === undefined &&
      box.turned === undefined &&
      !box.near?.some(({ side, by }) => side === "behind" && by !== undefined),
  );
