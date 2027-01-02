// What larger letters do to a page. Somebody has set them in their browser, and the drawing knows nothing of that. Nothing
// is cut off then, and nothing lies over anything: a box gets higher and wider with its words, and a row goes on in a new
// line. What scrolls needs none of that. Both layouts read what stands here, and with usual letters there is nothing.
import { isPicture } from "#bones/place";
import { isOpenChoice, looksLikeField, speaks } from "#bones/tree";
import type { Cell } from "#engine/page";
import type { Skin } from "#skin/skin";

export type Draft = { -readonly [K in keyof Cell]: Cell[K] };

export const isLarge = ({ larger = 1 }: Skin): boolean => larger > 1;

/**
 * Tells a box what it may do now. `inside` says which of the cells stand in it: they know that already. With `isTaking`, whatever
 * gets wider in it takes that room from others.
 */
export function letGrow(
  skin: Skin,
  cell: Draft,
  cells: readonly Draft[],
  inside: readonly number[],
  isTaking: boolean,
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
  cell.wraps = wrapsInGrow(cell, isOpen, speaking, kids);
  growAcross(skin, cell, speaking, isTaking);
  wantWords(skin, cells, cell.wraps ? speaking : []);
  if (cell.wraps || (isOpen && cell.along === 1)) {
    keepPictures(cell, kids);
  }
  if (cell.tall !== undefined) {
    holdBack(cells, cell.at + 1, cell, cell.tall / ((skin.larger ?? 1) * 2));
  }
}
function wrapsInGrow(
  cell: Cell,
  isOpen: boolean,
  speaking: readonly Draft[],
  kids: readonly Draft[],
): boolean {
  if (isLined(cell)) {
    return false;
  }
  if (cell.box.wraps === true) {
    return true;
  }
  // Where code puts what stands in it, that only waits there, and needs no lines.
  const isWaiting = kids.some(({ box }) => box.placed);
  return isOpen && cell.along === 0 && speaking.length > 0 && !isWaiting;
}
/**
 * A picture that takes the rest has no words that would hold its room. So the ones beside it could leave it nothing. The same goes for a
 * slider in a row. In a column, that has its height already.
 */
function keepPictures({ along }: Cell, kids: readonly Draft[]): void {
  for (const kid of kids.filter(({ box, holds }) => box.rest && !holds)) {
    if (isPicture(kid.box.kind) || (along === 0 && kid.slide)) {
      kid.wants = PICTURE_WANTS[along];
    }
  }
}
/**
 * So does what scrolls in a column that scrolls as a whole: a list would be gone below all that has grown above it. One with a
 * height of its own doesn't get much higher than that, or one would see nothing else on a phone.
 */
export function keepRoom({ larger = 1 }: Skin, cell: Draft): void {
  const { size, box } = cell;
  const isGiven = size[1] >= 0;
  const most = Math.max(box.high ?? 0, LIST_WANTS * 2);
  const wants = isGiven ? Math.min(size[1], most) : LIST_WANTS * Math.min(2, larger);
  [cell.shrinks, cell.wants] = [false, Math.round(wants)];
  if (isGiven) {
    cell.size = [size[0], cell.wants];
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
/**
 * Whether what is in a box stands in the columns of a table: in a row, or in a list there. It stays in there, however wide that
 * gets, and the table scrolls to the side.
 */
const isLined = ({ lined, rows, column, box }: Cell): boolean =>
  lined !== undefined || (rows !== undefined && !isOpenChoice(box) && column !== undefined);
/** What scrolls stays as high as it is, and so does whatever has no words. A table only scrolls to the side. */
const isStill = ({ scrolls, table, rolls, box, holds, slide, isListOption }: Cell): boolean =>
  (scrolls && !table) ||
  rolls !== undefined ||
  !!slide ||
  !!isListOption ||
  (isPicture(box.kind) && !holds);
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
function growAcross(
  { larger = 1 }: Skin,
  cell: Draft,
  speaking: readonly Draft[],
  isTaking: boolean,
): void {
  const widen = (one: Draft): void => {
    const [wide, high] = one.size;
    one.size = [wide < 0 ? wide : Math.round(wide * larger), high];
  };
  // In a row, whatever gets wider takes that room from the others. So a sidebar stays as it is, on every page, also with a
  // column around it. Only words themselves need more there, such as a number in a row.
  const wider = speaking.filter(
    ({ holds }) => isLined(cell) || (cell.along === 1 ? !isTaking || !holds : cell.wraps && !holds),
  );
  wider.forEach(widen);
  if (cell.box.over !== undefined && cell.up >= 0 && (speaking.length > 0 || hasWords(cell))) {
    const free = cell.sits[1] === "fill" ? BESIDE_DRAWER : BESIDE;
    cell.over = { drawn: cell.size[0], free };
    widen(cell);
  }
}
/** What takes the rest of a line says how much of it has to be there. A title has larger letters than others. */
function wantWords(
  { larger = 1 }: Skin,
  cells: readonly Draft[],
  speaking: readonly Draft[],
): void {
  for (const kid of speaking) {
    const letters = Math.max(16 * larger, lettersIn(cells.slice(kid.at, kid.end)));
    kid.wants = Math.round(letters * (looksLikeField(kid.box.kind) ? FIELD_WANTS : WANTS));
  }
}
/** How large the largest letters in these boxes are. */
const lettersIn = (cells: readonly Draft[]): number =>
  Math.max(
    ...cells.map((cell) =>
      cell.rows ? lettersIn(cell.rows.cells) : hasWords(cell) ? cell.look.words.size : 0,
    ),
  );
/**
 * So many times as wide as its letters is a box at least that takes the rest of a line. In there, most words have room for all
 * of theirs. And what a field says while it's empty can't go on in a second line.
 */
const [WANTS, FIELD_WANTS] = [6, 10];
/** So high is a list at least. There's room for two or three of its rows. */
const LIST_WANTS = 10 * 16;
/** So wide and so high is a picture then, and so wide a slider. They don't get larger with the letters. */
const PICTURE_WANTS = [6 * 16, 10 * 16] as const;
/** What gets wider on top of something leaves so much of that to be seen. Beside a drawer, a finger has to find it. */
const [BESIDE, BESIDE_DRAWER] = [16, 56];
