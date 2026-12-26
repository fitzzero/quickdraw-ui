// Everything that one sees over the pages: their names, where their screens end, the sentences on the board,
// what is selected, and what a hand is about to do.
import { onPane } from "#board/view";
import type { Letters } from "#skin/skin";
import { seenRect } from "#web/board/aim";
import { type Field, SENTENCE } from "#web/board/field";
import { faded } from "#web/board/ink";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";
import { titleLetters, titleOf } from "#web/board/titles";

export function mark(over: Over, surface: Surface, field: Field, words: Letters): void {
  const { act } = surface;
  markPages(over, surface, titleLetters(words));
  markSentences(over, surface, field, words);
  const { hand, ink } = over.tint;
  for (const { box, page } of act?.ghosts ?? []) {
    const rect = box === undefined ? undefined : seenRect(surface, box);
    if (rect && box !== page) {
      over.box(rect, { edge: hand, fill: faded(hand, 0.14), line: 2, round: 7 * over.view.zoom });
    }
  }
  const hovered = surface.hovered === surface.picked ? undefined : surface.hovered;
  const [under, picked] = [hovered, act ? undefined : surface.picked].map((path) =>
    path === undefined ? undefined : seenRect(surface, path),
  );
  if (under) {
    over.box(under, { edge: faded(ink, 0.35), line: 1, out: 2, round: 8 * over.view.zoom + 2 });
  }
  if (picked) {
    over.box(picked, { edge: hand, line: 2, out: 3, round: 8 * over.view.zoom + 3 });
    markGrips(over, picked);
  }
  act?.show(over);
}
/** Where one can pull what is selected. */
function markGrips(over: Over, { x, y, wide, high }: Parameters<Over["box"]>[0]): void {
  const { zoom } = over.view;
  const [long, thick] = [18 / zoom, 5 / zoom];
  const look = { fill: over.tint.hand, round: 3 };
  const [right, bottom] = [x + wide + 4 / zoom, y + high + 4 / zoom];
  if (high * zoom > 40) {
    over.box({ x: right - thick / 2, y: y + (high - long) / 2, wide: thick, high: long }, look);
  }
  if (wide * zoom > 40) {
    over.box({ x: x + (wide - long) / 2, y: bottom - thick / 2, wide: long, high: thick }, look);
  }
}
function markPages(over: Over, surface: Surface, letters: Letters): void {
  const { view, pane, tint } = over;
  for (const sheet of surface.sheets.all) {
    const title = titleOf(sheet, view, pane, (words) => over.wideOf(words, letters));
    if (title) {
      const isOn = [surface.picked, surface.hovered].includes(sheet.name);
      over.words(title.words, letters, [title.rect.x, title.rect.y], isOn ? tint.hand : tint.soft);
    }
    const [wide = 0, high = 0] = [sheet.glide.part.w[0], sheet.glide.part.h[0]];
    const screen = sheet.box.kind === "screen" ? (sheet.box.high ?? 844) : high;
    if (high > screen + 4) {
      // Somebody drew more than fits on the screen. It ends here.
      const line = { x: sheet.at[0], y: sheet.at[1] + screen, wide, high: 1.5 / view.zoom };
      over.box(line, { fill: 0xc98a00aa, round: 0 });
    }
  }
}
function markSentences(over: Over, surface: Surface, field: Field, words: Letters): void {
  const { view, pane, tint } = over;
  const [size, line] = [SENTENCE.size * view.zoom, SENTENCE.line * view.zoom];
  const letters = { ...words, weight: SENTENCE.weight, size, line };
  for (const { id, at, says } of surface.copy.notes.values()) {
    if (at && !field.isAt(id) && size > 4) {
      over.words(says, letters, onPane(view, pane, at), tint.ink);
    }
  }
}
