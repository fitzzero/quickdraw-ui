// What larger letters do to a page. Somebody has set them in their browser, and the drawing knows nothing of that. Nothing
// is cut off then, and nothing lies over anything: a box gets higher and wider with its words, and a row goes on in a new
// line. What scrolls needs none of that. Both layouts read what stands here, and with usual letters there is nothing.
import { isPicture } from "#bones/place";
import { isOpenChoice, looksLikeField, speaks } from "#bones/tree";
import type { Cell } from "#engine/page";
import type { Skin } from "#skin/skin";

export type Draft = { -readonly [K in keyof Cell]: Cell[K] };

export const isLarge = ({ larger = 1 }: Skin): boolean => larger > 1;

/** Per-list memo of max word size over `[at, end)` (-1 when no cell in the subtree has words). */
const wordSizes = new WeakMap<readonly Cell[], number[]>();
/** Per-list set of indices whose cell has `wants !== undefined` or holds `rows` with wanting cells. */
const wantingCells = new WeakMap<readonly Cell[], Set<number>>();

function sizeCacheOf(cells: readonly Cell[]): number[] {
  let cache = wordSizes.get(cells);
  if (!cache) {
    wordSizes.set(cells, (cache = []));
  }
  return cache;
}
function recordWants(cells: readonly Cell[], at: number): void {
  let set = wantingCells.get(cells);
  if (!set) {
    wantingCells.set(cells, (set = new Set()));
  }
  set.add(at);
}
/** Notes a cell whose `rows` list contains wanting cells so `holdBack` reaches inside it. */
export function noteRows(cells: readonly Cell[], cell: Cell): void {
  if (cell.rows && wantingCells.has(cell.rows.cells)) {
    recordWants(cells, cell.at);
  }
}

type WordFrame = [cells: readonly Cell[], at: number, next: number, best: number, checked: boolean];
function subtreeWordSize(startCells: readonly Cell[], startAt: number): number {
  const initial = sizeCacheOf(startCells)[startAt];
  if (initial !== undefined) {
    return initial;
  }
  const stack: WordFrame[] = [[startCells, startAt, startAt + 1, -1, false]];
  while (stack.length > 0) {
    const frame = stack[stack.length - 1] as WordFrame;
    const [cells, at] = frame;
    const cell = cells[at] as Cell;
    if (!frame[4]) {
      if (cell.rows) {
        const rowHit = sizeCacheOf(cell.rows.cells)[0];
        if (rowHit === undefined) {
          stack.push([cell.rows.cells, 0, 1, -1, false]);
          continue;
        }
        frame[3] = Math.max(
          frame[3],
          rowHit >= 0 ? rowHit : speaks(cell.box.kind) || cell.box.words !== undefined ? 0 : -1,
        );
      } else if (speaks(cell.box.kind) || cell.box.words !== undefined) {
        frame[3] = Math.max(frame[3], cell.look.words.size);
      }
      frame[4] = true;
    }
    if (frame[2] < cell.end) {
      const p = frame[2];
      const hit = sizeCacheOf(cells)[p];
      if (hit === undefined) {
        stack.push([cells, p, p + 1, -1, false]);
        continue;
      }
      frame[3] = Math.max(frame[3], hit);
      frame[2] = (cells[p] as Cell).end;
      continue;
    }
    sizeCacheOf(cells)[at] = frame[3];
    stack.pop();
  }
  return sizeCacheOf(startCells)[startAt] as number;
}
const hasOwnWords = (cell: Cell): boolean =>
  speaks(cell.box.kind) ||
  cell.box.words !== undefined ||
  (cell.rows !== undefined && subtreeWordSize(cell.rows.cells, 0) >= 0);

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
  const speaking = kids.filter((kid) => subtreeWordSize(cells, kid.at) >= 0);
  // What scrolls down gets smaller when there's too little room, and so does a box around it.
  const isOpen = cell.box.scrolls === undefined && !kids.some(({ shrinks }) => shrinks);
  if (isOpen && !isStill(cell)) {
    growDown(cell);
  }
  cell.wraps = wrapsInGrow(cell, isOpen, speaking, kids);
  growAcross(skin, cell, speaking, isTaking);
  wantWords(skin, cells, cell.wraps ? speaking : []);
  if (cell.wraps || (isOpen && cell.along === 1)) {
    keepPictures(cell, cells, kids);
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
function keepPictures({ along }: Cell, cells: readonly Draft[], kids: readonly Draft[]): void {
  for (const kid of kids.filter(({ box, holds }) => box.rest && !holds)) {
    if (isPicture(kid.box.kind) || (along === 0 && kid.slide)) {
      kid.wants = PICTURE_WANTS[along];
      recordWants(cells, kid.at);
    }
  }
}
/**
 * So does what scrolls in a column that scrolls as a whole: a list would be gone below all that has grown above it. One with a
 * height of its own doesn't get much higher than that, or one would see nothing else on a phone.
 */
export function keepRoom({ larger = 1 }: Skin, cell: Draft, cells?: readonly Draft[]): void {
  const { size, box } = cell;
  const isGiven = size[1] >= 0;
  const most = Math.max(box.high ?? 0, LIST_WANTS * 2);
  const wants = isGiven ? Math.min(size[1], most) : LIST_WANTS * Math.min(2, larger);
  [cell.shrinks, cell.wants] = [false, Math.round(wants)];
  if (cells) {
    recordWants(cells, cell.at);
  }
  if (isGiven) {
    cell.size = [size[0], cell.wants];
  }
}
/** Where the drawing gives a height to what it stands in, that would be too much. So it gets no more than half of that. */
function holdBack(cells: readonly Draft[], from: number, around: Cell, most: number): void {
  const stack: (readonly [list: readonly Draft[], from: number, around: Cell])[] = [
    [cells, from, around],
  ];
  for (let top = stack.pop(); top; top = stack.pop()) {
    const [list, start, outer] = top;
    const wanting = wantingCells.get(list);
    if (!wanting) {
      continue;
    }
    for (const at of wanting) {
      if (at < start) {
        continue;
      }
      const cell = list[at] as Draft;
      const { along } = list[cell.up] ?? outer;
      if (cell.wants !== undefined && along === 1) {
        cell.wants = Math.min(cell.wants, most);
      }
      if (cell.rows && wantingCells.has(cell.rows.cells)) {
        stack.push([cell.rows.cells, 0, cell]);
      }
    }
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
  if (cell.box.over !== undefined && cell.up >= 0 && (speaking.length > 0 || hasOwnWords(cell))) {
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
    const letters = Math.max(16 * larger, Math.max(0, subtreeWordSize(cells, kid.at)));
    kid.wants = Math.round(letters * (looksLikeField(kid.box.kind) ? FIELD_WANTS : WANTS));
    recordWants(cells, kid.at);
  }
}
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
