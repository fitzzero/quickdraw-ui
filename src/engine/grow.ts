// What larger letters do to a page. Somebody has set them in their browser, and the drawing knows nothing of that. Nothing
// is cut off then, and nothing lies over anything: a box gets higher and wider with its words, and a row goes on in a new
// line. What scrolls needs none of that. Both layouts read what stands here, and with usual letters there is nothing.
import { isPicture } from "#bones/place";
import { speaks } from "#bones/tree";
import type { Cell } from "#engine/page";
import type { Skin } from "#skin/skin";

export type Draft = { -readonly [K in keyof Cell]: Cell[K] };

export const isLarge = ({ larger = 1 }: Skin): boolean => larger > 1;

/** Tells a box what it may do now. `inside` says which of the cells stand in it: they know that already. */
export function letGrow(
  skin: Skin,
  cell: Draft,
  cells: readonly Draft[],
  inside: readonly number[],
): void {
  if (!isLarge(skin)) {
    return;
  }
  const kids = inside.map((at) => cells[at] as Draft);
  const speaking = kids.filter((kid) => cells.slice(kid.at, kid.end).some(hasWords));
  // What scrolls down gets smaller when there's too little room, and so does a box around it.
  const isOpen = cell.box.scrolls === undefined && !kids.some(({ shrinks }) => shrinks);
  if (isOpen && !isStill(cell)) {
    growDown(cell);
  }
  // Where code puts what stands in it, that only waits there, and needs no lines.
  const isWaiting = kids.some(({ box }) => box.placed);
  cell.wraps = isOpen && cell.along === 0 && speaking.length > 0 && !isWaiting;
  growAcross(skin, cell, speaking);
  if (cell.wraps || (isOpen && cell.along === 1)) {
    keepPictures(cell, kids);
  }
  if (cell.tall !== undefined) {
    holdBack(cells, cell.at + 1, cell, cell.tall / ((skin.larger ?? 1) * 2));
  }
}
/** A picture that takes the rest has no words that would hold its room. So the ones beside it could leave it nothing. */
function keepPictures({ along }: Cell, kids: readonly Draft[]): void {
  for (const kid of kids.filter(({ box, holds }) => box.rest && isPicture(box.kind) && !holds)) {
    kid.wants = PICTURE_WANTS[along];
  }
}
/** Where the drawing gives a height to what it stands in, that would be too much. So it gets no more than half of that. */
function holdBack(cells: readonly Draft[], from: number, around: Cell, most: number): void {
  for (const cell of cells.slice(from)) {
    const { along } = cells[cell.up] ?? around;
    if (cell.wants !== undefined && along === 1) {
      cell.wants = Math.min(cell.wants, most);
    }
    holdBack(cell.rows?.cells ?? [], 0, cell, most);
  }
}
/** What scrolls stays as high as it is, and so does a picture. */
const isStill = ({ scrolls, rolls, box, holds }: Cell): boolean =>
  scrolls || rolls !== undefined || (isPicture(box.kind) && !holds);
const hasWords = ({ box, rows }: Cell): boolean =>
  speaks(box.kind) || box.words !== undefined || rows?.cells.some(hasWords) === true;

function growDown(cell: Draft): void {
  const [wide, high] = cell.size;
  cell.grows = true;
  if (high >= 0) {
    [cell.size, cell.tall] = [[wide, -1], high];
  }
}
/** What the drawing says about a width is for letters of the usual size, too. */
function growAcross({ larger = 1 }: Skin, cell: Draft, speaking: readonly Draft[]): void {
  const widen = (one: Draft): void => {
    const [wide, high] = one.size;
    one.size = [wide < 0 ? wide : Math.round(wide * larger), high];
  };
  // In a row, whatever gets wider takes that room from the others. So a sidebar stays as it is, on every page. Only words
  // themselves need more there, such as a number in a table.
  const wider = speaking.filter(({ holds }) => cell.along === 1 || (cell.wraps && !holds));
  wider.forEach(widen);
  if (cell.box.over !== undefined && cell.up >= 0 && (speaking.length > 0 || hasWords(cell))) {
    const free = cell.sits[1] === "fill" ? BESIDE_DRAWER : BESIDE;
    cell.over = { drawn: cell.size[0], free };
    widen(cell);
  }
  for (const kid of cell.wraps ? speaking : []) {
    kid.wants = Math.round((kid.box.kind === "field" ? FIELD_WANTS : WANTS) * larger);
  }
}
/**
 * So wide is a box at least that takes the rest of a line. In there, most words have room for all of their letters. And what
 * a field says while it's empty can't go on in a second line.
 */
const [WANTS, FIELD_WANTS] = [6 * 16, 10 * 16];
/** So wide and so high is a picture then. It doesn't get larger with the letters. */
const PICTURE_WANTS = [6 * 16, 10 * 16] as const;
/** What gets wider on top of something leaves so much of that to be seen. Beside a drawer, a finger has to find it. */
const [BESIDE, BESIDE_DRAWER] = [16, 56];
